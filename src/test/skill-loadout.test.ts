import { describe, expect, it } from "vitest";
import { buildKit, heroUnit, initBattle } from "@/game/combat";
import { heroSkills, heroStats, newHero, normalizeHero } from "@/game/data";
import { heroFighter } from "@/game/panels";

describe("restored skill loadouts", () => {
  it("preserves saved ranks and loads unlocked abilities into the real battle", () => {
    const hero = newHero("Knight", "warrior");
    hero.level = 30;
    hero.talents = { w_g3: 1 };
    hero.passives = { brace: 2 };
    hero.insight = 7;
    hero.skillLoadout = ["slam"];
    normalizeHero(hero);
    expect(hero.talents).toEqual({ w_g3: 1 });
    expect(hero.passives).toEqual({ brace: 2 });
    expect(hero.insight).toBe(7);
    const fighter = heroFighter(hero, heroStats(hero), "male");
    const battle = initBattle(fighter, [{ ...fighter, cls: undefined, hp: 10000 }]);
    expect(heroUnit(battle).kit.map(s => s.id)).toEqual(["strike", "slam"]);
  });

  it("always keeps the basic attack and ignores locked or unknown skill IDs", () => {
    const hero = newHero("Mage", "mage");
    expect(buildKit(hero.cls, heroSkills(hero), ["winter", "invented"]).map(s => s.id)).toEqual(["bolt"]);
    expect(buildKit(hero.cls, heroSkills(hero)).some(s => s.id === "meteor")).toBe(true);
  });
});