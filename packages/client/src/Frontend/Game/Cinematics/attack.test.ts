import { EMPTY_ADDRESS } from "@df/constants";
import { describe, expect, it } from "vitest";
import { attackKills } from "./attack";
import { Director, duration, previewShot } from "./director";

const me = "0xabcd",
  other = "0x1234";

describe("fleet destruction", () => {
  it("uses defense and caps destruction at the pre-arrival garrison", () => {
    expect(attackKills(me, me, other, false, 470470, 300000, 200)).toBe(235235);
    expect(attackKills(me, me, other, false, 400000, 235235, 100)).toBe(235235);
    expect(attackKills(me, me, other, false, 1, 500, 300)).toBe(0.333);
    expect(attackKills(me, me, other, false, 0.001, 500, 300)).toBe(0);
  });
  it("excludes neutral, friendly, incoming and empty targets", () => {
    expect(attackKills(me, me, EMPTY_ADDRESS, false, 100, 30, 100)).toBe(0);
    expect(attackKills(me, me, other, true, 100, 30, 100)).toBe(0);
    expect(attackKills(me, me, me.toUpperCase(), false, 100, 30, 100)).toBe(0);
    expect(attackKills(me, other, me, false, 100, 30, 100)).toBe(0);
    expect(attackKills(me, me, other, false, 100, 0, 100)).toBe(0);
  });
  it("extends only the kill shot and respects disabled attacks", () => {
    const shot = previewShot("attack", 1);
    const d = new Director();
    expect(d.offer({ ...shot, preview: false }, false)).toBeUndefined();
    expect(duration(d.offer(shot, true)!)).toBe(4.9);
    expect(
      duration(
        new Director().offer(
          { ...shot, kind: "attack", energy: 20, kills: 0 },
          true,
        )!,
      ),
    ).toBe(3.45);
    expect(
      duration(new Director().offer(previewShot("support", 1), true)!),
    ).toBe(3.45);
  });
});
