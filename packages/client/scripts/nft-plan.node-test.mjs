import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(
  new URL(
    "../../../skills/darkforest-punk-player/nft-plan.mjs",
    import.meta.url,
  ),
  "utf8",
);
const planSource = source.slice(
  source.indexOf("const same ="),
  source.indexOf("\ntry {\n  const snapshot"),
);

for (const [action, recipient] of [
  ["stake", undefined],
  ["stake", "beneficiary"],
  ["withdraw", undefined],
]) {
  const beneficiary = recipient ?? "owner";
  test(
    action + " " + beneficiary + " uses the pinned locker and NFT snapshot",
    async () => {
      const reads = [];
      const block = { number: 456 };
      const snapshot = {
        block,
        metadata: () => ({ multicall: "mc" }),
        async read(calls) {
          assert.equal(this.block.number, 456);
          reads.push(
            JSON.parse(
              JSON.stringify(calls, (_, v) =>
                typeof v === "bigint" ? String(v) : v,
              ),
            ),
          );
          return [
            [["locker"], ["config"], false],
            ["nft", false, 0n, "world"],
            [
              1n,
              "token",
              "community",
              action === "withdraw" ? "owner" : "other",
            ],
            ["owner", "locker", false],
          ][reads.length - 1];
        },
      };
      const result = await runInNewContext(planSource + "\nplan(snapshot)", {
        snapshot,
        action,
        player: "owner",
        recipient,
        tokenId: "0",
        WORLD: "world",
        MULTICALL3: "mc",
        MULTICALL3_CODE_HASH: "verified",
        provider: {
          getCode(target, height) {
            assert.equal(target, "mc");
            assert.equal(height, 456);
            return "verified";
          },
        },
        call: (target, abi, method, args = []) => [target, method, ...args],
        ethers: {
          getAddress: String,
          keccak256: String,
          hexlify: String,
          encodeBytes32String: String,
          concat: (parts) => parts.at(-1),
          dataSlice: (_, offset) => (offset === 20 ? "token" : "community"),
          Interface: class {
            encodeFunctionData(method, args) {
              return [method, ...args].join("/");
            }
          },
        },
      });
      const expected = [
        [
          ["world", "getRecord", "GamePassNFT", []],
          ["world", "getRecord", "DFXStarConfig", []],
          ["world", "df__gameEnded"],
        ],
        [
          ["locker", "nft"],
          ["locker", "isPlayerInActiveSeason", "owner"],
          ["locker", "stakedTokenOf", "owner"],
          ["locker", "world"],
        ],
        [
          ["nft", "balanceOf", "owner"],
          ["nft", "communityToken"],
          ["nft", "community"],
          ["locker", "stakerOf", "0"],
        ],
      ];
      if (action === "stake")
        expected.push([
          ["nft", "ownerOf", "0"],
          ["nft", "getApproved", "0"],
          ["locker", "isPlayerInActiveSeason", beneficiary],
        ]);
      assert.deepEqual(reads, expected);
      assert.equal(result.transaction.to, "locker");
      assert.equal(
        result.transaction.data,
        action === "stake" ? "stake/0/" + beneficiary : "withdraw/0",
      );
    },
  );
}
