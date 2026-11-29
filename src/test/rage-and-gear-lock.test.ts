import { describe, expect, it, vi } from "vitest";
import { initBattle, playerAct, heroUnit } from "@/game/combat";
import { canWear, clampDropLevel, equipItem, makeItem, newHero, normalizeHero, unequipItem } from "@/game/data";
import { rollLoot } from "@/game/logic";

describe("grandfathered equipment", () => {
  it("keeps already-worn level-70 gear on a level-1 player across repeated loads", () => {
    const h = newHero("Lock", "warrior");
    h.level = 1;
    const gear = makeItem("warrior", 70, 0, "weapon");
    h.equipment.weapon = gear;
    const bag = [...h.inventory];
    normalizeHero(h);
    normalizeHero(h);
    expect(h.equipment.weapon).toEqual(gear);
    expect(h.inventory).toEqual(bag);
  });

  it("refuses all new equipment above the player's current level without displacing old gear", () => {
    const h = newHero("Lock", "warrior");
    h.level = 30;
    const old = makeItem("warrior", 70, 0, "weapon");
    const incoming = makeItem("warrior", 31, 0, "weapon");
    h.equipment.weapon = old;
    h.inventory.push(incoming);
    expect(equipItem(h, incoming, "weapon")).toBeNull();
    expect(h.equipment.weapon).toEqual(old);
    expect(h.inventory).toContainEqual(incoming);
    incoming.ilvl = 30;
    expect(equipItem(h, incoming, "weapon")).toBe("weapon");
    expect(h.inventory).toContainEqual(old);
  });

  it("does not grandfather an item after the player voluntarily takes it off", () => {
    const h = newHero("Lock", "warrior");
    h.level = 1;
    const gear = makeItem("warrior", 70, 0, "weapon");
    h.equipment.weapon = gear;
    expect(unequipItem(h, gear, 100)).toBe(true);
    expect(equipItem(h, gear)).toBeNull();
    expect(h.equipment.weapon).toBeUndefined();
    expect(h.inventory).toContainEqual(gear);
  });

  it("limits drops to five levels above the player including level zero", () => {
    const rng = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      for (const level of [0, 1, 30, 90, 140]) {
        expect(clampDropLevel(level, 9999)).toBe(level + 5);
        const h = newHero("Drop", "warrior");
        h.level = level;
        const loot = rollLoot(h, 1000, 1);
        expect(loot?.ilvl).toBe(level + 5);
      }
      expect(canWear(0, { ilvl: 1 })).toBe(false);
    } finally { rng.mockRestore(); }
  });
});

describe("restored skill combat", () => {
  it("spends Rage on Bloodrage with healing and a real cooldown instead of an automatic rage strike", () => {
    const s = initBattle({ name: "Knight", img: "", cls: "warrior", level: 10, hp: 1000, atk: 100, def: 0, crit: 0, dodge: 0 },
      [{ name: "Foe", img: "", level: 10, hp: 10000, atk: 1, def: 0, crit: 0, dodge: 0 }]);
    const hero = heroUnit(s);
    hero.hp = 500;
    expect(hero.mana).toBe(40);
    const result = playerAct(s, "rage", ["F0"]);
    expect(result.ok).toBe(true);
    expect(hero.mana).toBe(10);
    expect(hero.cds["rage"]).toBe(5);
    expect(hero.hp).toBe(650);
  });
});