import { parseEther, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bsc } from "viem/chains";
import { expect, it, vi } from "vitest";

import {
  fundingHint,
  proveProxy,
  proxyTopUp,
  requireFundingBalance,
} from "./proxyFunding";

const world = toHex(1, { size: 20 });
const player = toHex(2, { size: 20 });
const account = privateKeyToAccount(toHex(456789n, { size: 32 }));

it("uses the fixed initial amount in the funding prompt for both chains", () => {
  for (const symbol of ["BNB", "ETH"]) {
    expect(fundingHint(symbol)).toContain("0.001 " + symbol);
    expect(fundingHint(symbol)).toContain("0.01 " + symbol);
  }
});

it("matches the proof fixture verified by TagAI for a new proxy", async () => {
  expect(account.address).toBe("0x183f1a1582B94da9382e28369D337B1EEe0967d5");
  expect(await proveProxy({ world, player }, account, 56, 4, 1000n)).toEqual({
    nonce: 4,
    expires: 1300,
    signature:
      "0x02ecf5f4c7db7313865ff711a275246ca46fb6985ebf5bf0c505bb926653aa5d04d89b2aab03bb7d32e4ab1a4fae955d23f8b7a11408f2942c361e20e2962de31c",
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
  client.getBalance.mockResolvedValue(parseEther("0.011"));
  await expect(check()).resolves.toBeUndefined();
  expect(client.estimateGas).toHaveBeenCalledWith({
    account: player,
    to: account.address,
    value: parseEther("0.01"),
    gasPrice: 2n,
    blockTag: "pending",
  });
});
