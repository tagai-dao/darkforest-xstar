import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildRoundInfo,
  localRoundInfo,
  productionRoundInfo,
} from "./round-info.mjs";

test("production round.json names the published World and short game path", () => {
  const info = productionRoundInfo("https://starlinkdf.tagai.fun");
  assert.equal(info.chainId, 56);
  assert.equal(info.world, "0xfad1cddad97113e4c0335ff5a815955c21b2ddca");
  assert.equal(info.gamePath, "/fad1cdda");
  assert.equal(info.roundUrl, "https://starlinkdf.tagai.fun/round.json");
  assert.equal(
    info.skillUrl,
    "https://starlinkdf.tagai.fun/skills/darkforest-punk-player/SKILL.md",
  );
});

test("local round.json uses the Vite World instead of worlds.json", () => {
  const previous = {
    VITE_CHAIN_ID: process.env.VITE_CHAIN_ID,
    VITE_DEFAULT_RPC: process.env.VITE_DEFAULT_RPC,
    VITE_LOCAL_WORLD: process.env.VITE_LOCAL_WORLD,
    VITE_LOCAL_INITIAL_BLOCK: process.env.VITE_LOCAL_INITIAL_BLOCK,
  };
  process.env.VITE_CHAIN_ID = "31337";
  process.env.VITE_DEFAULT_RPC = "http://127.0.0.1:8545";
  process.env.VITE_LOCAL_WORLD = "0x0BBA61C9641F07a8c2B9291f0e88A942230d1B50";
  process.env.VITE_LOCAL_INITIAL_BLOCK = "139673386";
  try {
    const info = localRoundInfo("http://127.0.0.1:18649");
    assert.equal(info.chainId, 31337);
    assert.equal(info.world, "0x0bba61c9641f07a8c2b9291f0e88a942230d1b50");
    assert.equal(info.gamePath, "/0bba61c9");
    assert.equal(info.rpc, "http://127.0.0.1:8545");
    assert.equal(info.previousRounds[0]?.gamePath, "/925b0cdc");
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("buildRoundInfo rejects a missing World", () => {
  assert.throws(() =>
    buildRoundInfo({
      origin: "https://starlinkdf.tagai.fun",
      chainId: 56,
      rpc: "https://bsc.publicnode.com",
      world: "",
    }),
  );
});
