import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  decodeFunctionData,
  encodeAbiParameters,
  encodeFunctionResult,
  multicall3Abi,
  parseAbiParameters,
  toFunctionSelector,
  zeroAddress,
  zeroHash,
} from "viem";

import { planArtifact } from "../../../skills/darkforest-punk-player/artifact-plan.mjs";
import {
  bindRound,
  MULTICALL3,
  WORLD,
} from "../../../skills/darkforest-punk-player/check-buy-silver.mjs";

bindRound({
  chainId: 56,
  world: "0x" + "a".repeat(40),
  rpc: "https://example.invalid",
});

const code = readFileSync(
  new URL("../../contracts/script/multicall3.bytecode", import.meta.url),
  "utf8",
).trim();
const nft = "0x0000000000000000000000000000000000000101";
const player = "0x0000000000000000000000000000000000000102";
const portal = "0x0000000000000000000000000000000000000103";
const planetHash = "15213",
  artifactId = "33554433";
const encode = (types, ...values) =>
  encodeAbiParameters(parseAbiParameters(types), values);
const record = (data) => encode("bytes,bytes32,bytes", data, zeroHash, "0x");
const sig = toFunctionSelector;
const block = {
  timestamp: "0x1000",
  number: "0xba",
  hash: "0x" + "ab".repeat(32),
};
const id = (type, ns, name) =>
  "0x" +
  Buffer.from(type + ns)
    .toString("hex")
    .padEnd(32, "0") +
  Buffer.from(name).toString("hex").slice(0, 32).padEnd(32, "0");
const system = id("sy", "df", "ArtifactPortalSystem");

