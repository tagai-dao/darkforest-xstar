import {
  biomebaseSnarkWasmPath,
  biomebaseSnarkZkeyPath,
  initSnarkWasmPath,
  initSnarkZkeyPath,
  moveSnarkWasmPath,
  moveSnarkZkeyPath,
  revealSnarkWasmPath,
  revealSnarkZkeyPath,
} from "@df/snarks";
import type { BigInteger } from "big-integer";
import bigInt from "big-integer";
import FastQueue from "fastq";
import { LRUMap } from "mnemonist";

import type { HashConfig } from "../../_types/global/GlobalTypes";
import { TerminalTextStyle } from "../../Frontend/Utils/TerminalTypes";
import type { TerminalHandle } from "../../Frontend/Views/Terminal";
import {
  fakeHash,
  mimcHash,
  modPBigInt,
  modPBigIntNative,
  perlin,
} from "../../Shared/hashing";
import type {
  BiomebaseSnarkContractCallArgs,
  BiomebaseSnarkInput,
  InitSnarkContractCallArgs,
  InitSnarkInput,
  MoveSnarkContractCallArgs,
  MoveSnarkInput,
  RevealSnarkContractCallArgs,
  RevealSnarkInput,
  SnarkJSProofAndSignals,
} from "../../Shared/snarks";
import { buildContractCallArgs, fakeProof } from "../../Shared/snarks";
import type { PerlinConfig } from "../../Shared/types";

type ZKPTask = {
  taskId: number;
  input: SnarkInput;
  circuit: string; // path
  zkey: string; // path

  onSuccess: (proof: SnarkJSProofAndSignals) => void;
  onError: (e: Error) => void;
};

type SnarkInput =
  | RevealSnarkInput
  | InitSnarkInput
  | MoveSnarkInput
  | BiomebaseSnarkInput;

class SnarkProverQueue {
  private taskQueue: FastQueue.queue;
  private taskCount: number;

  constructor(private readonly bls: boolean) {
    this.taskQueue = FastQueue(this.execute.bind(this), 1);
    this.taskCount = 0;
  }

  public doProof(
    input: SnarkInput,
    circuit: string,
    zkey: string,
  ): Promise<SnarkJSProofAndSignals> {
    const taskId = this.taskCount++;
    const task = {
      input,
      circuit,
      zkey,
      taskId,
    };

    return new Promise<SnarkJSProofAndSignals>((resolve, reject) => {
      this.taskQueue.push(task, (err, result) => {
        if (err) {
          reject(err);
        } else {
          resolve(result);
        }
      });
    });
  }

  private async execute(
    task: ZKPTask,
    cb: (err: Error | null, result: SnarkJSProofAndSignals | null) => void,
  ) {
    try {
      console.log(`proving ${task.taskId}`);

      const res = await SnarkArgsHelper.proveCircuit(
        task.input,
        task.circuit,
        task.zkey,
        this.bls,
      );

      console.log(`proved ${task.taskId}`);
      cb(null, res);
    } catch (e) {
      console.error("error while calculating SNARK proof:", e);
      cb(e as Error, null);
    }
  }
}

class SnarkArgsHelper {
  /**
   * How many snark results to keep in an LRU cache.
   */
  private static readonly DEFAULT_SNARK_CACHE_SIZE = 20;
  private readonly useMockHash: boolean;
  private readonly snarkProverQueue: SnarkProverQueue;
  private readonly terminal: React.MutableRefObject<TerminalHandle | undefined>;
  private readonly hashConfig: HashConfig;
  private readonly spaceTypePerlinOpts: PerlinConfig;
  private readonly biomebasePerlinOpts: PerlinConfig;
  private readonly planetHashMimc: (...inputs: number[]) => BigInteger;
  private moveSnarkCache: LRUMap<string, MoveSnarkContractCallArgs>;
  private static wasmCache = new Map<string, ArrayBuffer>();
  private static zkeyCache = new Map<string, ArrayBuffer>();

  private constructor(
    hashConfig: HashConfig,
    terminal: React.MutableRefObject<TerminalHandle | undefined>,
    useMockHash: boolean,
  ) {
    this.useMockHash = useMockHash;
    this.terminal = terminal;
    this.snarkProverQueue = new SnarkProverQueue(hashConfig.bls ?? false);
    this.hashConfig = hashConfig;

    this.planetHashMimc = useMockHash
      ? fakeHash(hashConfig.planetRarity)
      : mimcHash(hashConfig.planetHashKey, hashConfig.bls);

    this.spaceTypePerlinOpts = {
      key: hashConfig.spaceTypeKey,
      scale: hashConfig.perlinLengthScale,
      mirrorX: hashConfig.perlinMirrorX,
      mirrorY: hashConfig.perlinMirrorY,
      floor: true,
      bls: hashConfig.bls,
    };
    this.biomebasePerlinOpts = {
      key: hashConfig.biomebaseKey,
      scale: hashConfig.perlinLengthScale,
      mirrorX: hashConfig.perlinMirrorX,
      mirrorY: hashConfig.perlinMirrorY,
      floor: true,
      bls: hashConfig.bls,
    };
    this.moveSnarkCache = new LRUMap<string, MoveSnarkContractCallArgs>(
      SnarkArgsHelper.DEFAULT_SNARK_CACHE_SIZE,
    );
  }

