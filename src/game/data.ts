import warriorImg from "@/assets/heroes/knight-male-idle.png";
import { locAll } from "./i18n";
import mageImg from "@/assets/heroes/mage-male-idle.png";
import archerImg from "@/assets/heroes/archer-male-idle.png";
import { talentFx, talentSkills } from "./talents";
import { mergePassiveFx } from "./passives";
import skeletonImg from "@/assets/enemy-skeleton.png";
import goblinImg from "@/assets/enemy-goblin.png";
import demonImg from "@/assets/enemy-demon.png";
import dragonImg from "@/assets/enemy-dragon.png";
import {
  MAX_SOCKETS,
  astralFx,
  gemFx,
  migrateGems,
  normalizeAstrals,
  zeroFx,
  addFx,
  zeroGemFx,
  type Astral,
  type BonusFx,
  type Mat,
} from "./crafting";
import { BATTLES_PER_LEVEL, battlesForLevel, setFx, type BattleEntry, type CombatRecord } from "./progress";
import type { HeroFace } from "./customization";
import { goldGain, scaledGold } from "./gold";
import { drillAttrs, drillFx, statTrainFx } from "./drills";
import { relicFx } from "./guild-tower";
import { normalizeSynth, synthFx } from "./synthesis";
import { enlightenmentFx, soulFx } from "./enlightenment";
import { renownFx } from "./renown";
import { runeFx } from "./runes";
import { awakeningFx } from "./awakening";
import { friendshipHealthPct } from "./friendship";
import { potionFx } from "./potions";
import { guildBuffFx } from "./guild-extras";
import { titleFx } from "./titles";
import { feastFx, normalizeFarm, type FarmState } from "./farm";
import { epicMult } from "./epic-armour";
import { normalizeMine, type MineState } from "./mine";
import { migrateEnchantStones } from "./enchant";
import { MOUNT_LIFETIME_MS } from "./mounts";

export type HeroClass = "warrior" | "mage" | "archer";
export type Slot = "helmet" | "armour" | "boots" | "belt" | "weapon" | "ring" | "talisman";
export type Attr = "str" | "int" | "agi" | "vit";

export const SLOTS: Slot[] = ["helmet", "armour", "boots", "belt", "weapon", "ring", "talisman"];
/** Where a piece is worn. Rings have two positions, every other slot has one. */
export type WearSlot = Slot | "ring2";
export const WEAR_SLOTS: WearSlot[] = [
  "helmet",
  "armour",
  "boots",
  "belt",
  "weapon",
  "ring",
  "ring2",
  "talisman",
];
export const WEAR_LABEL: Record<WearSlot, string> = {
  helmet: "Head",
  armour: "Chest",
  boots: "Feet",
  belt: "Waist",
  weapon: "Weapon",
  ring: "Ring 1",
  ring2: "Ring 2",
  talisman: "Amulet",
};
/** The wear positions a piece of this item slot may occupy. */
export const wearOf = (s: Slot): WearSlot[] => (s === "ring" ? ["ring", "ring2"] : [s]);
/** What a character is wearing, keyed by wear position. */
export type GearRecord = Partial<Record<WearSlot, Item>>;

export const MAX_LEVEL = 140;
/** Gear can be enchanted this far. The climb is the game's long-term gold sink. */
export const ENHANCE_MAX = 60;
/** Gold carries a piece the whole climb: every step up to +60 may be paid in gold. */
export const ENHANCE_GOLD_LIMIT = ENHANCE_MAX;
/** Stats one Fate Stone refinement rank adds, on top of enchantment (see itemStats). */
export const REFINE_STAT_BONUS = 0.02;
/** A piece's refinement rank: its own track, never mixed with `enh` and never capped. */
export const refineRank = (it: { refine?: number }) =>
  Math.max(0, Math.floor(it.refine ?? 0));
export const CONQUEST_LEVEL = 10;
export const canEnterConquest = (level: number) => level >= CONQUEST_LEVEL;
export const INVENTORY_CAP = 40;
export const BAG_ROW = 8;
export const MAX_BAG_ROWS = 10;
/** Bag size for a hero including purchased rows. */
export const bagSize = (h: { bagRows?: number }) => INVENTORY_CAP + BAG_ROW * (h.bagRows ?? 0);
/** Materials live in the bag too: each type takes one slot per stack of MAT_STACK. */
export const MAT_STACK = 9999;
type Stacks = { mats?: Partial<Record<string, number>>; gems?: unknown; chests?: unknown; srv?: { friendship?: { roses?: number } } };
const kinds = (r: unknown) => (r && typeof r === "object" && !Array.isArray(r) ? Object.values(r as Record<string, unknown>).filter((n) => typeof n === "number" && n > 0).length : 0);
/** Bag slots held by stacks: materials per MAT_STACK, plus one per gem kind and chest kind (mirrored by SQL _bag_room). */
export const matSlots = (h: Stacks) =>
  Object.values(h.mats ?? {}).reduce<number>((a, n) => a + (n && n > 0 ? Math.ceil(n / MAT_STACK) : 0), 0) + kinds(h.gems) + kinds(h.chests) + Math.ceil(Math.max(0,h.srv?.friendship?.roses ?? 0)/MAT_STACK);
/** Free room for gear: the bag minus the slots materials occupy (mirrored in guild_vault_withdraw). */
export const invCap = (h: { bagRows?: number } & Stacks) => Math.max(0, bagSize(h) - matSlots(h));
/** Gold cost of the next bag row: 5,000 doubling each row, scaled by the hero's level. */
export const bagRowCost = (h: { bagRows?: number; level?: number }) =>
  scaledGold(5000 * 2 ** (h.bagRows ?? 0), h.level ?? 1);

export const CLASSES: Record<
  HeroClass,
  {
    name: string;
    img: string;
    hp: number;
    atk: number;
    def: number;
    crit: number;
    dodge: number;
    color: string;
    weaponName: string;
  }
> = locAll(
  {
    warrior: {
      name: "Knight",
      img: warriorImg,
      hp: 1.35,
      atk: 1,
      def: 1.35,
      crit: 0,
      dodge: 2,
      color: "var(--blood)",
      weaponName: "Blade",
    },
    mage: {
      name: "Mage",
      img: mageImg,
      hp: 0.85,
      atk: 1.4,
      def: 0.85,
      crit: 5,
      dodge: 4,
      color: "var(--r3)",
      weaponName: "Wand",
    },
    archer: {
      name: "Archer",
      img: archerImg,
      hp: 1,
      atk: 1.15,
      def: 1,
      crit: 12,
      dodge: 10,
      color: "var(--r1)",
      weaponName: "Bow",
    },
  },
  ["name"],
);

export const RARITIES = locAll(
  [
    { name: "Common", mult: 1 },
    { name: "Uncommon", mult: 1.25 },
    { name: "Rare", mult: 1.6 },
    { name: "Epic", mult: 2.1 },
    { name: "Legendary", mult: 2.8 },
    { name: "Mythic", mult: 3.8 },
  ],
  ["name"],
);

export interface Item {
  id: string;
  slot: Slot;
  cls: HeroClass;
  rarity: number;
  ilvl: number;
  icon: number;
  /** Painted band of the gear atlas the icon comes from (see ATLAS_BANDS); absent = 0. */
  art?: number;
  enh: number;
  /** Refinement rank from Fate Stones: its own track, never an enchantment level (see fate.ts). */
  refine?: number;
  name: string;
  /** True when produced by the Forge (the only source of Rare+ armor). */
  crafted?: boolean;
  /** Socketed gem keys (see crafting.ts), null = empty socket. */
  gems?: (string | null)[];
  /** Extra gem sockets cut into the piece at the Forge, on top of the rarity's own (see crafting.ts). */
  holes?: number;
  /** Epic Armour set id (see epic-armour.ts): its pieces carry a large stat multiplier. */
  epic?: string;
}

export interface ItemStats {
  atk: number;
  def: number;
  hp: number;
  crit: number;
}

// ---------- Gear atlas (one 1920x2144 painting of stacked 1920x1072 bands) ----------
const C6: Record<HeroClass, number[]> = {
  warrior: [62, 156, 250, 343, 437, 530],
  mage: [692, 785, 878, 971, 1064, 1157],
  archer: [1320, 1413, 1506, 1599, 1692, 1785],
};
const C8: Record<HeroClass, number[]> = {
  warrior: [66, 134, 202, 270, 338, 406, 474, 542],
  mage: [697, 765, 833, 901, 969, 1037, 1105, 1173],
  archer: [1327, 1395, 1463, 1531, 1599, 1667, 1735, 1803],
};
const ROW6: Partial<Record<Slot, [number, number]>> = {
  helmet: [142, 80],
  armour: [266, 82],
  boots: [395, 80],
  belt: [517, 76],
  weapon: [633, 115],
};
export const ATLAS_W = 1920;
/** Height of one painted band of the atlas: every gear update is a full class sheet this tall. */
export const ATLAS_BAND_H = 1072;
/** Bands stacked in `src/assets/gear-atlas.jpg`: 0 = original class gear, 1 = relic collection art. */
export const ATLAS_BANDS = 2;
export const ATLAS_H = ATLAS_BAND_H * ATLAS_BANDS;
/** Both painted gear updates, kept side by side so old and new equipment always coexist. */
export const GEAR_ERAS = locAll(
  [
    { band: 0, name: "Classic", note: "Original class gear sheet" },
    { band: 1, name: "Relic", note: "Relic collection sheet" },
  ],
  ["name"],
  ["note"],
);

