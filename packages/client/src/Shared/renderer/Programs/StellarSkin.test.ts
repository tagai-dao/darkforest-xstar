import { Biome, type Planet } from "@df/types";
import { describe, expect, it } from "vitest";

import { stellarBiome, stellarSkin } from "./StellarSkin";

describe("stellar skin selection", () => {
  it.each(Object.values(Biome).filter((id) => id !== Biome.UNKNOWN))(
    "keeps biome %i independent of level",
    (biome) => {
      for (const planetLevel of [0, 4, 9]) {
        expect(
          stellarBiome({
            location: {},
            biome,
            planetLevel,
          } as unknown as Planet),
        ).toEqual(biome);
      }
      expect(stellarSkin).toContain(`biome == ${biome}.`);
    },
  );
  it("falls back to the neutral material when a planet is not located", () => {
    expect(stellarBiome({} as unknown as Planet)).toBe(Biome.UNKNOWN);
  });
});
