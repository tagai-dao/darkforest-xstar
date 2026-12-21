/* global snarkjs */
self.onmessage = async ({ data: { runs, singleThread } }) => {
  try {
    const assetStart = performance.now();
    importScripts("/snarkjs.min.js");
    const [input, wasm, key] = await Promise.all(
      ["/input.json", "/circuit.wasm", "/move-BENCHMARK-ONLY.zkey"].map(async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Could not read ${url}: ${response.status}`);
        return url.endsWith(".json") ? response.json() : new Uint8Array(await response.arrayBuffer());
      }),
    );
    const assetsMs = performance.now() - assetStart;
    const samples = [];
    let example;
    for (let i = 0; i < runs; i++) {
      const start = performance.now();
      const proof = await snarkjs.groth16.fullProve(input, wasm, key, undefined, undefined, { singleThread });
      samples.push(performance.now() - start);
      if (i === 0) example = proof;
    }
    postMessage({ summary: { assetsMs, samples, singleThread, workersAvailable: navigator.hardwareConcurrency, wasmBytes: wasm.length, zkeyBytes: key.length, userAgent: navigator.userAgent }, example });
  } catch (error) {
    postMessage({ error: String(error), stack: error.stack });
  }
};