/** Where one icon sits inside its band; `band` picks the painted sheet the icon is drawn from. */
export function iconRect(
  item: Pick<Item, "slot" | "cls" | "icon">,
  band = 0,
): { x: number; y: number; w: number; h: number } {
  const top = Math.max(0, Math.min(ATLAS_BANDS - 1, Math.floor(band))) * ATLAS_BAND_H;
  if (item.slot === "ring") {
    const i = item.icon % 16;
    return { x: C8[item.cls][i % 8], y: top + (i >= 8 ? 856 : 792), w: 58, h: 56 };
  }
  if (item.slot === "talisman") {
    return { x: C8[item.cls][item.icon % 8], y: top + 958, w: 58, h: 58 };
  }
  const [y, h] = ROW6[item.slot]!;
  return { x: C6[item.cls][item.icon % 6], y: top + y, w: 84, h };
}
export function iconCount(slot: Slot) {
  return slot === "ring" ? 16 : slot === "talisman" ? 8 : 6;
}

/**
 * The icon a piece of this rarity rolls within its band. Every painted icon of a slot is reachable:
 * the pool is swept once across the rarity ladder, so the full atlas — both bands — is worn in game.
 */
export function iconTier(slot: Slot, rarity: number, rand = Math.random) {
  const count = iconCount(slot);
  const step = count / RARITIES.length;
  return Math.min(count - 1, Math.floor(rarity * step + rand() * (step + 1)));
}

/** A random painted band: ordinary drops and crafts wear art from every gear update. */
export const rollArt = (rand = Math.random) =>
  Math.min(ATLAS_BANDS - 1, Math.floor(rand() * ATLAS_BANDS));

// ---------- Names ----------
const PREFIX = [
  "Worn",
  "Iron",
  "Bloodforged",
  "Moonlit",
  "Dread",
  "Abyssal",
  "Crimson",
  "Soulbound",
  "Eclipse",
  "Ancient",
];
const SLOT_NAMES: Record<HeroClass, Record<Slot, string>> = {
  warrior: {
    helmet: "Helm",
    armour: "Plate",
    boots: "Greaves",
    belt: "Girdle",
    weapon: "Blade",
    ring: "Signet",
    talisman: "Sigil",
  },
  mage: {
    helmet: "Hood",
    armour: "Robe",
    boots: "Slippers",
    belt: "Sash",
    weapon: "Wand",
    ring: "Band",
    talisman: "Crystal",
  },
  archer: {
    helmet: "Cowl",
    armour: "Jerkin",
    boots: "Treads",
    belt: "Quiver Belt",
    weapon: "Bow",
    ring: "Loop",
    talisman: "Fang",
  },
};
const SUFFIX = [
  "",
  "",
  "of Ash",
  "of the Moon",
  "of Ruin",
  "of Kings",
  "of the Void",
  "of Eternity",
];

const rnd = (n: number) => Math.floor(Math.random() * n);
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/**
 * The best rarity a hero of this level can obtain from the world. Luck alone never replaces the
 * work: nothing above Rare drops before level 40, then Epic, Legendary and finally Mythic open up.
 * Forge recipes are unaffected — those are deliberate, expensive crafts.
 */
export function rarityCap(level: number): number {
  if (level < 40) return 2;
  if (level < 55) return 3;
  if (level < 70) return 4;
  return 5;
}

/**
 * Rarity rolls keep Epic and above scarce, but grey (Common), green (Uncommon) and blue (Rare) gear
 * is the everyday loot: about 12% blue and 30% green before luck. A lucky bump (LUCKY_BUMP_CHANCE)
 * can lift a grey or green roll one grade, never past blue, so a plain fight sometimes surprises.
 */
export const LUCKY_BUMP_CHANCE = 0.12;
export function rollRarity(stage: number, luck: number, minRarity = 0, level = stage, rand: () => number = Math.random): number {
  const r = rand() * 100 - Math.min(10, stage * 0.05 + luck * 0.025);
  let rolled = r < 0.12 ? 5 : r < 0.7 ? 4 : r < 2.8 ? 3 : r < 15 ? 2 : r < 45 ? 1 : 0;
  if (rolled < 2 && rand() < LUCKY_BUMP_CHANCE) rolled++;
  return Math.min(rarityCap(level), Math.max(rolled, minRarity));
}

export function makeItem(cls: HeroClass, ilvl: number, rarity: number, slot?: Slot): Item {
  const s = slot ?? SLOTS[rnd(SLOTS.length)];
  const prefix = PREFIX[Math.min(PREFIX.length - 1, rarity * 2 + rnd(2))];
  const suffix = rarity >= 2 ? SUFFIX[rnd(SUFFIX.length)] : "";
  return {
    id: uid(),
    slot: s,
    cls,
    rarity,
    ilvl: Math.max(1, Math.floor(ilvl)),
    icon: iconTier(s, rarity),
    art: rollArt(),
    enh: 0,
    name: `${prefix} ${SLOT_NAMES[cls][s]} ${suffix}`.trim(),
  };
}

export function itemStats(it: Item): ItemStats {
  const base = (8 + it.ilvl * 4) * RARITIES[it.rarity].mult * (1 + it.enh * 0.1) * (1 + refineRank(it) * REFINE_STAT_BONUS) * epicMult(it.epic);
  const z = { atk: 0, def: 0, hp: 0, crit: 0 };
  switch (it.slot) {
    case "weapon":
      z.atk = base * 1.6;
      break;
    case "armour":
      z.def = base * 0.9;
      z.hp = base * 3;
      break;
    case "helmet":
      z.def = base * 0.6;
      z.hp = base * 2;
      break;
    case "boots":
      z.def = base * 0.5;
      z.atk = base * 0.4;
      break;
    case "belt":
      z.hp = base * 3.5;
      break;
    case "ring":
      z.atk = base * 0.7;
      z.crit = 1 + it.rarity * 1.2;
      break;
    case "talisman":
      z.atk = base * 0.5;
      z.hp = base * 1.5;
      z.crit = it.rarity * 0.6;
      break;
  }
  return {
    atk: Math.round(z.atk),
    def: Math.round(z.def),
    hp: Math.round(z.hp),
    crit: +z.crit.toFixed(1),
  };
}

export function itemScore(it: Item) {
  const s = itemStats(it);
  return s.atk * 2 + s.def * 1.5 + s.hp * 0.2 + s.crit * 10;
}

export function sellValue(it: Item) {
  return Math.round(it.ilvl * 3 * RARITIES[it.rarity].mult * (1 + it.enh * 0.3));
}
/** What the Night Market charges for a piece: a steep markup over salvaging it, rising with the buyer's level. */
export function buyPrice(it: Item, level = 1) {
  return scaledGold(sellValue(it) * 16, level);
}
/**
 * Enhancing at the Forge: the item's own level and the hero's level both raise the price, and each
 * further step costs more than the last. Gold alone carries a piece all the way to +60, and every
 * step adds a real chunk of stats (see itemStats).
 */
export function enhanceCost(it: Item, level = 1) {
  return scaledGold(it.ilvl * 2.4 * Math.pow(it.enh + 1, 1.4), level);
}
/**
 * Success chance falls with the enhancement level. The opening steps are near-certain, but the
 * roll keeps dropping (nothing below the master smith's 12% floor), so the deep enchantments stay
 * a gamble even with gold to spare.
 */
export function enhanceChance(it: Item) {
  return Math.max(0.12, 1 - it.enh * 0.021);
}
/** True when gold alone may still buy the next step (it may, the whole way to +60). */
export const goldEnhanceAllowed = (it: Item) => it.enh < ENHANCE_GOLD_LIMIT;
/** True when the piece is already at the forge's highest enchantment. */
export const enhanceMaxed = (it: Item) => it.enh >= ENHANCE_MAX;
/** Enchantment Stones needed to enhance: 1 per 3 enhancement levels. */
export const enchantStoneCost = (it: Item) => 1 + Math.floor(it.enh / 3);
/**
 * Enchanting with a stone: any grade may be used on any piece. The stone's own grade adds its
 * bonus to the roll, but rarer gear resists the attempt — and it resists a low-grade stone far
 * more than a high-grade one, so cheap stones on Mythic gear stay a real gamble. The roll never
 * reaches certainty, so even a Lv 9 stone keeps a sliver of bad luck.
 */