  static create(
    hashConfig: HashConfig,
    terminal: React.MutableRefObject<TerminalHandle | undefined>,
    fakeHash = false,
  ): SnarkArgsHelper {
    const snarkArgsHelper = new SnarkArgsHelper(hashConfig, terminal, fakeHash);
    return snarkArgsHelper;
  }

  setSnarkCacheSize(size: number) {
    if (size <= 0) {
      throw new Error(`cache size has to be positive`);
    }

    const newCache = new LRUMap<string, MoveSnarkContractCallArgs>(size);
    const oldKeys = Array.from(this.moveSnarkCache.keys());

    for (
      let i = 0;
      i < newCache.capacity && i < this.moveSnarkCache.size;
      i++
    ) {
      newCache.set(
        oldKeys[i],
        this.moveSnarkCache.get(oldKeys[i]) as MoveSnarkContractCallArgs,
      );
    }

    this.moveSnarkCache.clear();
    this.moveSnarkCache = newCache;
  }

  private prove(
    input: SnarkInput,
    circuit: string,
    defaultWasm: string,
    defaultKey: string,
  ) {
    if (!this.hashConfig.bls) {
      return this.snarkProverQueue.doProof(input, defaultWasm, defaultKey);
    }
    const assets = `${import.meta.env.BASE_URL}zk/bls12-381/${circuit}`;
    return this.snarkProverQueue.doProof(
      input,
      `${assets}.wasm`,
      `${assets}.zkey`,
    );
  }

  async getRevealArgs(
    x: number,
    y: number,
  ): Promise<RevealSnarkContractCallArgs> {
    const start = Date.now();
    this.terminal.current?.println(
      "REVEAL: calculating witness and proof",
      TerminalTextStyle.Sub,
    );
    const input: RevealSnarkInput = {
      x: modPBigInt(x, this.hashConfig.bls).toString(),
      y: modPBigInt(y, this.hashConfig.bls).toString(),
      PLANETHASH_KEY: this.hashConfig.planetHashKey.toString(),
      SPACETYPE_KEY: this.hashConfig.spaceTypeKey.toString(),
      SCALE: this.hashConfig.perlinLengthScale.toString(),
      xMirror: this.hashConfig.perlinMirrorX ? "1" : "0",
      yMirror: this.hashConfig.perlinMirrorY ? "1" : "0",
    };

    const { proof, publicSignals }: SnarkJSProofAndSignals = this.useMockHash
      ? this.fakeRevealProof(x, y)
      : await this.prove(
          input,
          "reveal",
          revealSnarkWasmPath,
          revealSnarkZkeyPath,
        );
    const ret = buildContractCallArgs(
      proof,
      publicSignals,
    ) as RevealSnarkContractCallArgs;
    const end = Date.now();
    this.terminal.current?.println(
      `REVEAL: calculated witness and proof in ${end - start}ms`,
      TerminalTextStyle.Sub,
    );

    return ret;
  }

  async getInitArgs(
    x: number,
    y: number,
    r: number,
  ): Promise<InitSnarkContractCallArgs> {
    const start = Date.now();
    this.terminal.current?.println(
      "INIT: calculating witness and proof",
      TerminalTextStyle.Sub,
    );

    const input: InitSnarkInput = {
      x: modPBigInt(x, this.hashConfig.bls).toString(),
      y: modPBigInt(y, this.hashConfig.bls).toString(),
      r: r.toString(),
      PLANETHASH_KEY: this.hashConfig.planetHashKey.toString(),
      SPACETYPE_KEY: this.hashConfig.spaceTypeKey.toString(),
      SCALE: this.hashConfig.perlinLengthScale.toString(),
      xMirror: this.hashConfig.perlinMirrorX ? "1" : "0",
      yMirror: this.hashConfig.perlinMirrorY ? "1" : "0",
      targetDistFromOriginSquare: (x ** 2 + y ** 2).toString(),
    };

    const { proof, publicSignals }: SnarkJSProofAndSignals = this.useMockHash
      ? this.fakeInitProof(x, y, r)
      : await this.prove(input, "init", initSnarkWasmPath, initSnarkZkeyPath);

    const ret = buildContractCallArgs(
      proof,
      publicSignals,
    ) as InitSnarkContractCallArgs;
    const end = Date.now();
    this.terminal.current?.println(
      `INIT: calculated witness and proof in ${end - start}ms`,
      TerminalTextStyle.Sub,
    );

    return ret;
  }

