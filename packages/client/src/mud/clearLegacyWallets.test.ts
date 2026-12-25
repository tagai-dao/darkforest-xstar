import { afterEach, expect, it, vi } from "vitest";
import { clearLegacyWallets } from "./clearLegacyWallets";

afterEach(() => vi.unstubAllGlobals());

it("removes plaintext keys and leaves other game data alone", () => {
  const data = new Map([
    ["mud:burnerWallet", "0x1"],
    ["skey-0xabc", "0x2"],
    ["KNOWN_ADDRESSES", "[]"],
    ["df.exploration", "{}"],
  ]);
  // Object.keys(localStorage)、key(i) 两种遍历方式都要能用。
  const storage = new Proxy(
    {
      get length() {
        return data.size;
      },
      key: (i: number) => [...data.keys()][i] ?? null,
      getItem: (key: string) => data.get(key) ?? null,
      removeItem: (key: string) => void data.delete(key),
    },
    {
      ownKeys: () => [...data.keys()],
      getOwnPropertyDescriptor: () => ({
        enumerable: true,
        configurable: true,
      }),
    },
  );
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", { localStorage: storage });
  clearLegacyWallets();
  expect([...data.keys()]).toEqual(["df.exploration"]);
});