export const enhanceStoneChance = (it: Item, stoneLevel = 2) => {
  const grade = Math.max(2, Math.min(9, Math.round(Number.isFinite(stoneLevel) ? stoneLevel : 2)));
  const rarity = Math.max(0, Math.min(RARITIES.length - 1, it.rarity));
  // Each rarity step above Common resists the stone: a Lv 2 stone loses 9% per step, a Lv 9
  // stone only 2%, so rare gear answers far better to the deeper grades.
  const resist = Math.max(0, rarity - 1) * Math.max(0.02, 0.11 - grade * 0.01);
  return Math.max(0.05, Math.min(0.99, enhanceChance(it) + grade * 0.1 - resist));
};

// ---------- Wearing gear ----------
/** Which wear position a worn item occupies. */
export function posOf(eq: GearRecord, id: string): WearSlot | undefined {
  return WEAR_SLOTS.find((p) => eq[p]?.id === id);
}

/** How far above the hero's level a drop may roll. */
export const DROP_LEVEL_AHEAD = 5;
/** The level a piece of equipment requires: its own item level. */
export const itemLevel = (it: Pick<Item, "ilvl">) => Math.max(1, Math.floor(it.ilvl));
/** Whether a hero of this level meets a piece's requirement. */
export const canWear = (level: number, it: Pick<Item, "ilvl">) => itemLevel(it) <= Math.max(0, Math.floor(level));
/** The highest item level a drop may have for a hero of this level. */
export const dropLevelCap = (level: number) => Math.max(0, Math.floor(level)) + DROP_LEVEL_AHEAD;
/** Clamp any rolled item level into the hero's legal drop band (level .. level + 5). */
export const clampDropLevel = (level: number, ilvl: number) => {
  const lv = Math.max(0, Math.floor(level));
  return Math.min(dropLevelCap(lv), Math.max(lv, Math.floor(ilvl)));
};

/** The piece a new item would displace: nothing while a position is free, else the weakest worn one. */
export function wornCompare(h: { equipment: GearRecord }, it: Item): Item | undefined {
  const pos = wearOf(it.slot);
  if (pos.some((p) => !h.equipment[p])) return undefined;
  return h.equipment[weakestWorn(h.equipment, pos)!];
}

/**
 * Put a piece on: it fills the first free position for its slot, and when every position
 * is taken it replaces the weakest one — a second ring never silently overwrites the first.
 * Returns the position used, or null when the piece could not be worn.
 *
 * A piece carries a required level equal to its item level (see `itemLevel`), so nothing can be
 * newly worn above the hero's own level. Existing worn pieces are not revalidated.
 */
export function equipItem(
  h: { equipment: GearRecord; inventory: Item[]; level: number },
  it: Item,
  at?: WearSlot,
): WearSlot | null {
  if (!canWear(h.level, it)) return null;
  const pos = wearOf(it.slot);
  const target =
    (at && pos.includes(at) ? at : undefined) ??
    pos.find((p) => !h.equipment[p]) ??
    weakestWorn(h.equipment, pos);
  if (!target) return null;
  h.inventory = h.inventory.filter((i) => i.id !== it.id);
  const old = h.equipment[target];
  if (old) h.inventory.unshift(old);
  h.equipment[target] = it;
  return target;
}

/** Take a worn piece off into the bag. False when the bag is full or the piece isn't worn. */
export function unequipItem(
  h: { equipment: GearRecord; inventory: Item[] },
  it: Item,
  cap: number,
): boolean {
  const pos = posOf(h.equipment, it.id);
  if (!pos || h.inventory.length >= cap) return false;
  delete h.equipment[pos];
  h.inventory.unshift(it);
  return true;
}

function weakestWorn(eq: GearRecord, pos: WearSlot[]): WearSlot | undefined {
  const filled = pos.filter((p) => eq[p]);
  return filled.length
    ? filled.reduce((a, b) => (itemScore(eq[a]!) <= itemScore(eq[b]!) ? a : b))
    : undefined;
}

