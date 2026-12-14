"""Rebuild the lobby and docs WOFF2 subsets with fonttools + brotli.

Pass a directory with the upstream TTFs from these releases:
https://github.com/atelier-anchor/smiley-sans/releases/tag/v2.0.1
https://github.com/CyanoHao/Resource-Han-Rounded/releases/tag/v0.990
"""
from pathlib import Path
import re
import sys

from fontTools import subset

client = Path(__file__).resolve().parents[1]
pages = client / "src/Frontend/Pages"
sources = [pages / name for name in ("HomeLobby.tsx", "HomeLeaderboardPanel.tsx", "useHomeAssets.ts")]
sources.extend((pages / "docs").glob("*.tsx"))
sources.extend((pages / "docs").glob("*.ts"))
text = "".join(p.read_text() for p in sources if ".test." not in p.name)
titles = "".join(re.findall(r'title: "([^"]*)"', text)) + (pages / "HomeLobby.tsx").read_text()
common = "".join(map(chr, range(32, 127))) + "游戏文档目录章节返回首页上一章下一章，。、·「」？！："


def build(source, family, style, content):
    font = subset.load_font(Path(sys.argv[1]) / source, subset.Options())
    subsetter = subset.Subsetter()
    subsetter.populate(text=common + content)
    subsetter.subset(font)
    # Subsets use new family and PostScript names. Preserve the license and copyright.
    names = font["name"]
    for record in list(names.names):
        if record.nameID not in (0, 13, 14):
            names.names.remove(record)
    face = family + " " + style
    for key, value in [(1, family), (2, style), (3, face), (4, face), (6, face.replace(" ", ""))]:
        names.setName(value, key, 3, 1, 0x409)
    font.flavor = "woff2"
    font.recalcTimestamp = False
    filename = "dfp-" + (style if style == "Medium" else family.split()[-1]).lower()
    font.save(client / "public/fonts" / (filename + ".woff2"))


build("SmileySans-Oblique.ttf", "DFP Display", "Regular", titles)
build("ResourceHanRoundedCN-Regular.ttf", "DFP Round", "Regular", text)
build("ResourceHanRoundedCN-Medium.ttf", "DFP Round", "Medium", text)
