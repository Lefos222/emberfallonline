import { describe, expect, it } from "vitest";
import { newHero } from "@/game/data";
import { grant } from "@/game/logic";
import {
  WEEKEND_BONUS,
  greekWeekday,
  isWeekendBoon,
  weekendBoonMultiplier,
  weekendBoonWindow,
} from "@/game/weekend-event";

/** December 2026 is on Greek winter time (UTC+2), so Greek midnight is 22:00 UTC the day before. */
const SATURDAY = Date.UTC(2026, 11, 5, 12); // Saturday 14:00 Greek
const SUNDAY = Date.UTC(2026, 11, 6, 12); // Sunday 14:00 Greek
const TUESDAY = Date.UTC(2026, 11, 8, 12); // Tuesday 14:00 Greek

describe("the Weekend Boon", () => {
  it("runs on the Greek Saturday and Sunday only", () => {
    expect(greekWeekday(SATURDAY)).toBe(6);
    expect(greekWeekday(SUNDAY)).toBe(0);
    expect(isWeekendBoon(SATURDAY)).toBe(true);
    expect(isWeekendBoon(SUNDAY)).toBe(true);
    expect(isWeekendBoon(TUESDAY)).toBe(false);
    expect(weekendBoonMultiplier(SATURDAY)).toBeCloseTo(1 + WEEKEND_BONUS);
    expect(weekendBoonMultiplier(TUESDAY)).toBe(1);
  });

  it("opens at Greek midnight on Saturday and closes at Greek midnight on Monday", () => {
    const live = weekendBoonWindow(SATURDAY);
    expect(live.live).toBe(true);
    expect(live.startsAt).toBe(Date.UTC(2026, 11, 4, 22)); // Saturday 00:00 Greek
    expect(live.endsAt).toBe(Date.UTC(2026, 11, 6, 22)); // Monday 00:00 Greek
    expect(weekendBoonWindow(SUNDAY)).toEqual(live);
  });

  it("counts down to the next weekend on a weekday", () => {
    const next = weekendBoonWindow(TUESDAY);
    expect(next.live).toBe(false);
    expect(next.startsAt).toBe(Date.UTC(2026, 11, 11, 22)); // Saturday 12 December, 00:00 Greek
    expect(next.endsAt).toBe(Date.UTC(2026, 11, 13, 22)); // Monday 14 December, 00:00 Greek
  });

  it("pays 15% more XP and gold through the one payout path", () => {
    const hero = newHero("Weekender", "warrior");
    hero.gold = 0;
    hero.xp = 0;
    grant(hero, 100, 1000, SATURDAY);
    expect(hero.xp).toBe(115);
    expect(hero.gold).toBe(1150);
  });

  it("leaves an ordinary weekday payout untouched", () => {
    const hero = newHero("Weekday", "warrior");
    hero.gold = 0;
    hero.xp = 0;
    grant(hero, 100, 1000, TUESDAY);
    expect(hero.xp).toBe(100);
    expect(hero.gold).toBe(1000);
  });
});