// ---------- Hero ----------
export interface Hero {
  /** Server-owned wallet and cosmetics. Written only by SECURITY DEFINER RPCs and the payment
   *  server, never by the client save. */
  srv?: {
    awakeningExpansion?: import('./awakening-frontiers').FrontierState;
    friendship?: { roses?: number; points?: number };
    premium?: {
      balance?: number;
      vip?: { level?: number; until?: string | null };
      claimed?: string;
      history?: { at: string; kind: string; amount: number; detail: string }[];
    };
    /** Owned cosmetic ids, scroll stock and the older lucky-shot bank, all granted by the server. */
    luckyShots?: number;
    buffs?: Record<string, number>;
    cosmetics?: string[];
    scrolls?: Record<string, number>;
  };
  name: string;
  cls: HeroClass;
  level: number;
  xp: number;
  paragon: number;
  /** Chosen profile portrait, an index into the shared sheet (see AvatarIcon). */
  avatar?: number;
  gold: number;
  /** Void Crystals: the rare currency of level-ups and boss victories, spent on advanced barracks training. */
  voidCrystals?: number;
  /** Battle Essence: earned from battles after level 20, spent on Enlightenment (see enlightenment.ts). */
  battleEssence?: number;
  /** Enlightenment level: each level grants +1% to attack, defense and health (see enlightenment.ts). */
  enlightenment?: number;
  /** Soul Shards: chance-based drops from battles, spent on permanent stat infusions (see enlightenment.ts). */
  soulShards?: number;
  /** Soul infusion ranks by stat id (see enlightenment.ts). */
  soulInfusions?: Record<string, number>;
  attrs: Record<Attr, number>;
  equipment: GearRecord;
  inventory: Item[];
  /** Items earned while the bag was full; claim them from the Armory. */
  overflow?: Item[];
  bagRows?: number;
  /** Upgrade levels of castle buildings, by building id (see barracks.ts). */
  buildings?: Record<string, number>;
  /** The Gold Mine: its upgrade level and the gold its cart has banked since the hero last collected (see mine.ts). */
  mine?: MineState;
  /** Christmas snow chest: snowballs held and when the chest was last opened (see snow-chest.ts). */
  snow?: { balls: number; chestAt?: number };
  /** The banner this hero planted on the world map; every lord can read it (see worldcastles.ts). */
  worldCastle?: { x: number; y: number; at: string; fort?: number };
  /** World Tree: today's bounty ledger and the sealed vaults already broken (see worldtree.ts). */
  worldTree?: {
    bounties?: {
      day?: string;
      gold?: number;
      ore?: number;
      boss?: number;
      castle?: number;
      claimed?: string[];
    };
    caches?: string[];
  };
  stage: number;
  spire: number;
  /** Battles fought since the last level-up; 40 of them pay the next level (see recordBattle). */
  levelBattles?: number;
  /** The level the battle counter belongs to, so a level-up from any source resets the count. */
  battleLevel?: number;
  /** Best floor reached in each dungeon of the Spire Gate, by dungeon id (see spire-party.ts). */
  spireFloors?: Record<string, number>;
  spireVentures?: import("./spire-ventures").VentureState;
  /** The player has opened the game guide at least once (see guide.ts). */
  guideSeen?: boolean;
  merchant: Item[];
  wins: number;
  quests?: string[];
  dungeons?: Record<string, number>;
  /** Chosen face for the layered portrait; absent keeps the original painted model (see customization.ts). */
  face?: HeroFace;
  talents?: Record<string, number>;
  bonusPts?: number;
  skillLoadout?: string[];
  spec?: string;
  passives?: Record<string, number>;
  insight?: number;
  record?: CombatRecord;
  history?: BattleEntry[];
  /** Achievement ids whose one-time reward was claimed. */
  achClaimed?: string[];
  mats?: Partial<Record<Mat, number>>;
  gems?: Record<string, number>;
  /** Enchantment Stones of grades 2-9 by grade; the old grade-1 stone was removed (see enchant.ts). */
  enchantStones?: Record<string, number>;
  astrals?: Astral[];
  astralSlots?: (string | null)[];
  crafts?: number;
  /** Endgame: highest difficulty cleared per challenge boss. */
  challenges?: Record<string, number>;
  /** Endless Conquest: tokens earned from cleared floors and spent in the Conquest Gate, plus the
   *  blitz allowance, the Conquest Keys waiting in the pack and the Greek day a lit key covers
   *  (see conquest.ts). */
  conquest?: { tokens?: number; blitzDay?: string; blitzUsed?: number; keyDay?: string; keys?: number };
  /** A blitz that is still out on its ten-minute run, with the rewards it will pay when it lands (see blitz-run.ts). */
  blitzRun?: {
    gate: "campaign" | "conquest";
    startedAt: number;
    endsAt: number;
    /** The run's full length when it started, after any VIP speed bonus. */
    durationMs?: number;
    target: number;
    xp: number;
    gold: number;
    tokens?: number;
  };
  /** Daily stamina for the Greek day and the potions in the pouch (see stamina.ts). */
  stamina?: { day?: string; used?: number; potions?: number };
  /** Blood Arena duels: the 12-hour window that began with the first duel and how many it has spent (see arena-limits.ts). */
  arena?: { windowStart?: number; used?: number };
  /** Stamina Potions in the pouch (its own field since the first stamina system). */
  staminaPotions?: number;
  /** Vulcan Cards in the pack: one is burned at the Spire Gate for an extra run that UTC day (see vulcan.ts). */
  vulcan?: number;
  /** Unread XP Scrolls (see xp-scrolls.ts). */
  xpScrolls?: number;
  /** Cached expiry (ms) of the guild's active buffs, refreshed from the server (see guild-extras.ts). */
  guildBuffs?: Record<string, number>;
  /** Other consumable potions by id (see potions.ts). */
  potions?: Record<string, number>;
  /** Running elixir buffs: potion id → when the buff ends (see potions.ts). */
  potionBuffs?: Record<string, number>;
  /** Hourly Auction House catalogue stock (see catalogue.ts). */
  catalogue?: { hour: string; items: Item[] };
  /** The quest board: counter snapshot taken when it opened, plus the ids already claimed (see level-quests.ts). */
  levelQuests?: { base: Record<string, number>; claimed: string[] };
  /** Barracks drill ranks by drill id (see drills.ts). */
  drills?: Record<string, number>;
  /** Barracks attribute drill ranks by attribute — permanent bonuses to Str/Int/Agi/Vit (see drills.ts). */
  attrDrills?: Record<string, number>;
  /** Advanced (Void Crystal) attribute ranks: endless, five points each (see drills.ts). */
  advancedDrills?: Record<string, number>;
  /** Individual stat training ranks by stat id — permanent percentage bonuses (see drills.ts). */
  statTrains?: Record<string, number>;
  /** Renown earned from won battles, spent on the hero's own permanent upgrades (see renown.ts). */
  renown?: number;
  /** Renown upgrade ranks by track id (see renown.ts). */
  renownRanks?: Record<string, number>;
  /** Gold-bought mounts, the ridden one and each lease's end (Diamond mounts live in srv.mounts; see mounts.ts). */
  mounts?: { owned?: string[]; active?: string; until?: Record<string, number> };
  /** Post-90 Awakening progress (see awakening.ts). */
  awakening?: import("./awakening").AwakeningState;
  /** Carved rune ranks by rune id (see runes.ts). */
  runes?: Record<string, number>;
  /** The VIP Black Market's current stock (see black-market.ts). */
  blackMarket?: { window: number; items: Item[]; mats: { mat: import("./crafting").Mat; qty: number; gold: number }[]; sold: string[]; lucky?: boolean };
  /** Bestiary entries the character has defeated, by bestiary id. */
  kills?: Record<string, number>;
  /** Every monster defeated in a won battle (level quests count it beside the bestiary). */
  slain?: number;
  weekly?: { week: number; kills: number; claimed: boolean };
  /** Guild coins earned by contributing gold; spent in the guild shop and reliquary. */
  guildCoins?: number;
  /** Reliquary attunement level per woken guild relic (0-5). */
  relicAttune?: Record<string, number>;
  /** Fishing Pier: casts spent today and fish caught in total. */
  fishing?: { day: string; casts: number; caught: number };
  /** Minigame Hall plays per UTC day, keyed by game id. */
  minigames?: { day: string; plays: Record<string, number> };
  /** Guild ledger: gold given to the guild and coins spent in the hall (see guild-tower.ts). */
  guildLedger?: { donated?: number; spent?: number };
  /** Synthesis armour: forged pieces ("<tier>:<slot>") and the set worn in each slot (see synthesis.ts). */
  synth?: { crafted?: string[]; worn?: Record<string, number> };
  /** Boss-event participations toward the five-kill reward, by event id (see event-rewards.ts). */
  eventBoss?: Record<string, number>;
  /** 30-day reward boards: the free board's progress, and the VIP board's own ledger (see daily-rewards.ts). */
  dailyRewards?: {
    day?: number;
    last?: string;
    cycles?: number;
    vip?: { day?: number; last?: string; cycles?: number };
  };
  /** The two VIP-only daily activities: today's baseline counters and the claimed ids (see vip-activities.ts). */
  vipActivities?: { day: string; base: { wins?: number; crafts?: number }; claimed: string[] };
  /** Chest items waiting in the vault, by chest id (see chests.ts). */
  chests?: Partial<Record<"gold" | "gem", number>>;
  /** Periodic free reward chest: when it was last collected and how many have been collected (see chests.ts). */
  rewardChest?: { last?: number; claims?: number };
  /** Relic collection: pieces recovered from the class trials, by piece id (see relics.ts). */
  relics?: { found?: Record<string, number>; clears?: Record<string, number> };
  /** World-reset stamp (see world-reset.ts). A save without the current stamp restarts at level 0. */
  resetAt?: string;
  /** Title ids the hero has claimed (see titles.ts). */
  titleClaimed?: string[];
  /** The currently equipped title id (see titles.ts). */
  equippedTitle?: string;
  /** One-time patch gold grant: 1000 gold per player after the titles/astral patch. */
  patchGoldClaimed?: boolean;
  /** One-time repair that put the gear the level lock had moved to the bag back on (see restorePreLockGear). */
  gearRestored?: boolean;
  /** Daily bonus chest: every 30 min till level 30, mostly gold (see daily-chest.ts). */
  dailyChest?: { last?: number; claims?: number };
  /** Astral summon counter for RNG gating (see crafting.ts). */
  astralSummons?: number;
  /** The Farm: its own level, Farm XP, sixteen plots, the Bloodoak and the seed pouch (see farm.ts). */
  farm?: FarmState;
}

const STARTER_NAMES: Partial<Record<Slot, string>> = {
  helmet: "Recruit's Hood",
  armour: "Recruit's Garb",
  boots: "Recruit's Boots",
  belt: "Recruit's Belt",
  talisman: "Recruit's Charm",
};

/** Basic starting gear: common, level 1, and named outside the gear families so a new hero never
 *  begins with a set bonus they did not earn. */
function starterItem(cls: HeroClass, slot: Slot): Item {
  return {
    id: uid(),
    slot,
    cls,
    rarity: 0,
    ilvl: 1,
    icon: 0,
    enh: 0,
    name:
      slot === "weapon"
        ? `Recruit's ${CLASSES[cls].weaponName}`
        : (STARTER_NAMES[slot] ?? "Recruit's Gear"),
  };
}

export function newHero(name: string, cls: HeroClass): Hero {
  // A new hero walks out of the gate fully kitted in common gear: the first zones teach the game
  // instead of demanding a grind. Better pieces still have to be earned (see rarityCap).
  const gear: GearRecord = {
    weapon: starterItem(cls, "weapon"),
    armour: starterItem(cls, "armour"),
    helmet: starterItem(cls, "helmet"),
    boots: starterItem(cls, "boots"),
    belt: starterItem(cls, "belt"),
    talisman: starterItem(cls, "talisman"),
  };
  return {
    name,
    cls,
    level: 1,
    xp: 0,
    paragon: 0,
    gold: 100,
    voidCrystals: 0,
    attrs: { str: 0, int: 0, agi: 0, vit: 0 },
    equipment: gear,
    inventory: [],
    stage: 1,
    spire: 1,
    merchant: [],
    wins: 0,
  };
}

/** Levels past this point leave the opening acts: the bill starts climbing a curve. */
export const LATE_LEVEL = 20;
/** Fights a level costs below LATE_LEVEL — the opening still teaches the game without showering levels. */
export const EASY_FIGHTS = 10;
/** Fights the climb adds at LATE_LEVEL itself (+6), then grows with GRIND_RAMP below. */
export const GRIND_FIGHTS = 6;
/** How the extra bill grows level on level: a gentle power curve, never a wall.
 *  A level costs 16 fights at 20, 46 at 30, 69 at 40, 107 at 60, 141 at 80 and 229 at the cap. */
export const GRIND_RAMP = 0.75;
/** Levels past this point are the deep game, where secondary payouts taper (see levelShareScale). */
export const DEEP_LEVEL = 30;
/** Past this level the climb steepens a hair more, level on level (see LATE_CURVE_PER_LEVEL). */
export const LATE_CURVE_LEVEL = 40;
/**
 * Extra bill per level past 40: 0.15% of the level's own fight count, so level 41 asks for a fight
 * more than level 40 and the cap about a seventh more. Enough that the late climb feels longer,
 * never enough to become a wall.
 */
export const LATE_CURVE_PER_LEVEL = 0.0015;
/** Every level's fight bill is multiplied by this: 1.1 makes levelling 10% harder at every level
 *  (11 fights a level below 20 instead of 10). Change it here, never per call site. */
export const LEVEL_COST_MULTIPLIER = 1.1;

/** Every level costs exactly this many battles (see recordBattle in progress.ts). */
export { BATTLES_PER_LEVEL, battlesForLevel };

/** Fights one level costs. The climb is deliberately flat: every level asks for 40 battles,
 *  whether it is the second level or the hundredth, so progress is predictable and readable. */
export function fightsToLevel(level: number) {
  return battlesForLevel(level);
}

