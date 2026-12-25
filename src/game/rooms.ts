import altar from "@/assets/identity/room-altar.webp";
import arena from "@/assets/identity/room-arena.webp";
import armory from "@/assets/identity/room-armory.webp";
import auction from "@/assets/identity/room-auction.webp";
import barracks from "@/assets/identity/room-barracks.webp";
import courier from "@/assets/identity/room-courier.webp";
import forge from "@/assets/identity/room-forge.webp";
import gates from "@/assets/identity/room-gates.webp";
import gems from "@/assets/identity/room-gems.webp";
import guild from "@/assets/identity/room-guild.webp";
import library from "@/assets/identity/room-library.webp";
import mine from "@/assets/identity/room-mine.webp";
import stables from "@/assets/identity/room-stables.webp";
import tavern from "@/assets/identity/room-tavern.webp";
import throne from "@/assets/identity/room-throne.webp";
import tower from "@/assets/identity/room-tower.webp";

/**
 * The painted room behind each window's title. One painting per place in the castle, shared by
 * every window that belongs to that place, so a window always shows where the hero is standing.
 */
export const ROOMS = {
  altar, arena, armory, auction, barracks, courier, forge, gates, gems, guild, library, mine, stables, tavern, throne, tower,
} as const;

export type RoomName = keyof typeof ROOMS;
