import type { PersistedChunk } from "../../_types/darkforest/api/ChunkStoreTypes";

/** 钱包目录里的地图。一块一行，平时追加，合并时原子替换。 */
export const BOARD_LOG_NAME = "knownBoard.ndjson";

const prefixBytes = 96;

export type BoardPosition = {
  offset: number;
  boardPrefix?: string;
  boardModified?: number;
  boardSize?: number;
};

function isChunk(value: unknown): value is PersistedChunk {
  if (!value || typeof value !== "object") {
    return false;
  }
  const chunk = value as PersistedChunk;
  return (
    typeof chunk.x === "number" &&
    typeof chunk.y === "number" &&
    typeof chunk.s === "number" &&
    typeof chunk.p === "number" &&
    Array.isArray(chunk.l)
  );
}

function collectChunks(complete: string, chunks: PersistedChunk[]): void {
  for (const line of complete.split("\n")) {
    if (line === "") {
      continue;
    }
    try {
      const parsed = JSON.parse(line) as unknown;
      if (isChunk(parsed)) {
        chunks.push(parsed);
      }
    } catch {
      // 坏行跳过。偏移仍前进，避免下一轮卡在同一行。
    }
  }
}

/** Streams complete rows and advances the cursor to the last newline in bytes. */
export async function readBoardFile(
  file: File,
  position: BoardPosition,
): Promise<{ chunks: PersistedChunk[]; replace: boolean }> {
  const chunks: PersistedChunk[] = [];
  if (
    file.lastModified === position.boardModified &&
    file.size === position.boardSize
  )
    return { chunks, replace: false };

  // A checkpoint can shrink and then grow past the old offset before the next poll.
  // A compacted first record carries a new revision, even if its footprint stays the same.
  const prefix = await file
    .slice(0, Math.min(prefixBytes, position.offset))
    .text();
  const replace =
    file.size < position.offset ||
    (position.boardPrefix !== undefined && position.boardPrefix !== prefix);
  let offset = replace ? 0 : position.offset;
  const reader = file.slice(offset).stream().getReader();
  const decoder = new TextDecoder();
  let bytesRead = offset;
  const unfinished: string[] = [];
  try {
    for (
      let read = await reader.read();
      !read.done;
      read = await reader.read()
    ) {
      const bytes = read.value;
      const lastNewline = bytes.lastIndexOf(10);
      if (lastNewline === -1) {
        unfinished.push(decoder.decode(bytes, { stream: true }));
      } else {
        unfinished.push(decoder.decode(bytes.subarray(0, lastNewline + 1)));
        collectChunks(unfinished.join(""), chunks);
        unfinished.length = 0;
        unfinished.push(
          decoder.decode(bytes.subarray(lastNewline + 1), { stream: true }),
        );
        offset = bytesRead + lastNewline + 1;
      }
      bytesRead += bytes.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  const nextPrefix = await file.slice(0, Math.min(prefixBytes, offset)).text();
  Object.assign(position, {
    offset,
    boardPrefix: nextPrefix,
    boardModified: file.lastModified,
    boardSize: file.size,
  });
  return { chunks, replace };
}