/** From this level every level asks MID_RAMP_PER_LEVEL more fights than the plain curve, so the
 *  road to Awakening (level 90) is a season of play, roughly twice the old climb. */
export const MID_RAMP_LEVEL = 30;
export const MID_RAMP_PER_LEVEL = 0.03;

/** The fight bill before LEVEL_COST_MULTIPLIER: ten a level below 20, then the smooth climb. */
export function baseFightsToLevel(level: number) {
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  if (lv < LATE_LEVEL) return EASY_FIGHTS;
  const base = EASY_FIGHTS + Math.round(GRIND_FIGHTS * Math.pow(lv - LATE_LEVEL + 1, GRIND_RAMP));
  // Past level 40 every level costs a touch more again, so the deep climb stays a long road.
  if (lv <= LATE_CURVE_LEVEL) return base;
  return Math.round(base * (1 + (lv - LATE_CURVE_LEVEL) * LATE_CURVE_PER_LEVEL));
}

/** XP one campaign fight at this level pays (before scroll buffs). The level bill is priced in
 *  exactly this, so a level takes `fightsToLevel` fights (see xpToNext). */
export function xpPerFight(level: number) {
  return stageRewards(Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)))).xp;
}

/** Battles still owed for the next level. The saved counter is the truth once a hero has fought;
 *  an older save without one falls back to the XP it has banked. */
export function fightsToNextLevel(h: Pick<Hero, "level" | "paragon" | "xp" | "levelBattles">) {
  if (h.levelBattles !== undefined) { const need = battlesForLevel(h.level); return Math.max(1, need - Math.min(need, Math.max(0, Math.floor(h.levelBattles)))); }
  const left = Math.max(0, xpToNext(h) - h.xp);
  return Math.max(1, Math.ceil(left / Math.max(1, xpPerFight(h.level))));
}

/**
 * The XP one level costs: exactly `fightsToLevel` fights at the hero's own level — the same
 * numbers the HUD and the gate show. No flat padding and no hidden share, so "N fights to level"
 * is literally true: N campaign wins at the frontier fill the bar (see campaignFightRewards).
 * Ascension bills compound 10% each.
 */
export function xpToNext(h: Pick<Hero, "level" | "paragon">) {
  const lv = Math.min(MAX_LEVEL, h.level);
  const bill = fightsToLevel(lv) * xpPerFight(lv);
  return h.level < MAX_LEVEL ? bill : Math.round(bill * Math.pow(1.1, h.paragon));
}

/** Share of its nominal value a level-relative payout (a quest, a commission) is worth at a level.
 *  Below the deep wall it is 1, so a quest is a real slice of the next level. Past the wall the
 *  share shrinks (level 30 ≈ 80%, 40 ≈ 27%, 60 ≈ 11%, floored at 10%): a fixed percentage of an
 *  ever-growing level bill can never carry progression on its own, so fighting stays the engine. */
export function levelShareScale(level: number) {
  if (level < DEEP_LEVEL) return 1;
  return Math.max(0.1, 1 / (1 + 0.25 * (level - DEEP_LEVEL + 1)));
}

/** Stages past this point are the hard half of the campaign: foes grow faster than the road below it. */
export const HARD_STAGE = 30;
/** Levels past this point are the deep grind: rewards taper so each level takes many sessions. */
export const GRIND_LEVEL = 20;

export interface Stats {
  hp: number;
  atk: number;
  def: number;
  crit: number;
  dodge: number;
  power: number;
  patk: number;
  matk: number;
  pdef: number;
  mdef: number;
  critDmg: number;
  pen: number;
  acc: number;
  block: number;
  heal: number;
}
export interface PowerSource {
  label: string;
  power: number;
}

/**
 * The gear level lock once took every worn piece above the hero's level off and appended it to the
 * end of the bag, in wear-position order. The lock stays, but those pieces are grandfathered back on
 * once, so a player wears what they wore before the update again. New drops are unshifted to the
 * front of the bag, so the pieces the lock moved are the trailing run of above-level gear; nothing
 * found after the update is touched, and a stronger piece worn now is never displaced.
 */
function restorePreLockGear(h: Hero) {
  if (h.gearRestored) return;
  h.gearRestored = true;
  // Walk the bag from the end. The lock appended what it took off in wear-position order, and
  // everything found since is unshifted to the front, so the run ends where that order breaks.
  const restores: { pos: WearSlot; it: Item }[] = [];
  let limit = WEAR_SLOTS.length;
  for (let i = h.inventory.length - 1; i >= 0 && limit > 0; i -= 1) {
    const it = h.inventory[i];
    if (canWear(h.level, it)) break;
    const pos = wearOf(it.slot)
      .filter((p) => WEAR_SLOTS.indexOf(p) < limit)
      .pop();
    if (!pos) break;
    restores.push({ pos, it });
    limit = WEAR_SLOTS.indexOf(pos);
  }
  for (const { pos, it } of restores) {
    const worn = h.equipment[pos];
    if (worn && itemScore(worn) >= itemScore(it)) continue;
    h.inventory = h.inventory.filter((x) => x.id !== it.id);
    if (worn) h.inventory.unshift(worn);
    h.equipment[pos] = it;
  }
}

/** Upgrade old saves (Might/Vitality/Bulwark/Fortune) to Str/Int/Agi/Vit. */
export function normalizeHero(h: Hero): Hero {
  const a = h.attrs as unknown as {
    str?: number;
    int?: number;
    agi?: number;
    vit?: number;
    armor?: number;
    luck?: number;
  };
  if (a.int === undefined || a.agi === undefined) {
    h.attrs = { str: a.str ?? 0, int: 0, agi: a.luck ?? 0, vit: (a.vit ?? 0) + (a.armor ?? 0) };
  }
  // The seventh (top) rarity tier and its save fields are gone: drop any leftover pieces and
  // fields so older saves keep loading after the tier's removal.
  const maxRarity = RARITIES.length - 1;
  h.inventory = h.inventory.filter((i) => i.rarity <= maxRarity);
  for (const pos of WEAR_SLOTS) {
    const worn = h.equipment[pos];
    if (worn && worn.rarity > maxRarity) delete h.equipment[pos];
  }
  // Already-worn gear is grandfathered: only equipItem checks new equipment levels. The pieces the
  // lock once took off are put back on (once) before the rest of the save is repaired.
  restorePreLockGear(h);
  // Enhancement is capped at +60 now: older saves that climbed past it are clamped down.
  for (const it of [...h.inventory, ...WEAR_SLOTS.map((p) => h.equipment[p])]) {
    if (it && it.enh > ENHANCE_MAX) it.enh = ENHANCE_MAX;
    // Cut gem sockets stay inside the forge's limit whatever a save claims.
    if (it && it.holes) it.holes = Math.max(0, Math.min(MAX_SOCKETS, Math.floor(it.holes)));
  }
  const legacy = h as unknown as { anc?: unknown; ancTower?: unknown; road?: unknown };
  delete legacy.anc;
  delete legacy.ancTower;
  // The Long Road is gone: its save cursor is dropped so the Campaign Gate is the only endless path.
  delete legacy.road;
  // Gems from older saves are remapped onto the eight chart families (see crafting.ts).
  migrateGems(h);
  // The plain grade-1 stone was removed: leftover stacks become Lv 2 stones (see enchant.ts).
  migrateEnchantStones(h);
  // Astrals are clamped onto the six-colour, ten-level ladder (see crafting.ts).
  normalizeAstrals(h);
  // Synthesis gear survives every save round-trip; unknown or un-forged pieces are dropped.
  normalizeSynth(h);
  // Every character has a farm: older saves get level 1, one tilled plot and no crops.
  normalizeFarm(h);
  // Every character has a Gold Mine: older saves start at level 1 with an empty cart.
  normalizeMine(h);
  // Mounts are hired for a week at a time, so a save from before the leases gets its clock now.
  const ownedMounts = [
    ...(h.mounts?.owned ?? []),
    ...(((h.srv as { mounts?: string[] } | undefined)?.mounts) ?? []),
  ];
  if (ownedMounts.length) {
    const until = { ...(h.mounts?.until ?? {}) };
    let started = false;
    for (const id of ownedMounts) {
      if (!until[id]) { until[id] = Date.now() + MOUNT_LIFETIME_MS; started = true; }
    }
    if (started) h.mounts = { ...(h.mounts ?? {}), until };
  }
  return h;
}

const MAGIC: Record<HeroClass, boolean> = { warrior: false, mage: true, archer: false };

/**
 * Every permanent training track is worth a hair more than its own card says: Guild Hall hero
 * training, Barracks drills, attribute drills and stat trainings, the Magic Tower's Astrals and
 * the Runes. One percent is far too little to distort a build and just enough that Battle Rating
 * always credits the work a hero has put into them.
 */
export const UPGRADE_BR_BOOST = 1.01;

/** The same bonuses, each value a percent larger (see UPGRADE_BR_BOOST). */
function boosted<T extends object>(fx: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fx)) out[k] = typeof v === "number" ? v * UPGRADE_BR_BOOST : v;
  return out as T;
}

