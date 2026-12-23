const paths: Record<string, string> = {
  overview: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  produce: "M14 2 4 14h7l-1 8 10-13h-7z",
  time: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2",
  map: "M3 6 9 3l6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15",
  planets:
    "M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M5 12c-12 11 5 5 11 1S26 3 17 7",
  junk: "M3 18a10 10 0 1 1 18 0H3ZM12 14l4-6M6 12h1M12 6v1M17 12h1",
  voyage: "M3 10 21 3l-7 18-3-8zM11 13 21 3",
  upgrade: "m5 12 7-7 7 7M5 19l7-7 7 7",
  resources: "m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10",
  pool: "M4 7a8 4 0 1 0 16 0 8 4 0 1 0-16 0v10a8 4 0 0 0 16 0V7M4 12a8 4 0 0 0 16 0",
  videos: "M3 5h18v14H3zM10 9l5 3-5 3z",
  more: "M4 12h.1M12 12h.1M20 12h.1",
};
export function ChapterIcon({ id }: { id: string }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={id === "more" ? 3 : 1.65}
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d={paths[id]} />
    </svg>
  );
}
