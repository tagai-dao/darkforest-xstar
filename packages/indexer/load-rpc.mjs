import { installRpc } from "./rpc-failover.mjs";

globalThis.fetch = installRpc(process.env, globalThis.fetch);