function computeStats(
  h: Hero,
  opts: { gear: boolean; attrs: boolean; asc: boolean; talents?: boolean },
): Stats {
  const tf = opts.talents
    ? mergePassiveFx(h, talentFx(h))
    : { hpPct: 0, atkPct: 0, defPct: 0, crit: 0, dodge: 0, critDmg: 0, pen: 0, heal: 0, block: 0, acc: 0 };
  if (opts.talents) tf.hpPct += friendshipHealthPct(h);
  // Gems add the chart's flat stats; Astrals, drills and guild skills stay percentage based.
  const gm = opts.gear ? gemFx(h.equipment) : zeroGemFx();
  // Every track a hero trains by hand (Magic Tower Astrals, Barracks drills, Guild Hall hero
  // training, Runes) pays 1% more than its card, so the rating keeps up with the training.
  const xa = opts.talents ? boosted(astralFx(h)) : null;
  // Barracks drills are the hero's permanent training track beside the attribute points (see drills.ts).
  const dr = opts.talents ? boosted(drillFx(h)) : null;
  const gf2 = opts.talents ? boosted(relicFx(h)) : null;
  // Synthesis armour joins the same percentage pipeline as the other long-term tracks.
  const sy = opts.talents ? addFx(synthFx(h), awakeningFx(h)) : zeroFx();
  // Enlightenment and Soul infusions are the post-20 permanent tracks (see enlightenment.ts).
  const en = opts.talents ? enlightenmentFx(h) : zeroFx();
  const so = opts.talents ? soulFx(h) : zeroFx();
  // Renown upgrades are earned by winning fights and belong to the hero alone (see renown.ts).
  // Runes are carved with crystals and join Renown in the same percentage slot (see runes.ts).
  const rw = opts.talents ? addFx(renownFx(h), boosted(runeFx(h))) : zeroFx();
  // Potion elixirs are timed battle buffs and join the same pipeline (see potions.ts).
  const pb = opts.talents ? addFx(addFx(potionFx(h), feastFx(h)), guildBuffFx(h)) : zeroFx();
  // Equipped title buffs are permanent and join the same pipeline (see titles.ts).
  const tf2 = opts.talents ? titleFx(h) : zeroFx();
  // Individual stat trainings: permanent percentage bonuses from barracks training (see drills.ts).
  const st = opts.talents ? boosted(statTrainFx(h)) : zeroFx();
  const ex = (k: "matkPct" | "mdefPct" | "acc" | "block" | "mpen" | "heal") =>
    (k === "heal" || k === "block" || k === "acc" ? tf[k] : 0) +
    (xa?.[k] ?? 0) +
    (dr?.[k] ?? 0) +
    (gf2?.[k] ?? 0) +
    sy[k] +
    so[k] +
    en[k] +
    pb[k] +
    tf2[k] +
    st[k];
  const sf0 = opts.gear ? setFx(h.equipment) : { atkPct: 0, defPct: 0, hpPct: 0, crit: 0 };
  const af = opts.talents ? astralFx(h) : null;
  const sf = {
    atkPct:
      sf0.atkPct +
      (af?.atkPct ?? 0) +
      (dr?.atkPct ?? 0) +
      (gf2?.atkPct ?? 0) +
      sy.atkPct +
      en.atkPct +
      so.atkPct +
      rw.atkPct +
      pb.atkPct +
      tf2.atkPct +
      st.atkPct,
    defPct:
      sf0.defPct +
      (af?.defPct ?? 0) +
      (dr?.defPct ?? 0) +
      (gf2?.defPct ?? 0) +
      sy.defPct +
      en.defPct +
      so.defPct +
      rw.defPct +
      pb.defPct +
      tf2.defPct +
      st.defPct,
    hpPct:
      sf0.hpPct +
      (af?.hpPct ?? 0) +
      (dr?.hpPct ?? 0) +
      (gf2?.hpPct ?? 0) +
      sy.hpPct +
      en.hpPct +
      so.hpPct +
      rw.hpPct +
      pb.hpPct +
      tf2.hpPct +
      st.hpPct,
    crit:
      sf0.crit +
      (af?.crit ?? 0) +
      (dr?.crit ?? 0) +
      (gf2?.crit ?? 0) +
      sy.crit +
      en.crit +
      so.crit +
      rw.crit +
      pb.crit +
      tf2.crit +
      st.crit,
  };
  tf.dodge +=
    (af?.dodge ?? 0) +
    (dr?.dodge ?? 0) +
    (gf2?.dodge ?? 0) +
    sy.dodge +
    so.dodge +
    rw.dodge +
    pb.dodge +
    tf2.dodge +
    st.dodge;
  tf.critDmg +=
    (af?.critDmg ?? 0) +
    (gf2?.critDmg ?? 0) +
    sy.critDmg +
    rw.critDmg +
    pb.critDmg +
    tf2.critDmg +
    st.critDmg;
  tf.pen += sy.pen + so.pen + pb.pen + tf2.pen + st.pen;
  const pa = 1 + (tf.atkPct + sf.atkPct) / 100,
    ph = 1 + (tf.hpPct + sf.hpPct) / 100,
    pd = 1 + (tf.defPct + sf.defPct) / 100;
  const c = CLASSES[h.cls];
  const items = opts.gear ? (Object.values(h.equipment).filter(Boolean) as Item[]) : [];
  const g = items.reduce(
    (a, it) => {
      const s = itemStats(it);
      a.atk += s.atk;
      a.def += s.def;
      a.hp += s.hp;
      a.crit += s.crit;
      return a;
    },
    { atk: 0, def: 0, hp: 0, crit: 0 },
  );
  // Barracks attribute drills bank extra points of the four attributes (see drills.ts), a percent
  // more than the drill card says like every other trained track.
  const da = opts.talents ? boosted(drillAttrs(h)) : null;
  const at = opts.attrs
    ? {
        str: h.attrs.str + (da?.str ?? 0),
        int: h.attrs.int + (da?.int ?? 0),
        agi: h.attrs.agi + (da?.agi ?? 0),
        vit: h.attrs.vit + (da?.vit ?? 0),
      }
    : { str: 0, int: 0, agi: 0, vit: 0 };
  const p = opts.asc ? 1 + h.paragon * 0.02 : 1;
  const L = h.level;
  // Per level every stat keeps growing so the campaign never outruns the hero; Vitality is the
  // strongest health lever, and Strength adds a little health on the side.
  const hp = Math.round(ph * ((100 + L * 40 + at.vit * 22 + at.str * 4) * c.hp + g.hp) * p) + gm.hp;
  const patk =
    Math.round(
      pa *
        ((10 + L * 5 + at.str * 3 + at.agi * 1.5) * c.atk + (MAGIC[h.cls] ? g.atk * 0.3 : g.atk)) *
        p,
    ) + gm.patk;
  const matk =
    Math.round(
      (pa + ex("matkPct") / 100) *
        ((10 + L * 5 + at.int * 3.2) * c.atk + (MAGIC[h.cls] ? g.atk : g.atk * 0.3)) *
        p,
    ) + gm.matk;
  const pdef =
    Math.round(pd * ((5 + L * 2.5 + at.vit * 1.5 + at.str * 1) * c.def + g.def) * p) + gm.pdef;
  const mdef =
    Math.round(
      (pd + ex("mdefPct") / 100) *
        ((5 + L * 2.5 + at.vit * 1 + at.int * 1.5) * c.def + g.def * 0.8) *
        p,
    ) + gm.mdef;
  const crit = Math.min(
    60,
    +(5 + c.crit + at.agi * 0.2 + g.crit + tf.crit + sf.crit + gm.crit).toFixed(1),
  );
  const critDmg = Math.min(300, Math.round(150 + at.agi * 0.3 + at.str * 0.15 + tf.critDmg));
  const pen = Math.min(
    40,
    +(
      at.str * 0.08 +
      at.int * 0.08 +
      h.paragon * 0.1 +
      tf.pen +
      (MAGIC[h.cls] ? ex("mpen") : (af?.pen ?? 0) + (gf2?.pen ?? 0))
    ).toFixed(1),
  );
  const acc = Math.min(30, +(at.agi * 0.08 + L * 0.05 + ex("acc")).toFixed(1));
  const block = Math.min(25, +(ex("block") + gm.block).toFixed(1));
  const heal = Math.min(50, +(ex("heal") + gm.charisma).toFixed(1));
  const dodge = Math.min(30, +(c.dodge + at.agi * 0.06 + tf.dodge).toFixed(1));
  const atk = MAGIC[h.cls] ? matk : patk;
  const def = Math.round((pdef + mdef) / 2);
  const raw =
    atk * 2 +
    def * 1.5 +
    hp * 0.2 +
    crit * 10 +
    (critDmg - 150) * 4 +
    pen * 25 +
    acc * 15 +
    dodge * 15 +
    block * 15 +
    heal * 5;
  const power = battleRating(raw, L, h.paragon);
  return {
    hp,
    atk,
    def,
    crit,
    dodge,
    power,
    patk,
    matk,
    pdef,
    mdef,
    critDmg,
    pen,
    acc,
    block,
    heal,
  };
}

