import { parseEther, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bsc } from "viem/chains";
import { expect, it, vi } from "vitest";

import { proveProxy, proxyTopUp, requireFundingBalance } from "./proxyFunding";

const world = toHex(1, { size: 20 });
const player = toHex(2, { size: 20 });
const account = privateKeyToAccount(toHex(456789n, { size: 32 }));

it("matches the proof fixture verified by TagAI for a new proxy", async () => {
  expect(account.address).toBe("0x183f1a1582B94da9382e28369D337B1EEe0967d5");
  expect(await proveProxy({ world, player }, account, 56, 4, 1000n)).toEqual({
    nonce: 4,
    expires: 1300,
    signature:
      "0x06049748f91a583d4d5b83aa7ff15308755b76fc52cafc440e7e17b394156b470033c8c689d1ee865ed159b9ee2346c8a5fe5fd3b264362093a49ccaa63b53961c",
  });
});

it("requires the main wallet to cover the transfer and current fee before submission", async () => {
  const client = {
    chain: bsc,
    getBalance: vi.fn(),
    getGasPrice: vi.fn().mockResolvedValue(2n),
    estimateGas: vi.fn().mockResolvedValue(30000n),
  };
  const check = () =>
    requireFundingBalance(client, player, account.address, proxyTopUp);
  for (const value of [0n, proxyTopUp, proxyTopUp + 1n, proxyTopUp + 59999n]) {
    client.getBalance.mockResolvedValue(value);
    await expect(check()).rejects.toThrow("主钱包余额不足");
  }
  expect(client.getBalance).toHaveBeenCalledWith({
    address: player,
    blockTag: "pending",
  });
  client.getBalance.mockResolvedValue(parseEther("0.006"));
  await expect(check()).resolves.toBeUndefined();
  expect(client.estimateGas).toHaveBeenCalledWith({
    account: player,
    to: account.address,
    value: parseEther("0.005"),
    gasPrice: 2n,
    blockTag: "pending",
  });
});
