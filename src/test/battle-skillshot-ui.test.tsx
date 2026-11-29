import { describe, expect, it } from "vitest";
import { shotFor } from "@/game/battle-shots";
import mageOrb from "@/assets/fx/skills/mage-orb.svg";
import warriorWave from "@/assets/fx/skills/warrior-wave.svg";
import archerArrow from "@/assets/fx/skills/archer-arrow.svg";
import beastClaw from "@/assets/fx/skills/beast-claw.svg";

describe("battle skillshots", () => {
  it("gives every class its own skillshot, and monsters a claw", () => {
    expect(shotFor("warrior")).toBe(warriorWave);
    expect(shotFor("mage")).toBe(mageOrb);
    expect(shotFor("archer")).toBe(archerArrow);
    expect(shotFor("mage", true)).toBe(beastClaw);
  });

});