/**
 * Battle Rating is the hero's combat score (the same stats every upgrade feeds) amplified by a
 * level curve. That keeps the number climbing into the hundreds of thousands instead of stalling
 * around a hundred thousand at the cap, so every upgrade is worth a visible chunk of rating.
 * A level 140 hero sits near 550,000 (the 10% RATING_GAIN bump included), and Ascension keeps
 * pushing past it.
 */
export const RATING_CAP = 500_000;
export const ratingScale = (level: number, paragon = 0) => {
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return 1 + Math.pow(lv / MAX_LEVEL, 1.7) * 2.4 + Math.max(0, paragon) * 0.03;
};
/** Version 1.11: every source of Battle Rating is worth 10% more on the shared curve, so the
 *  whole score rises evenly instead of one track being singled out. */
export const RATING_GAIN = 1.1;

/** Apply the rating curve to a raw combat score. */
export const battleRating = (raw: number, level: number, paragon = 0) =>
  Math.round(raw * ratingScale(level, paragon) * RATING_GAIN);

/** A foe's Battle Rating on the same curve, so "Easy / Fair / Deadly" compares like with like. */
export const foeRating = (foe: Pick<Foe, "hp" | "atk" | "def" | "level">) =>
  battleRating(foe.atk * 2 + foe.def * 1.5 + foe.hp * 0.2, foe.level);

/** How many levels above a chosen stage the world may scale its foes. */
export const WORLD_DRIFT = 15;

/**
 * Enemies level up with the hero: a hero far above a stage meets tougher versions of that stage's
 * foes, up to WORLD_DRIFT levels higher. A level-100 hero returning to stage 1 fights level-16
 * Goblins instead of a tutorial, while the next stage they have not cleared still waits at its
 * own level, so progress is never walled by over-levelling.
 */
export function scaledFoe<T extends Foe>(foe: T, heroLevel: number): T {
  const lv = Math.max(1, Math.floor(heroLevel));
  if (lv <= foe.level) return foe;
  const target = Math.min(lv, foe.level + WORLD_DRIFT);
  const mult = Math.pow(1.025, target - foe.level);
  return {
    ...foe,
    level: target,
    hp: Math.round(foe.hp * mult),
    atk: Math.round(foe.atk * mult),
    def: Math.round(foe.def * Math.sqrt(mult)),
    boss: foe.boss,
  };
}

export function heroStats(h: Hero): Stats {
  return computeStats(h, { gear: true, attrs: true, asc: true, talents: true });
}

/** Battle Rating broken down by real sources (each = marginal gain when added). */
export function powerBreakdown(h: Hero): PowerSource[] {
  const base = computeStats(h, { gear: false, attrs: false, asc: false }).power;
  const withAttrs = computeStats(h, { gear: false, attrs: true, asc: false }).power;
  const withGear = computeStats(h, { gear: true, attrs: true, asc: false }).power;
  const withAsc = computeStats(h, { gear: true, attrs: true, asc: true }).power;
  const total = heroStats(h).power;
  return [
    { label: `Level ${h.level} & class`, power: base },
    { label: "Attributes", power: withAttrs - base },
    { label: "Equipment", power: withGear - withAttrs },
    { label: `Ascension ${h.paragon}`, power: withAsc - withGear },
    { label: "Skills, drills, Astrals, Synthesis, Enlightenment & Renown", power: total - withAsc },
  ];
}
export const powerOf = (s: { hp: number; atk: number; def: number; crit: number }) =>
  Math.round(s.atk * 2 + s.def * 1.5 + s.hp * 0.2 + s.crit * 10);

export function attrCost(points: number) {
  return Math.round(10 * Math.pow(1.09, points));
}

// ---------- Enemies ----------
export const ENEMIES = locAll(
  {
    goblin: { name: "Goblin Brute", img: goblinImg },
    skeleton: { name: "Bone Reaver", img: skeletonImg },
    demon: { name: "Crimson Fiend", img: demonImg },
    dragon: { name: "Blood-Moon Wyrm", img: dragonImg },
  },
  ["name"] as const,
);
export type EnemyType = keyof typeof ENEMIES;

export interface Foe {
  name: string;
  img: string;
  hp: number;
  atk: number;
  def: number;
  crit: number;
  dodge: number;
  level: number;
  boss?: boolean;
  flip?: boolean;
}

const ZONES: EnemyType[] = ["goblin", "skeleton", "demon"];
const ZONE_NAMES = ["Goblin Warrens", "Bone Crypts", "Fiend Rift"];

export function zoneOf(stage: number) {
  const z = Math.floor((stage - 1) / 10) % 3;
  return { type: ZONES[z], name: ZONE_NAMES[z], cycle: Math.floor((stage - 1) / 30) + 1 };
}

/** Past the campaign the Road and Conquest keep stretching with a gentle rift bonus. */
export const RIFT_STAGE = 50;
/** The campaign's rift step: +2% health and damage per stage past RIFT_STAGE. */
export const RIFT_RATE = 0.02;
export const riftFactor = (stage: number, step = RIFT_RATE) =>
  1 + Math.max(0, stage - RIFT_STAGE) * step;

/**
 * A gate's own late-game curve: how hard health and damage compound past HARD_STAGE and
 * RIFT_STAGE. Left out, a foe follows the campaign's own wall (see LATE_GAME_TOUGHNESS); the
 * Conquest Gate passes its own gentler curve, because that gate is meant to be climbed forever.
 */
export interface LateCurve {
  /** Health/damage compounding per stage past HARD_STAGE. */
  toughness: number;
  /** Health/damage compounding per stage past RIFT_STAGE. */
  rift: number;
}

/** A boss's own attack bonus over a normal foe of its stage. Bosses already bring +80% health,
 *  an extra add, extra crit and the telegraphed Cataclysm on top, so their ordinary swing stays
 *  close to a normal foe's — stacking another quarter of raw attack made them hit far too hard. */
export const BOSS_ATK_BONUS = 0.05;

/**
 * Enemy stats follow the hero's own growth instead of an exponential wall: health and damage
 * climb with the stage at a steady pace, so a hero whose gear keeps up clears the campaign
 * comfortably while bosses stay meaningfully harder.
 */
export function stageFoe(
  stage: number,
  mult = 1,
  type?: EnemyType,
  name?: string,
  late?: LateCurve,
): Foe {
  const boss = stage % 10 === 0;
  const t: EnemyType = type ?? (boss ? "dragon" : zoneOf(stage).type);
  const rift = riftFactor(stage, late?.rift);
  const b = boss ? 1 : 0;
  const toughRaw = foeToughness(stage, late?.toughness);
  const tough = boss ? 1 + (toughRaw - 1) * 0.4 : toughRaw;
  // The first levels are deliberately gentle (see earlyEase); from stage 18 this is exactly 1.
  const ease = earlyEase(stage);
  return {
    name: name ?? (boss ? `${ENEMIES.dragon.name}` : ENEMIES[t].name),
    img: ENEMIES[t].img,
    level: stage,
    boss,
    hp: Math.round((150 + stage * 150) * (1 + b * 0.8) * mult * rift * tough * ease),
    atk: Math.round(
      (12 + stage * 8 + stage * stage * 0.2) * (1 + b * BOSS_ATK_BONUS) * mult * rift * tough * ease,
    ),
    def: Math.round((5 + stage * 1.4) * mult * Math.sqrt(rift)),
    crit: Math.min(40, 5 + stage * 0.15),
    dodge: Math.min(20, 2 + stage * 0.05),
  };
}

/** Extra compounding health/damage every stage past HARD_STAGE. */
export const LATE_GAME_TOUGHNESS = 1.015;
/** Monsters get tougher as you progress: +0.6% health/damage per stage after stage 5 (bosses get 40% of that, they already spike).
 *  From stage 31 the curve steepens hard: +1.5% compounding each stage (~+2.1× by stage 80 and
 *  ~+5.1× by stage 140), so the late campaign is a real wall the hero answers with levels,
 *  enhancements, gems and talents rather than free progression.
 *  `late` lets a gate bring its own wall instead (see LateCurve); the Conquest Gate does. */
export function foeToughness(stage: number, late = LATE_GAME_TOUGHNESS) {
  const steady = 1 + Math.max(0, stage - 5) * 0.006;
  return steady * Math.pow(late, Math.max(0, stage - HARD_STAGE));
}

/** The opening levels are the tutorial: until this level foes are softer so a new hero keeps moving. */
export const EARLY_GAME_LEVEL = 17;
/** Health/damage multiplier for a stage's foes: 72% at stage 1 climbing to a full 100% from stage 18. */
export function earlyEase(stage: number) {
  const climbed = Math.min(1, Math.max(0, (stage - 1) / EARLY_GAME_LEVEL));
  return 0.72 + 0.28 * climbed;
}

