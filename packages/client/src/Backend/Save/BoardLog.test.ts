import { describe, expect, it } from "vitest";

import { toExploredChunk } from "../Miner/ChunkUtils";

import { type BoardPosition, readBoardFile } from "./BoardLog";
import { memoryChunkStoreFromSave } from "./FileChunkSource";

const chunk = { x: 79936, y: 48, s: 16, l: [], p: 17.14 };
const boardLine = (row: typeof chunk) => `${JSON.stringify(row)}\n`;

describe("board log", () => {
  it("skips a broken line and still moves past it", async () => {
    const body = `{not json}\n${boardLine(chunk)}`;
    const position = { offset: 0 };
    const parsed = await readBoardFile(
      new File([body], "knownBoard.ndjson"),
      position,
    );
    expect(parsed.chunks).toEqual([chunk]);
    expect(position.offset).toBe(body.length);
  });

  it("finds a chunk from the cell under the camera and not from the origin", () => {
    const store = memoryChunkStoreFromSave({
      agent: { address: "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266" },
      chunks: [chunk],
      homeLocations: [],
      pendingTxs: [],
    });
    expect(store.chunksNear?.(79900, 0, 80000, 100)).toHaveLength(1);
    expect(store.chunksNear?.(-10, -10, 10, 10)).toHaveLength(0);
  });

  it("merges old and newly appended squares without leaving them in the camera grid", () => {
    const store = memoryChunkStoreFromSave({
      agent: { address: "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266" },
      chunks: [
        { x: 0, y: 0, s: 16, l: [], p: 1 },
        { x: 16, y: 0, s: 16, l: [], p: 1 },
        { x: 0, y: 16, s: 16, l: [], p: 1 },
      ],
      homeLocations: [],
      pendingTxs: [],
    });
    const added = { x: 16, y: 16, s: 16, l: [], p: 2 };
    const footprint = toExploredChunk(added).chunkFootprint;
    expect(store.chunksNear?.(0, 0, 32, 32)).toHaveLength(3);
    store.addChunk(toExploredChunk(added));
    expect(store.chunksNear?.(0, 0, 32, 32)).toHaveLength(1);
    expect(store.getChunkByFootprint(footprint)).toMatchObject({
      chunkFootprint: { bottomLeft: { x: 0, y: 0 }, sideLength: 32 },
      perlin: 1.25,
    });
    store.addChunk(toExploredChunk(added));
    expect([...store.allChunks()]).toHaveLength(1);
  });

  it("recognizes a compacted snapshot even when appends have passed the previous offset", async () => {
    const position: BoardPosition = { offset: 0 };
    const original = boardLine(chunk);
    const read = (body: string, modified: number) =>
      readBoardFile(
        new File([body], "knownBoard.ndjson", { lastModified: modified }),
        position,
      );
    await expect(read(original, 1)).resolves.toEqual({
      chunks: [chunk],
      replace: false,
    });
    const large = { ...chunk, s: 32 };
    const newChunk = { ...chunk, x: chunk.x + 32 };
    const next = `${JSON.stringify({ revision: "new", ...large })}\n${boardLine(newChunk)}`;
    await expect(read(next, 2)).resolves.toEqual({
      chunks: [{ revision: "new", ...large }, newChunk],
      replace: true,
    });
    await expect(read(next + original, 3)).resolves.toEqual({
      chunks: [chunk],
      replace: false,
    });
  });

  it("streams a large line and leaves incomplete UTF-8 rows for the next read", async () => {
    const position: BoardPosition = { offset: 0 };
    const complete =
      JSON.stringify({ ...chunk, note: "星".repeat(25_000) }) + "\n";
    const next = boardLine({ ...chunk, x: chunk.x + 16 });
    const first = new File([complete, next.slice(0, 21)], "knownBoard.ndjson", {
      lastModified: 1,
    });
    const second = new File([complete, next], "knownBoard.ndjson", {
      lastModified: 2,
    });
    const initial = await readBoardFile(first, position);
    expect(initial.chunks).toHaveLength(1);
    expect(position.offset).toBe(new TextEncoder().encode(complete).byteLength);
    const appended = await readBoardFile(second, position);
    expect(appended).toEqual({
      chunks: [{ ...chunk, x: chunk.x + 16 }],
      replace: false,
    });
  });
});