function fixture(
  action,
  {
    recipient = player,
    pinned = portal,
    approved = zeroAddress,
    changed = false,
    available = 4096n,
  } = {},
) {
  let stage = 0;
  const claim = action === "claim",
    deposit = action === "deposit";
  const method =
    (deposit ? "depositArtifact" : "withdrawArtifact") + "(uint256,uint256)";
  const first = [
    record(nft),
    record(portal + "01"),
    record(system + sig(method).slice(2)),
    encode("bool", claim),
    ...(claim
      ? [encode("address", recipient)]
      : [
          record("0x" + "00".repeat(25)),
          record("0x"),
          record("0x09020402"),
          record(player),
          record(player),
        ]),
  ];
  const second = [
    encode("address", pinned),
    encode("address", deposit ? player : WORLD),
    ...(deposit
      ? [
          encode("address", approved),
          encode("uint8,uint8,uint8", 5, 1, 2),
          encode("uint256", available),
        ]
      : []),
  ];
  const rpc = async (name, params) => {
    if (name === "eth_chainId") return "0x38";
    if (name === "eth_getBlockByNumber")
      return changed && params[0] === block.number
        ? { ...block, hash: zeroHash }
        : block;
    assert.equal(params[1], block.number);
    if (name === "eth_getCode") return params[0] === MULTICALL3 ? code : "0x01";
    assert.equal(name, "eth_call");
    const { from, to, data } = params[0];
    if (from) {
      assert.equal(from, player);
      assert.equal(stage, 2);
      const approval = deposit && approved !== portal;
      assert.equal(to, approval ? nft : WORLD);
      assert.equal(
        data.slice(0, 10),
        sig(approval ? "approve(address,uint256)" : "df__" + method),
      );
      return "0x";
    }
    assert.equal(to, MULTICALL3);
    const parsed = decodeFunctionData({ abi: multicall3Abi, data });
    assert.equal(parsed.functionName, "aggregate3");
    const rows = parsed.args[0];
    assert(
      rows.every(
        (r) =>
          !r.allowFailure &&
          r.target.toLowerCase() === (stage === 0 ? WORLD : nft),
      ),
    );
    const rec = (ns, key, keys = []) =>
      sig("getRecord(bytes32,bytes32[])") +
      encode("bytes32,bytes32[]", id("tb", ns, key), keys).slice(2);
    const args = encode(
      "uint256,uint256",
      BigInt(planetHash),
      BigInt(artifactId),
    );
    const tokenArg = encode("uint256", BigInt(artifactId)).slice(2);
    assert.deepEqual(
      rows.map((row) => row.callData),
      stage === 0
        ? [
            rec("df", "ArtifactNFT"),
            rec("world", "Systems", [system]),
            rec("world", "FunctionSelector", [
              sig("df__" + method).padEnd(66, "0"),
            ]),
            sig("df__gameEnded()"),
            ...(claim
              ? [sig("df__finalArtifactOwner(uint256,uint256)") + args.slice(2)]
              : [
                  rec("df", "Ticker"),
                  rec("df", "ArtifactWithdrawal"),
                  ...["PlanetConstants", "PlanetOwner", "PlanetJunkOwner"].map(
                    (key) =>
                      rec("df", key, [encode("uint256", BigInt(planetHash))]),
                  ),
                ]),
          ]
        : [
            sig("portalOf(address)") + encode("address", WORLD).slice(2),
            sig("holderOf(uint256)") + tokenArg,
            ...(deposit
              ? [
                  sig("getApproved(uint256)") + tokenArg,
                  sig("getArtifact(uint256)") + tokenArg,
                  sig("depositAvailableAt(uint256)") + tokenArg,
                ]
              : []),
          ],
    );
    const result = stage++ === 0 ? first : second;
    return encodeFunctionResult({
      abi: multicall3Abi,
      functionName: "aggregate3",
      result: result.map((returnData) => ({ success: true, returnData })),
    });
  };
  return planArtifact({ action, player, planetHash, artifactId, rpc });
}
test("checks final World recipient and Portal before offering a claim", async () => {
  assert.equal((await fixture("claim")).action, "claim");
  await assert.rejects(
    fixture("claim", { recipient: zeroAddress }),
    /not claimable/,
  );
  await assert.rejects(fixture("claim", { pinned: player }), /does not match/);
});
test("previews single-token approval before depositing, or a regular extraction", async () => {
  await assert.rejects(
    fixture("deposit", { available: 4097n }),
    /cannot be deposited/,
  );
  const approval = await fixture("deposit");
  assert.equal(approval.rerunAfterApproval, true);
  assert.equal(
    approval.transaction.data,
    sig("approve(address,uint256)") +
      encode("address,uint256", portal, BigInt(artifactId)).slice(2),
  );
  assert.equal(
    (await fixture("deposit", { approved: portal })).transaction.to,
    WORLD,
  );
  assert.equal((await fixture("withdraw")).action, "withdraw");
  await assert.rejects(
    fixture("withdraw", { changed: true }),
    /Snapshot changed/,
  );
});

