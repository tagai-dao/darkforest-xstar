import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { completeWebLogin, webLoginParams } from "./webLogin";
import { onRequest } from "../../../functions/df-auth/[action]";

const origin = "https://df.tagai.fun";
const address = "0x" + "1".repeat(40);
const code = "2".repeat(64);

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
    removeItem: (key: string) => saved.delete(key),
  });
  vi.stubGlobal("location", {
    origin,
    pathname: "/fad1cdda",
    hash: "",
    replace: vi.fn(),
  });
  vi.stubGlobal("history", { replaceState: vi.fn() });
});

afterEach(() => vi.unstubAllGlobals());

it("exchanges the one-time web callback and returns to the selected round", async () => {
  const params = webLoginParams();
  expect(params.df_web).toBe("1");
  const saved = JSON.parse(sessionStorage.getItem("df.webLogin")!);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(saved.verifier),
  );
  expect(Buffer.from(digest).toString("hex")).toBe(params.studio_challenge);
  location.hash = "#state=" + params.studio_state + "&code=" + code;
  const api = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        account: { id: "1", walletAddress: address, name: "Alice" },
        expiresAt: Date.now() + 60000,
      }),
    )
    .mockResolvedValueOnce(Response.json({ twitterId: "7", ethAddr: address }))
    .mockResolvedValueOnce(
      Response.json({
        accountId: "1",
        twitterId: "7",
        ethAddr: address,
        isDel: 0,
        walletType: "1",
        twitterUsername: "Alice",
      }),
    );
  vi.stubGlobal("fetch", (path: string, options: RequestInit) => {
    if (path.startsWith("https://bsc-api.tagai.fun/"))
      return api(path, options);
    return onRequest({
      request: new Request(origin + path, {
        ...options,
        headers: { Origin: origin },
      }),
    });
  });
  await completeWebLogin();
  expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({
    code,
    verifier: saved.verifier,
  });
  expect(JSON.parse(sessionStorage.getItem("df.tagai")!)).toMatchObject({
    address,
    walletType: "privy",
    playerName: "Alice",
  });
  expect(api.mock.calls.map(([, options]) => options.redirect)).toEqual([
    "manual",
    "manual",
    "manual",
  ]);
  expect(location.replace).toHaveBeenCalledWith(origin + "/fad1cdda");
  await expect(completeWebLogin()).rejects.toThrow("不匹配");
});

it("rejects mismatched state and requests from other origins before exchange", async () => {
  webLoginParams();
  location.hash = "#state=bad&code=" + code;
  const request = new Request(origin + "/df-auth/exchange", {
    method: "POST",
    headers: { Origin: "https://other.example" },
  });
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await expect(completeWebLogin()).rejects.toThrow("不匹配");
  expect((await onRequest({ request })).status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
});

it.each([
  [401, 401, "授权已失效"],
  [429, 429, "请求过多"],
  [500, 502, "暂时无法验证"],
  [307, 502, "暂时无法验证"],
])("maps TagAI exchange status %i to %i", async (upstream, status, message) => {
  const params = webLoginParams();
  location.hash = "#state=" + params.studio_state + "&code=" + code;
  vi.stubGlobal("fetch", async (path: string, options: RequestInit) => {
    if (path.startsWith("https://bsc-api.tagai.fun/"))
      return new Response(null, { status: upstream });
    const response = await onRequest({
      request: new Request(origin + path, {
        ...options,
        headers: { Origin: origin },
      }),
    });
    expect(response.status).toBe(status);
    return response;
  });
  await expect(completeWebLogin()).rejects.toThrow(message);
  expect(sessionStorage.getItem("df.tagai")).toBeNull();
});

it("reports an unbound wallet after a successful exchange", async () => {
  const api = vi
    .fn()
    .mockResolvedValue(
      Response.json({
        account: { id: "1", walletAddress: null },
        expiresAt: Date.now() + 60000,
      }),
    );
  vi.stubGlobal("fetch", api);
  const response = await onRequest({
    request: new Request(origin + "/df-auth/exchange", {
      method: "POST",
      headers: { Origin: origin },
      body: new URLSearchParams({ code, verifier: "3".repeat(64) }),
    }),
  });
  expect(response.status).toBe(422);
  expect(api).toHaveBeenCalledTimes(1);
});
