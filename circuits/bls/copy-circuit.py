"""Prepare a separate BLS12-381 source tree for the four gameplay circuits."""
from pathlib import Path
from shutil import copytree, copyfile
import sys

here = Path(__file__).resolve().parent
source = here.parent
target = Path(sys.argv[1])
if target.resolve().is_relative_to(source):
    raise ValueError("Build in a scratch directory outside circuits")
for directory in ("init", "move", "reveal", "biomebase", "lib", "perlin", "range_proof", "vendor"):
    copytree(source / directory, target / directory, dirs_exist_ok=True)
copyfile(here / "field.circom", target / "perlin" / "field.circom")
p = target / "perlin" / "perlin.circom"
s = p.read_text()
assert s.count("Num2Bits(254)") == 2 and 'include "QuinSelector.circom";' in s
s = s.replace('include "QuinSelector.circom";', 'include "QuinSelector.circom";\ninclude "field.circom";')
s = s.replace("Num2Bits(254)", "FrBits()")
a = s.index("    component sign = Sign();")
b = s.index("\n}", a)
s = s[:a] + """    component sign = AboveFrConstant(26217937587563095239723870254092982918845276250263818911301829349969290592256);
    for (var i = 0; i < 255; i++) {
        sign.bits[i] <== num2Bits.out[i];
    }

    out <== sign.out;""" + s[b:]
p.write_text(s)
