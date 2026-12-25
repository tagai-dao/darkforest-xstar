/*
 * Create the system calls that the client can use to ask
 * for changes in the World state (using the System contracts).
 */

import { getComponentValue } from "@latticexyz/recs";
import { singletonEntity } from "@latticexyz/store-sync/recs";
import type { Address } from "viem";

import type { ClientComponents } from "./createClientComponents";
import type { SetupNetworkResult } from "./setupNetwork";

export type SystemCalls = ReturnType<typeof createSystemCalls>;

// PlanetType Enum
export enum PlanetType {
  PLANET = 0,
  ASTEROID_FIELD = 1,
  FOUNDRY = 2,
  SPACETIME_RIP = 3,
  QUASAR = 4,
}

// SpaceType Enum
export enum SpaceType {
  NEBULA = 0,
  SPACE = 1,
  DEEP_SPACE = 2,
  DEAD_SPACE = 3,
}

export function createSystemCalls(
  // 只提供链上读取。写操作由主钱包或浏览器代理签名，不走这里。
  { worldContract }: SetupNetworkResult,
  { Planet }: ClientComponents,
) {
  // Player Read
  // Basic read function
  const readPlanetWithHash = async (planethash: bigint): Promise<void> => {
    try {
      // Call the readPlanet function on the contract with only planetHash
      const planet = await worldContract.read.df__readPlanet([
        planethash,
        BigInt(0),
        BigInt(0),
      ]);

      // Log the planet details or trigger additional actions, e.g., update game state
      console.log("Planet Details (Hash):", planet);

      getComponentValue(Planet, singletonEntity);

      return planet;
      // Optionally trigger updates or use the planet data for further actions
    } catch (error) {
      console.error("Error reading planet with hash:", error);
      throw error; // Re-throw error to handle it higher up if needed
    }
  };

  const readPlanetWithHashPerlinDistance = async (
    planetHash: bigint,
    perlin: bigint,
    distanceSquare: bigint,
  ): Promise<void> => {
    try {
      // Call the readPlanet function on the contract with planetHash, perlin, and distanceSquare
      const planet = await worldContract.read.df__readPlanet([
        planetHash,
        perlin,
        distanceSquare,
      ]);

      // Log the planet details or trigger additional actions, e.g., update game state

      console.log("Planet Details (Hash, Perlin, Distance):", planet);

      getComponentValue(Planet, singletonEntity);

      return planet;
      // Optionally trigger updates or use the planet data for further actions
    } catch (error) {
      console.error(
        "Error reading planet with hash, perlin, and distance:",
        error,
      );
      throw error; // Re-throw error to handle it higher up if needed
    }
  };

  const readPlanetAt = async (
    planetHash: bigint,
    tickNumber: number,
  ): Promise<void> => {
    try {
      // Call the readPlanet function on the contract with only planetHash
      const planet = await worldContract.read.df__readPlanetAt([
        planetHash,
        BigInt(tickNumber),
      ]);

      // Log the planet details or trigger additional actions, e.g., update game state
      console.log("Planet At Details :", planet);

      getComponentValue(Planet, singletonEntity);

      // Optionally trigger updates or use the planet data for further actions
    } catch (error) {
      console.error("Error reading planet at:", error);
      throw error; // Re-throw error to handle it higher up if needed
    }
  };

  // VERIFICATIONS FUNCTIONS
  // TODO test verification form!!
  const verifySpawnProof = async (
    proof: {
      A: { X: bigint; Y: bigint };
      B: { X: readonly [bigint, bigint]; Y: readonly [bigint, bigint] };
      C: { X: bigint; Y: bigint };
    },
    SpawnInput: {
      planetHash: bigint;
      perlin: bigint;
      universeRadius: bigint;
      mimcHashKey: bigint;
      spaceTypeKey: bigint;
      perlinLengthScale: bigint;
      perlinMirrorX: bigint;
      perlinMirrorY: bigint;
      radiusSquare: bigint;
    },
  ): Promise<boolean> => {
    try {
      const result = await worldContract.read.df__verifySpawnProof([
        proof,
        SpawnInput,
      ]);
      return result;
    } catch (error) {
      console.error("Error in df__verifyInitProof:", error);
      throw error;
    }
  };

  const verifyMoveProof = async (
    proof: {
      A: { X: bigint; Y: bigint };
      B: { X: readonly [bigint, bigint]; Y: readonly [bigint, bigint] };
      C: { X: bigint; Y: bigint };
    },
    MoveInput: {
      fromPlanetHash: bigint;
      toPlanetHash: bigint;
      toPerlin: bigint;
      universeRadius: bigint;
      distance: bigint;
      mimcHashKey: bigint;
      spaceTypeKey: bigint;
      perlinLengthScale: bigint;
      perlinMirrorX: bigint;
      perlinMirrorY: bigint;
      toRadiusSquare: bigint;
    },
  ): Promise<boolean> => {
    try {
      const result = await worldContract.read.df__verifyMoveProof([
        proof,
        MoveInput,
      ]);
      return result;
    } catch (error) {
      console.error("Error in df__verifyMoveProof:", error);
      throw error;
    }
  };

  const verifyBiomebaseProof = async (
    proof: {
      A: [bigint, bigint];
      B: readonly [readonly [bigint, bigint], readonly [bigint, bigint]];
      C: [bigint, bigint];
    },
    BiomaseInput: [bigint, bigint, bigint, bigint, bigint, bigint, bigint],
  ): Promise<boolean> => {
    try {
      const result = await worldContract.read.df__verifyBiomebaseProof([
        proof.A,
        proof.B,
        proof.C,
        BiomaseInput,
      ]);
      return result;
    } catch (error) {
      console.error("Error in df__verifyBiomebaseProof:", error);
      throw error;
    }
  };

  const verifyRevealProof = async (
    proof: {
      A: { X: bigint; Y: bigint };
      B: { X: readonly [bigint, bigint]; Y: readonly [bigint, bigint] };
      C: { X: bigint; Y: bigint };
    },
    RevealInput: {
      planetHash: bigint;
      perlin: bigint;
      x: bigint;
      y: bigint;
      mimcHashKey: bigint;
      spaceTypeKey: bigint;
      perlinLengthScale: bigint;
      perlinMirrorX: bigint;
      perlinMirrorY: bigint;
    },
  ): Promise<boolean> => {
    try {
      const result = await worldContract.read.df__verifyRevealProof([
        proof,
        RevealInput,
      ]);
      return result;
    } catch (error) {
      console.error("Error in df__verifyRevealProof:", error);
      throw error;
    }
  };

  const verifyWhitelistProof = async (
    proof: {
      A: [bigint, bigint];
      B: readonly [readonly [bigint, bigint], readonly [bigint, bigint]];
      C: [bigint, bigint];
    },
    WhitelistInput: [bigint, bigint],
  ): Promise<boolean> => {
    try {
      const result = await worldContract.read.df__verifyWhitelistProof([
        proof.A,
        proof.B,
        proof.C,
        WhitelistInput,
      ]);
      return result;
    } catch (error) {
      console.error("Error in df__verifyWhitelistProof:", error);
      throw error;
    }
  };

  // Define the system call for 'verify'
  const verify = async (
    delegator: Address, // Address type for the delegator
    resourceId: string, // String type for the resource ID
    dataBytes: string, // Byte array type for additional proof data  Uint8Array ??
  ): Promise<boolean> => {
    try {
      const result = await worldContract.read.df__verify([
        delegator as `0x${string}`,
        resourceId as `0x${string}`,
        dataBytes as `0x${string}`,
      ]);

      // Assuming the contract returns a boolean value
      return result;
    } catch (error) {
      console.error("Error in df__verifyWhitelistProof:", error);
      throw error;
    }
  };

  const getMsgSender = async (): Promise<Address> => {
    try {
      const result = await worldContract.read.df__getMsgSender();

      // Assuming the contract returns a boolean value
      return result;
    } catch (error) {
      console.error("Error in df__getMsgSender:", error);
      throw error;
    }
  };

  // CHECK IF MOVE IS REVERTED call
  const isMoveReverted = async (moveId: bigint): Promise<boolean> => {
    try {
      const result = await worldContract.read.df__isMoveReverted([moveId]);
      return result as boolean;
    } catch (error) {
      console.error("Failed to check if move is reverted:", error);
      return false; // Default to false if we can't check
    }
  };

  // do not forget init function calls to be accessable in MUD systems calls
  return {
    isMoveReverted,
    verifySpawnProof,
    verifyMoveProof,
    verifyBiomebaseProof,
    verifyRevealProof,
    verifyWhitelistProof,
    verify,
    readPlanetWithHash,
    readPlanetWithHashPerlinDistance,
    readPlanetAt,
    getMsgSender,
  };
}