/** The stage table: gold rises with the stage, and its XP is the level's fight pay (xpPerFight).
 *  Rewards taper hard after the mid-game so the XP curve outpaces them.
 *  Gold is deliberately scarce: a stage pays a few hundred coins, while one enhancement or barracks
 *  level costs many fights, so coin keeps its value from the first hour to the endgame. */
export function stageRewards(stage: number, mult = 1) {
  const late = Math.pow(1.012, Math.max(0, stage - HARD_STAGE));
  // After stage 30 rewards grow more slowly than the XP curve, so each level takes many sessions.
  const grindTaper = Math.pow(0.992, Math.max(0, stage - HARD_STAGE));
  return {
    xp: Math.round(22 * Math.pow(stage, 1.5) * late * grindTaper * mult),
    gold: goldGain(Math.round((6 + 1.5 * Math.pow(stage, 1.55)) * late * mult), stage),
  };
}

/** A campaign stage pays in full the first time it is cleared; replays pay a fraction. */
export const CAMPAIGN_REPLAY_XP = 0.25;
export const CAMPAIGN_REPLAY_GOLD = 0.5;

/** Campaign gold pays this share of the stage table: a flat 40% cut to every campaign payout
 *  (first clears, replays and campaign blitzes), so coin stays the scarce resource it is elsewhere. */
export const CAMPAIGN_GOLD_RATE = 0.6;

/**
 * What one campaign fight pays. XP follows the hero's LEVEL, never the stage number: a fight is
 * worth exactly what the level bill is priced in (see xpToNext), so the HUD's "N fights to level"
 * is the true count even when the frontier stage has run far ahead of the hero. Gold still rises
 * with the stage, so pushing deeper keeps paying.
 * `frontier` is the hero's next stage (`hero.stage`): fighting it is a first clear and pays in
 * full, while any stage already behind it is a replay and pays 25% XP and 50% gold, so a hero
 * cannot level up by farming the same cleared stage (or a blitz) forever.
 */
export function campaignFightRewards(level: number, stage: number, frontier: number) {
  const rw = stageRewards(stage);
  const gold = Math.round(rw.gold * CAMPAIGN_GOLD_RATE);
  const replay = stage < Math.max(1, Math.floor(frontier || 1));
  const xp = xpPerFight(level);
  return replay
    ? { xp: Math.round(xp * CAMPAIGN_REPLAY_XP), gold: Math.round(gold * CAMPAIGN_REPLAY_GOLD), replay }
    : { xp, gold, replay };
}

// ---------- Skills ----------
export interface Skill {
  id: string;
  name: string;
  mult: number;
  hits?: number;
  cd: number;
  heal?: number;
  stun?: boolean;
  teamHeal?: number;
  crit?: boolean;
  icon: string;
}
export const SKILLS: Record<HeroClass, Skill[]> = locAll(
  {
    warrior: [
      { id: "strike", name: "Strike", mult: 1, cd: 0, icon: "sword" },
      { id: "cleave", name: "Cleave", mult: 1.9, cd: 3, icon: "axe" },
      { id: "rage", name: "Bloodrage", mult: 2.8, cd: 5, heal: 0.15, icon: "flame" },
    ],
    mage: [
      { id: "bolt", name: "Arcane Bolt", mult: 1, cd: 0, icon: "sparkles" },
      { id: "nova", name: "Frost Nova", mult: 1.5, cd: 4, stun: true, icon: "snowflake" },
      { id: "meteor", name: "Meteor", mult: 3.3, cd: 5, icon: "flame" },
    ],
    archer: [
      { id: "shot", name: "Shot", mult: 1, cd: 0, icon: "target" },
      { id: "volley", name: "Volley", mult: 0.75, hits: 3, cd: 3, icon: "wind" },
      { id: "snipe", name: "Death Snipe", mult: 2.6, cd: 5, crit: true, icon: "crosshair" },
    ],
  },
  ["name"],
);

/** Battle abilities for a hero, including skill-tree upgrades. */
export const heroSkills = (h: Hero): Skill[] => talentSkills(SKILLS[h.cls], h);

/** Armor can never reduce a hit below this share of its raw damage, so stacked defense stays
 *  useful without ever making a fight unloseable (or an enemy unkillable). */
export const MITIGATION_FLOOR = 0.3;

export function calcDamage(
  atk: number,
  def: number,
  mult: number,
  critChance: number,
  dodge: number,
  forceCrit = false,
  critDmg = 200,
  pen = 0,
  acc = 0,
) {
  if (!forceCrit && Math.random() * 100 < Math.max(0, dodge - acc))
    return { dmg: 0, crit: false, miss: true };
  const crit = forceCrit || Math.random() * 100 < critChance;
  const raw = atk * mult * (0.9 + Math.random() * 0.2) * (crit ? critDmg / 100 : 1);
  const effDef = def * (1 - Math.min(40, pen) / 100);
  const dmg = Math.max(1, Math.round(raw * Math.max(MITIGATION_FLOOR, 100 / (100 + effDef * 0.9))));
  return { dmg, crit, miss: false };
}

export const BUILDINGS = [
  {
    id: "hall",
    name: "Throne Hall",
    x: 29,
    y: 24,
    r: 7,
    desc: "Skill tree, stats & progression",
    soon: false,
  },
  {
    id: "armory",
    name: "Armory",
    x: 41,
    y: 22,
    r: 4.5,
    desc: "Inventory & equipment",
    soon: false,
  },
  { id: "temple", name: "Barracks", x: 58, y: 57, r: 4.5, desc: "Attribute training", soon: false },
  {
    id: "forge",
    name: "Blacksmith",
    x: 63.5,
    y: 44,
    r: 4.5,
    desc: "Enhance & salvage gear",
    soon: false,
  },
  {
    id: "portal",
    name: "War Gates",
    x: 72,
    y: 54,
    r: 5.5,
    desc: "Campaign, Dungeon & Conquest gates",
    soon: false,
  },
  // The Farm lives on the big red-leafed tree on the far-right outcrop beyond the walls — its
  // canopy is painted into the castle art near 87-93% / 27-37%, so this hotspot makes that tree
  // the Farm's door. It sits clear of every other building so each tap opens its own screen.
  {
    id: "farm",
    name: "Farm",
    x: 90,
    y: 32.5,
    r: 4.8,
    desc: "Seeds, crops & the Bloodoak",
    soon: false,
  },
  {
    id: "spire",
    name: "Conquest Gate",
    x: 17,
    y: 46,
    r: 5,
    desc: "Endless Conquest · Lv 10+",
    soon: false,
    // Reached through the War Gates, which hold all three gates in one building.
    shortcut: true,
  },
  { id: "arena", name: "Arena", x: 50, y: 31, r: 6.5, desc: "Fight real players", soon: false },
  {
    id: "market",
    name: "Auction House",
    x: 44,
    y: 82,
    r: 5,
    desc: "Catalogue, shop & player auctions",
    soon: false,
  },
  {
    id: "dungeon",
    name: "Dungeon Gate",
    x: 24,
    y: 80,
    r: 4,
    desc: "Boss challenges & elites · Lv 20+",
    soon: false,
    shortcut: true,
  },
  {
    id: "tower",
    name: "Magic Tower",
    x: 66,
    y: 74,
    r: 4,
    desc: "Astral vault · infinite upgrades",
    soon: false,
  },
  {
    id: "gems",
    name: "Gem Workshop",
    x: 54.5,
    y: 71,
    r: 4,
    desc: "Cut, socket & fuse gems",
    soon: false,
  },
  { id: "guild", name: "Guild Hall", x: 35, y: 55, r: 4, desc: "Guilds & guild chat", soon: false },
  // The Gold Mine is the building immediately left of the Guild Hall: the castle's offline earner.
  {
    id: "mine",
    name: "Gold Mine",
    x: 27,
    y: 68,
    r: 4,
    desc: "Offline gold · collect anytime",
    soon: false,
  },
  {
    id: "friends",
    name: "Friends",
    x: 0,
    y: 0,
    r: 0,
    desc: "Friends & messages",
    soon: false,
    shortcut: true,
  },
  {
    id: "daily",
    name: "Daily Rewards",
    x: 46,
    y: 66,
    r: 3.5,
    desc: "Login rewards & activities",
    soon: false,
    shortcut: true,
  },
  {
    id: "awakening",
    name: "Awakening",
    x: 19,
    y: 37,
    r: 4.5,
    desc: "Lv 90+ · stages, lattice, aspects & sigils",
    soon: false,
  },
  {
    id: "worldmap",
    name: "World Tree",
    x: 50,
    y: 49,
    r: 4.5,
    desc: "Explore the world map · raids & bosses",
    soon: false,
  },
] as const;
/** Buildings physically placed in the castle (shortcut-only screens excluded). */
export const CASTLE_BUILDINGS = BUILDINGS.filter((b) => !("shortcut" in b && b.shortcut));
export type BuildingId = (typeof BUILDINGS)[number]["id"];
