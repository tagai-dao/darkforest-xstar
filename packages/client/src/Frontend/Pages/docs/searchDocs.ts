import { type DocBlock, type DocRun, gameDocs } from "./gameDocs";

function runText(run: DocRun) {
  return typeof run === "string" ? run : [run.text, run.detail].join(" ");
}

function blockText(block: DocBlock) {
  switch (block.kind) {
    case "p":
      return block.text;
    case "rich":
      return block.parts.map(runText).join("");
    case "link":
      return block.label;
    case "ol":
    case "ul":
      return block.items.join(" ");
    case "videos":
      return block.items.map((video) => video.title).join(" ");
    case "table":
      return [...block.headers, ...block.rows.flat().map(runText)].join(" ");
    default:
      return "";
  }
}

// Keep one result per anchor so repeated matches in a long table stay together.
const sections = gameDocs.flatMap((chapter) => {
  const path = "/docs/" + chapter.id;
  const entries = [
    { path, title: chapter.title, heading: chapter.title, text: "" },
  ];
  for (const block of chapter.blocks) {
    if (block.kind === "h2") {
      entries.push({
        path: path + "#" + block.id,
        title: chapter.title + " / " + block.title,
        heading: block.title,
        text: "",
      });
    } else {
      entries[entries.length - 1].text += blockText(block) + " ";
    }
  }
  return entries;
});

export function searchDocs(query: string) {
  const term = query.trim().toLowerCase();
  if (!term) return [];
  return sections
    .flatMap(({ path, title, heading, text }) => {
      const label = heading.toLowerCase();
      const priority = Number(label.includes(term)) + Number(label === term);
      const index = text.toLowerCase().indexOf(term);
      if (!priority && index < 0) return [];
      const start = Math.max(0, index - 14);
      const snippet =
        (start ? "…" : "") +
        text.slice(start, start + 68).trim() +
        (text.length > start + 68 ? "…" : "");
      return [{ path, title, snippet, priority }];
    })
    .sort((a, b) => b.priority - a.priority);
}