  async getMoveArgs(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    r: number,
    distMax: number,
  ): Promise<MoveSnarkContractCallArgs> {
    const cacheKey = `${x1}-${y1}-${x2}-${y2}-${r}-${distMax}`;
    const cachedResult = this.moveSnarkCache.get(cacheKey);
    if (cachedResult) {
      console.log("MOVE: retrieved snark args from cache");
      return Promise.resolve(cachedResult);
    }

    const start = Date.now();
    this.terminal.current?.println(
      "MOVE: calculating witness and proof",
      TerminalTextStyle.Sub,
    );
    const input: MoveSnarkInput = {
      x1: modPBigInt(x1, this.hashConfig.bls).toString(),
      y1: modPBigInt(y1, this.hashConfig.bls).toString(),
      x2: modPBigInt(x2, this.hashConfig.bls).toString(),
      y2: modPBigInt(y2, this.hashConfig.bls).toString(),
      r: r.toString(),
      distMax: distMax.toString(),
      PLANETHASH_KEY: this.hashConfig.planetHashKey.toString(),
      SPACETYPE_KEY: this.hashConfig.spaceTypeKey.toString(),
      SCALE: this.hashConfig.perlinLengthScale.toString(),
      xMirror: this.hashConfig.perlinMirrorX ? "1" : "0",
      yMirror: this.hashConfig.perlinMirrorY ? "1" : "0",
      targetDistFromOriginSquare: (x2 ** 2 + y2 ** 2).toString(),
    };

    const { proof, publicSignals }: SnarkJSProofAndSignals = this.useMockHash
      ? this.fakeMoveProof(x1, y1, x2, y2, r, distMax)
      : await this.prove(input, "move", moveSnarkWasmPath, moveSnarkZkeyPath);

    const proofArgs = buildContractCallArgs(
      proof,
      publicSignals,
    ) as MoveSnarkContractCallArgs;
    const end = Date.now();
    this.terminal.current?.println(
      `MOVE: calculated witness and proof in ${end - start}ms`,
      TerminalTextStyle.Sub,
    );

    this.moveSnarkCache.set(cacheKey, proofArgs);
    return proofArgs;
  }

  async getFindArtifactArgs(
    x: number,
    y: number,
  ): Promise<BiomebaseSnarkContractCallArgs> {
    const start = Date.now();
    this.terminal.current?.println(
      "ARTIFACT: calculating witness and proof",
      TerminalTextStyle.Sub,
    );
    const input: BiomebaseSnarkInput = {
      x: modPBigInt(x, this.hashConfig.bls).toString(),
      y: modPBigInt(y, this.hashConfig.bls).toString(),
      PLANETHASH_KEY: this.hashConfig.planetHashKey.toString(),
      BIOMEBASE_KEY: this.hashConfig.biomebaseKey.toString(),
      SCALE: this.hashConfig.perlinLengthScale.toString(),
      xMirror: this.hashConfig.perlinMirrorX ? "1" : "0",
      yMirror: this.hashConfig.perlinMirrorY ? "1" : "0",
    };

    const { proof, publicSignals }: SnarkJSProofAndSignals = this.useMockHash
      ? this.fakeBiomebaseProof(x, y)
      : await this.prove(
          input,
          "biomebase",
          biomebaseSnarkWasmPath,
          biomebaseSnarkZkeyPath,
        );

    const proofArgs = buildContractCallArgs(proof, publicSignals);
    const end = Date.now();
    this.terminal.current?.println(
      `ARTIFACT: calculated witness and proof in ${end - start}ms`,
      TerminalTextStyle.Sub,
    );

    return proofArgs as BiomebaseSnarkContractCallArgs;
  }

  private fakeRevealProof(x: number, y: number) {
    const hash = this.planetHashMimc(x, y);
    const perl = perlin({ x, y }, this.spaceTypePerlinOpts);
    const publicSignals: BigInteger[] = [
      hash,
      bigInt(perl),
      bigInt(x),
      bigInt(y),
      bigInt(this.hashConfig.planetHashKey),
      bigInt(this.hashConfig.spaceTypeKey),
      bigInt(this.hashConfig.perlinLengthScale),
      bigInt(this.hashConfig.perlinMirrorX ? 1 : 0),
      bigInt(this.hashConfig.perlinMirrorY ? 1 : 0),
      // bigInt(x ** 2 + y ** 2), PUNK
    ];
    return fakeProof(
      publicSignals.map((x) => modPBigIntNative(x).toString(10)),
    );
  }

