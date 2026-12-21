import { createServer } from "node:net";
import { rm, chmod } from "node:fs/promises";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const socketPath = "/private/tmp/df-test-signer.sock";
const account = privateKeyToAccount(generatePrivateKey());
await rm(socketPath, { force: true });
const server = createServer((socket) => {
  let input = "";
  socket.on("data", async (chunk) => {
    input += chunk;
    if (!input.includes("\n")) return;
    try {
      const request = JSON.parse(input.slice(0, input.indexOf("\n")));
      if (request.action === "address") {
        socket.end(JSON.stringify({ address: account.address }));
      } else if (request.action === "sign" && request.tx?.chainId === 31337) {
        if (typeof request.tx.value === "string" && /^\d+$/.test(request.tx.value)) {
          request.tx.value = BigInt(request.tx.value);
        }
        const serialized = await account.signTransaction(request.tx);
        socket.end(JSON.stringify({ serialized }));
      } else {
        socket.end(JSON.stringify({ error: "Unsupported request" }));
      }
    } catch (error) {
      socket.end(JSON.stringify({ error: error.message }));
    }
  });
});
server.listen(socketPath, async () => {
  await chmod(socketPath, 0o600);
  process.stdout.write(`${account.address}\n`);
});
