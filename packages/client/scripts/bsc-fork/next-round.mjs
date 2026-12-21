import { sponsor, transferNft } from "./assets.mjs";
import assert from "node:assert/strict";
import { parseEther, zeroAddress } from "viem";
import {
  balance,
  game,
  query,
  record,
  order,
  read,
  word,
  rejects,
  rehearsal,
  advance,
  send,
  snapshot,
} from "./chain.mjs";
import { player, agent, nftOwner, unlock } from "./assets.mjs";
import { buy, claim, convert, lock, rewards } from "./economy.mjs";
import { loadRound } from "./play.mjs";
const amount = ([data]) => (data === "0x" ? 0n : BigInt(data));

export async function nextRound(ctx, old) {
  const {
    world,
    pool,
    locker,
    owner,
    write,
    proof,
    key,
    junk,
    capture,
    fee,
    clock,
    move,
  } = ctx;
  for (const slot of ["world", "locker", "pool", "spender"]) {
    assert.notEqual(ctx[slot], zeroAddress);
    assert.notEqual(ctx[slot], old[slot]);
  }
  ctx.keys.slice(0, 3).forEach((k, i) => assert.notEqual(k, old.keys[i]));
  const view = () =>
    query(
      game(old.world, "gameEnded"),
      game(world, "gameEnded"),
      record(old.world, "SilverBurnStats"),
      record(world, "SilverBurnStats"),
      record(old.world, "PlayerScore", [word(player)]),
      record(world, "PlayerScore", [word(player)]),
      read(pool, "getTotalStakedAmount() view returns(uint256)"),
      rewards(pool, player),
      balance(pool),
      nftOwner(6n),
      record(world, "Ticker"),
    );
  const start = await view();
  assert.deepEqual(start.slice(0, 2), [true, false]);
  assert.deepEqual(start.slice(2, 6).map(amount), [
    parseEther("3450"),
    0n,
    9680000n,
    0n,
  ]);
  assert.deepEqual(start.slice(6, 10), [0n, [0n, 0n], 0n, player]);
  assert(start[10][0].endsWith("01"));
  await rejects(
    player,
    order(world, "registerPlayer", ["new", player]),
    "prelaunch registration",
  );
  await write(owner, "unpause");
  await write(player, "registerPlayer", ["new", player]);
  await rejects(
    player,
    order(world, "spawnPlayerBls", old.proof("spawn:a")),
    "old World proof",
  );
  await write(player, "spawnPlayerBls", proof("spawn:a"));
  await advance(2);
  await junk(player, "a");
  await write(player, "revealLocationBls", proof("reveal:a"), fee);
  await lock(ctx, player, 6n);
  await rejects(
    player,
    unlock(old.locker, 6n),
    "previous locker cannot release a new stake",
  );
  await claim(old, player, false);
  await claim(old, agent, false);
  await capture(player, "a", "rip");
  await capture(player, "rip", "shop");
  // NFT alone does not activate the DFX pool.
  await buy(ctx, player, "shop", 1, 2000);
  await clock(3600);
  const colony = await ctx.planet("shop");
  await move(player, "shop", "rip", (colony.population * 9n) / 10n, 50000n);
  await clock(2400);
  await convert(ctx, player, "rip", 40000n);
  await write(owner, "updateSilverBurnBps", [1234]);
  const paid = await buy(ctx, player, "shop", 0, 1234);
  assert.equal(paid, parseEther("876.6"));
  const end = await view();
  assert.deepEqual(end.slice(2, 6).map(amount), [
    parseEther("3450"),
    parseEther("123.4"),
    9680000n,
    40000n,
  ]);
  assert.deepEqual(end.slice(6, 10), [40000n, [0n, paid], paid, locker]);
  await write(owner, "endGame");
  await send(sponsor(6n), unlock(locker, 6n), "unlock in round two");
  await send(
    sponsor(6n),
    transferNft(sponsor(6n), player, 6n),
    "return fixture NFT",
  );
  await claim(ctx, player, false);
  const [returned, closed, gameBalance] = await query(
    nftOwner(6n),
    game(world, "gameEnded"),
    balance(pool),
  );
  assert.equal(returned, player);
  assert(closed);
  assert.equal(gameBalance, 0n);
  console.log(
    "New map, locker, pool, scores and cumulative burn isolated. Both rounds closed.",
  );
}
if (process.argv[1]?.endsWith("/next-round.mjs"))
  await rehearsal(async () => {
    const [current, ...previous] = process.argv.slice(2);
    const pinned = await snapshot();
    await nextRound(
      await loadRound([current], pinned),
      await loadRound(previous, pinned),
    );
  });