  private fakeInitProof(x: number, y: number, r: number) {
    const hash = this.planetHashMimc(x, y);
    const perl = perlin({ x, y }, this.spaceTypePerlinOpts);
    const publicSignals: BigInteger[] = [
      hash,
      bigInt(perl),
      bigInt(r),
      bigInt(this.hashConfig.planetHashKey),
      bigInt(this.hashConfig.spaceTypeKey),
      bigInt(this.hashConfig.perlinLengthScale),
      bigInt(this.hashConfig.perlinMirrorX ? 1 : 0),
      bigInt(this.hashConfig.perlinMirrorY ? 1 : 0),
      bigInt(x ** 2 + y ** 2),
    ];
    return fakeProof(
      publicSignals.map((x) => modPBigIntNative(x).toString(10)),
    );
  }

  private fakeMoveProof(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    r: number,
    distMax: number,
  ) {
    const hash1 = this.planetHashMimc(x1, y1);
    const hash2 = this.planetHashMimc(x2, y2);
    const perl2 = perlin({ x: x2, y: y2 }, this.spaceTypePerlinOpts);
    const publicSignals: BigInteger[] = [
      hash1,
      hash2,
      bigInt(perl2),
      bigInt(r),
      bigInt(distMax),
      bigInt(this.hashConfig.planetHashKey),
      bigInt(this.hashConfig.spaceTypeKey),
      bigInt(this.hashConfig.perlinLengthScale),
      bigInt(this.hashConfig.perlinMirrorX ? 1 : 0),
      bigInt(this.hashConfig.perlinMirrorY ? 1 : 0),
      bigInt(x2 ** 2 + y2 ** 2),
    ];
    return fakeProof(
      publicSignals.map((x) => modPBigIntNative(x).toString(10)),
    );
  }

  private fakeBiomebaseProof(x: number, y: number) {
    const hash = this.planetHashMimc(x, y);
    const biomebase = bigInt(perlin({ x, y }, this.biomebasePerlinOpts));
    const publicSignals: BigInteger[] = [
      hash,
      biomebase,
      bigInt(this.hashConfig.planetHashKey),
      bigInt(this.hashConfig.biomebaseKey),
      bigInt(this.hashConfig.perlinLengthScale),
      bigInt(this.hashConfig.perlinMirrorX ? 1 : 0),
      bigInt(this.hashConfig.perlinMirrorY ? 1 : 0),
    ];
    return fakeProof(
      publicSignals.map((x) => modPBigIntNative(x).toString(10)),
    );
  }

  public static async proveCircuit(
    input: SnarkInput | Record<string, string>,
    wasm: string,
    key: string,
    bls: boolean,
  ): Promise<SnarkJSProofAndSignals> {
    const files = await SnarkArgsHelper.loadCircuitFiles(wasm, key);
    const runtimeUrl = `${import.meta.env.BASE_URL}zk/bls12-381/snarkjs.mjs`;
    const { groth16 } = bls
      ? await import(/* @vite-ignore */ runtimeUrl)
      : window.snarkjs;
    return groth16.fullProve(input, files.wasmBuffer, files.zkeyBuffer);
  }

  public static async loadCircuitFiles(wasmPath: string, zkeyPath: string) {
    let wasmBuffer = this.wasmCache.get(wasmPath);
    let zkeyBuffer = this.zkeyCache.get(zkeyPath);

    try {
      if (!wasmBuffer) {
        console.log(`Loading WASM from ${wasmPath}`);
        const wasmResponse = await fetch(wasmPath);
        if (!wasmResponse.ok) {
          throw new Error(`Failed to fetch WASM: ${wasmResponse.statusText}`);
        }
        wasmBuffer = await wasmResponse.arrayBuffer();
        this.wasmCache.set(wasmPath, wasmBuffer);
      }

      if (!zkeyBuffer) {
        console.log(`Loading ZKEY from ${zkeyPath}`);
        const parts = zkeyPath.endsWith("/zk/bls12-381/move.zkey")
          ? [zkeyPath + ".0", zkeyPath + ".1"]
          : [zkeyPath];
        const buffers = await Promise.all(
          parts.map(async (url) => {
            const response = await fetch(url);
            if (!response.ok)
              throw new Error(`Failed to fetch ZKEY: ${response.statusText}`);
            return response.arrayBuffer();
          }),
        );
        zkeyBuffer =
          buffers.length === 1
            ? buffers[0]
            : await new Blob(buffers).arrayBuffer();
        this.zkeyCache.set(zkeyPath, zkeyBuffer);
      }

      // 将 ArrayBuffer 转换为 Uint8Array
      const wasmUint8Array = new Uint8Array(wasmBuffer);
      const zkeyUint8Array = new Uint8Array(zkeyBuffer);

      return {
        wasmBuffer: wasmUint8Array,
        zkeyBuffer: zkeyUint8Array,
      };
    } catch (error) {
      console.error("Error loading circuit files:", error);
      throw error;
    }
  }
}

export default SnarkArgsHelper;