import {
  parseMarketOrder,
  planCopiedMarket,
  planMarket,
} from "../../../skills/darkforest-punk-player/artifact-market.mjs";
test("pins market buy, rejects stale nonce, and validates the exact approval", async () => {
  const token = "0xfa81c13f979f0dff4a40b68c4aba147fa0723333";
  const market = portal;
  const seller = "0x0000000000000000000000000000000000000111";
  const arg = encode("uint256", BigInt(artifactId)).slice(2);
  const rec = (name) =>
    sig("getRecord(bytes32,bytes32[])") +
    encode("bytes32,bytes32[]", id("tb", "df", name), []).slice(2);
  const expected = [
    [
      [WORLD, rec("ArtifactNFT")],
      [WORLD, rec("DFXStarConfig")],
    ],
    [
      "market()",
      "seasonWorld()",
      "ownerOf(uint256)",
      "getApproved(uint256)",
      "depositAvailableAt(uint256)",
    ].map((s, i) => [nft, sig(s) + (i < 2 ? "" : arg)]),
    [
      [market, sig("collection()")],
      [market, sig("paymentToken()")],
      [market, sig("listings(uint256)") + arg],
      [market, sig("burnBps()")],
      [token, sig("balanceOf(address)") + encode("address", player).slice(2)],
      [
        token,
        sig("allowance(address,address)") +
          encode("address,address", player, market).slice(2),
      ],
    ],
  ];
  const order = {
    kind: "darkforest-artifact-market",
    version: 1,
    chainId: 56,
    world: WORLD,
    player,
    market,
    nft,
    paymentToken: token,
    artifactId,
    seller,
    action: "buy",
    priceWei: "1000",
    nonce: "2",
  };
  const blockText = (o) => "DARKFOREST_ARTIFACT_MARKET\n" + JSON.stringify(o);
  for (const patch of [
    { chainId: 31337 },
    { world: market },
    { player: seller },
    { paymentToken: market },
    { priceWei: "101" },
    { nonce: "0" },
    { data: "0x1234" },
    { action: "cancel" },
  ]) {
    assert.throws(() =>
      parseMarketOrder(blockText({ ...order, ...patch }), player, 56, WORLD),
    );
  }
  async function run(serial, approved, patch, rate = 500) {
    let stage = 0;
    const data = [
      [record(nft), record(zeroAddress + token.slice(2) + "00".repeat(62))],
      [market, WORLD, market, zeroAddress]
        .map((a) => encode("address", a))
        .concat(encode("uint256", 800n)),
      [
        encode("address", nft),
        encode("address", token),
        encode("address,uint256,uint256", seller, 1000n, 2n),
        encode("uint16", rate),
        encode("uint256", 1000n),
        encode("uint256", approved),
      ],
    ];
    const rpc = async (name, params) => {
      if (name === "eth_chainId") return "0x38";
      if (name === "eth_getBlockByNumber") return block;
      assert.equal(params[1], block.number);
      if (name === "eth_getCode")
        return params[0] === MULTICALL3 ? code : "0x01";
      assert.equal(name, "eth_call");
      const call = params[0];
      if (call.from) {
        assert.equal(stage, 3);
        assert.equal(call.from, player);
        assert.equal(call.to, approved ? market : token);
        assert.equal(
          call.data,
          approved
            ? sig("buy(uint256,uint256,uint256)") +
                encode(
                  "uint256,uint256,uint256",
                  BigInt(artifactId),
                  1000n,
                  2n,
                ).slice(2)
            : sig("approve(address,uint256)") +
                encode("address,uint256", market, 1000n).slice(2),
        );
        return approved ? "0x" : encode("bool", true);
      }
      assert.equal(call.to, MULTICALL3);
      const parsed = decodeFunctionData({
        abi: multicall3Abi,
        data: call.data,
      });
      assert.equal(parsed.functionName, "aggregate3");
      assert.deepEqual(
        parsed.args[0].map((row) => {
          assert.equal(row.allowFailure, false);
          return [row.target.toLowerCase(), row.callData];
        }),
        expected[stage],
      );
      return encodeFunctionResult({
        abi: multicall3Abi,
        functionName: "aggregate3",
        result: data[stage++].map((returnData) => ({
          success: true,
          returnData,
        })),
      });
    };
    if (patch)
      return planCopiedMarket({
        rpc,
        text: blockText({ ...order, ...patch }),
        player,
        signerChainId: 56,
      });
    return planMarket({
      rpc,
      action: "buy",
      player,
      artifactId,
      amount: "1000",
      serial,
    });
  }
  assert.equal((await run("2", 0n)).action, "approve");
  assert.equal((await run("2", 1000n, {})).action, "buy");
  await assert.rejects(run("2", 1000n, { market: nft }), /Wrong collection/);
  await assert.rejects(run("2", 1000n, { seller: nft }), /Listing changed/);
  await assert.rejects(run("2", 1000n, { nonce: "1" }), /Stale/);
  assert.equal((await run("2", 1000n)).burn, "50");
  const adjusted = await run("2", 1000n, {}, 725);
  assert.equal(adjusted.burn, "72");
  assert.equal(adjusted.proceeds, "928");
  await assert.rejects(run("2", 1000n, {}, 10001), /Invalid market burn rate/);
  await assert.rejects(run("1", 1000n), /Stale/);
});
