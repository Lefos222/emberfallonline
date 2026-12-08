import { D, greekDayStart, greekOffsetMs } from "./events";

/**
 * The Weekend Boon: every Saturday and Sunday on the game's Greek clock, every payout that goes
 * through `grant()` (battles, blitzes, quests, world events, activities and the daily boards) pays
 * 15% more XP and gold. Like every other world event the window follows the Greek clock, so every
 * player shares one weekend no matter what their own device clock says.
 */
export const WEEKEND_BONUS = 0.15;
export const WEEKEND_NAME = "Weekend Boon";
export const WEEKEND_BLURB =
  "The realm keeps the weekend: every fight, blitz, quest and world event pays 15% more XP and gold.";
export const WEEKEND_REWARD = "1.15× XP and gold on fight, quest and event payouts";

/** Greek day of the week at an instant (0 = Sunday … 6 = Saturday). */
export function greekWeekday(ts: number): number {
  return new Date(ts + greekOffsetMs(ts)).getUTCDay();
}

/** True while the weekend boon runs. */
export function isWeekendBoon(now = Date.now()): boolean {
  const day = greekWeekday(now);
  return day === 0 || day === 6;
}

/** 1.15 while the boon runs, 1 otherwise — the multiplier `grant()` applies to XP and gold. */
export function weekendBoonMultiplier(now = Date.now()): number {
  return isWeekendBoon(now) ? 1 + WEEKEND_BONUS : 1;
}

export interface WeekendWindow {
  live: boolean;
  startsAt: number;
  endsAt: number;
}

/** The Monday midnight that closes a weekend opened on `saturday` (walked, so summer time cannot skew it). */
function closesAt(saturday: number): number {
  let at = greekDayStart(saturday + D);
  for (let i = 0; i < 3 && greekWeekday(at) !== 1; i += 1) at = greekDayStart(at + D);
  return at;
}

/** Saturday 00:00 → Monday 00:00 Greek: the running window, or the next one to open. */
export function weekendBoonWindow(now = Date.now()): WeekendWindow {
  const day = greekWeekday(now);
  if (day === 6 || day === 0) {
    const startsAt = day === 6 ? greekDayStart(now) : greekDayStart(now - D);
    return { live: true, startsAt, endsAt: closesAt(startsAt) };
  }
  let startsAt = greekDayStart(now + D);
  for (let i = 0; i < 7 && greekWeekday(startsAt) !== 6; i += 1)
    startsAt = greekDayStart(startsAt + D);
  return { live: false, startsAt, endsAt: closesAt(startsAt) };
}
