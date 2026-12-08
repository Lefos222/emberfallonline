import { itemName , t} from "./i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Bell, BellOff, Calendar } from "lucide-react";
import { X } from "./PaintedIcons";
import { Button } from "@/components/ui/button";
import { Panel, fmt } from "./ui";
import { stageRewards, type Hero, type Item } from "./data";
import type { StartBattle } from "./panels";
import { update, getState } from "./store";
import { vipLevelOf } from "./vip-perks";
import { scrollXp } from "./scrolls";
import { addGem, addMats } from "./crafting";
import { addChests } from "./chests";
import { confirmEventEntry } from "./events.functions";
import { eventEncounter } from "./event-encounters";
import { recordRosterEncounter } from "./bestiary";
import { Sprite } from "./Sprite";
import {
  countdown,
  occurrenceKey,
  reminderDue,
  REMIND_LEAD_MS,
  statusOf,
  timeIn,
  EVENT_BOSS_KILLS_REQUIRED,
  eventBonusLines,
  eventStage,
  GAME_TZ,
  TZ_CHOICES,
  WORLD_EVENTS,
  zoneLabel,
  type WorldEvent,
} from "./events";
import { countEventBossKill, eventBossKills, isBossEvent } from "./event-rewards";
import { WeekendBoonCard } from "./WeekendBoon";

const STORE_KEY = "ef-event-reminders";

export function EventCalendar({
  h,
  onClose,
  start,
}: {
  h: Hero;
  onClose: () => void;
  start: StartBattle;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [tz, setTz] = useState(GAME_TZ);
  const [remind, setRemind] = useState<Record<string, boolean>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const fired = useRef<Set<string>>(new Set());
  const confirmEntry = useServerFn(confirmEventEntry);
  const entering = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Restore saved reminders once the client exists (SSR has no localStorage).
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORE_KEY);
      if (raw) setRemind(JSON.parse(raw) as Record<string, boolean>);
    } catch {
      /* first visit */
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(remind));
    } catch {
      /* storage disabled */
    }
  }, [remind]);

  // Fire each reminder once per occurrence: in-game banner plus a system notification when allowed.
  useEffect(() => {
    for (const ev of WORLD_EVENTS) {
      if (!remind[ev.id] || !reminderDue(now, ev)) continue;
      const s = statusOf(now, ev);
      if (s.state !== "upcoming") continue;
      const key = `${ev.id}:notify:${s.startsAt}`;
      if (fired.current.has(key)) continue;
      fired.current.add(key);
      setBanner(`${ev.name} opens in ${countdown(statusOf(now, ev).msLeft)}`);
      try {
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("Ember Fall", {
            body: `${ev.name} opens in ${countdown(statusOf(now, ev).msLeft)}`,
          });
        }
      } catch {
        /* notifications unavailable */
      }
    }
  }, [now, remind]);

  const rows = useMemo(() => WORLD_EVENTS.map((ev) => ({ ev, s: statusOf(now, ev) })), [now]);
  const vipLevel = vipLevelOf(h);

  const toggle = (ev: WorldEvent) => {
    const on = !remind[ev.id];
    setRemind((r) => ({ ...r, [ev.id]: on }));
    if (on) {
      try {
        if (typeof Notification !== "undefined" && Notification.permission === "default")
          void Notification.requestPermission();
      } catch {
        /* notifications unavailable */
      }
    }
  };

  const join = async (ev: WorldEvent) => {
    if (entering.current) return;
    entering.current = true;
    setBusy(true);
    setError("");
    try {
      const { foe } = await confirmEntry({
        data: { eventId: ev.id, heroLevel: h.level, heroId: getState().heroId ?? undefined },
      });
      const rw = stageRewards(eventStage(ev, h.level), ev.bonus.mult);
      start({
        title: `${ev.name} · Live Event`,
        right: foe,
        onResult: async (won, xpMultiplier = 1) => {
          const { grant, rollLoot, addLoot } = await import("./logic");
          const lines: string[] = [];
          let loot: Item | null = null;
          update((hh) => {
            if (!won) {
              lines.push("The event is still open — return before the countdown ends.");
              return;
            }
            // Gated events pay out every third win, so one invasion cannot hand out the whole reward.
            if (isBossEvent(ev)) {
              const { kills, rewarded } = countEventBossKill(hh, ev.id);
              if (!rewarded) {
                lines.push(`Event progress ${kills}/${EVENT_BOSS_KILLS_REQUIRED}`);
                lines.push(`The full purse is paid on the ${EVENT_BOSS_KILLS_REQUIRED}rd win.`);
                return;
              }
              lines.push(`Full purse earned after ${EVENT_BOSS_KILLS_REQUIRED} wins`);
            }
            const xp = scrollXp(rw.xp, xpMultiplier);
            const { levels } = grant(hh, xp, rw.gold);
            loot = rollLoot(
              hh,
              ev.stage,
              1,
              ev.kind === "bloodmoon" ? 2 : ev.kind === "siege" ? 1 : 0,
            );
            recordRosterEncounter(hh, foe.rosterId, true);
            if (loot) addLoot(hh, loot);
            if (ev.bonus.mats) addMats(hh, ev.bonus.mats);
            if (ev.bonus.gem) addGem(hh, ev.bonus.gem.type, ev.bonus.gem.tier);
            if (ev.bonus.chest) addChests(hh, "gold");
            lines.push(`+${fmt(rw.gold)} gold`, `+${fmt(xp)} XP`, ...eventBonusLines(ev));
            if (loot) lines.push(`Loot: ${itemName((loot as Item).name)}`);
            if (levels > 0) lines.push(`Level up! Now level ${hh.level}`);
          });
          return { lines, loot };
        },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not confirm event opening.");
    } finally {
      entering.current = false;
      setBusy(false);
    }
  };

  return (
    <Panel
      title={t("World Event Calendar")}
      subtitle={t("Windows that open on the world clock")}
      art="calendar"
      onClose={onClose}
      wide
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
           {t("Ember Fall runs on Greek time — every window opens on the same Greek hour for every player, no matter what your own device clock says. Times below are shown in")}{" "}
          <span className="font-semibold text-foreground">
            {tz === "local" ? zoneLabel(now) : tz === GAME_TZ ? t("Greek time") : tz}
          </span>
          .
        </p>
        <label className="flex items-center gap-2 text-sm">
           {t("Show times in")} <select
            className="rounded border border-border bg-background p-2"
            value={tz}
            onChange={(e) => setTz(e.target.value)}
            aria-label={t("Time zone")}
          >
            {TZ_CHOICES.map((z) => (
              <option key={z} value={z}>
                {z === "local" ? t("My zone") : z === GAME_TZ ? t("Greek time (server)") : z}
              </option>
            ))}
          </select>
        </label>
      </div>

      {banner && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-3 rounded border border-[var(--xp)] bg-[var(--xp)]/10 p-3"
        >
          <span className="text-sm font-semibold">{banner}</span>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("Dismiss reminder")}
            onClick={() => setBanner(null)}
          >
            <X />
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-4 text-sm text-hp">
          {error}
        </p>
      )}

      <div className="grid gap-3">
        <WeekendBoonCard now={now} tz={tz} />
        {rows.map(({ ev, s }) => {
          const at = s.state === "live" ? s.endsAt : s.startsAt;
          const encounter = eventEncounter(
            ev,
            s.state === "live" ? s.startedAt : s.startsAt,
            h.level,
          );
          const bossKills = eventBossKills(h, ev.id);
          return (
            <article
              key={ev.id}
              className="rounded border bg-background/60 p-4"
              style={{ borderColor: s.state === "live" ? "var(--xp)" : "var(--border)" }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="mb-2 flex items-center gap-3">
                    <Sprite rect={encounter.sprite} className="h-20 w-20 shrink-0" />
                    <div>
                      <p className="font-display text-gold">{encounter.name}</p>
                      <p className="text-xs text-muted-foreground">
                         {t("Level")} {encounter.level} · {fmt(encounter.hp)}  {t("HP")} </p>
                    </div>
                  </div>
                  <h3 className="font-display text-lg font-bold">
                    {ev.name}
                    <span className="ml-2 rounded bg-muted px-2 py-0.5 text-xs uppercase tracking-wide text-muted-foreground">
                      {ev.kind}
                    </span>
                    {ev.vipOnly && (
                      <span className="ml-2 rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gold">
                         {t("VIP only")} </span>
                    )}
                  </h3>
                  <p className="text-sm text-muted-foreground">{ev.blurb}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{t("Reward:")} {ev.reward}</p>
                  {ev.vipOnly && vipLevel < 1 && (
                    <p className="mt-1 text-xs font-semibold text-gold">
                       {t("VIP members only — one-month memberships are in the Premium Shop.")} </p>
                  )}
                  {isBossEvent(ev) && (
                    <div className="mt-2 max-w-xs">
                      <p className="text-xs font-semibold text-gold">
                         {t("Event progress")} {bossKills}/{EVENT_BOSS_KILLS_REQUIRED}  {t("— the full purse is paid on the")} {EVENT_BOSS_KILLS_REQUIRED}{t("rd win")} </p>
                      <progress
                        className="mt-1 h-2 w-full accent-primary"
                        max={EVENT_BOSS_KILLS_REQUIRED}
                        value={bossKills}
                        aria-label={`Boss participations ${bossKills} of ${EVENT_BOSS_KILLS_REQUIRED}`}
                      />
                    </div>
                  )}
                </div>
                <div className="text-right">
                  <p
                    className="font-display text-2xl font-bold tabular-nums"
                    style={{ color: s.state === "live" ? "var(--xp)" : undefined }}
                    aria-label={`${ev.name} ${s.state === "live" ? "ends in" : "opens in"} ${countdown(s.msLeft)}`}
                  >
                    {countdown(s.msLeft)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {s.state === "live" ? t("live now · ends") : t("opens")} {timeIn(at, tz)}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant={s.state === "live" ? "default" : "outline"}
                  disabled={s.state !== "live" || busy || (ev.vipOnly === true && vipLevel < 1)}
                  onClick={() => void join(ev)}
                >
                  {busy
                    ? t("Confirming…")
                    : ev.vipOnly && vipLevel < 1
                      ? t("VIP members only")
                      : s.state === "live"
                        ? t("Join event")
                        : t("Opens later")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-pressed={!!remind[ev.id]}
                  onClick={() => toggle(ev)}
                >
                  {remind[ev.id] ? <Bell /> : <BellOff />}
                  {remind[ev.id] ? t("Reminder on") : t("Remind me")}
                </Button>
                <span className="ml-auto text-xs text-muted-foreground">
                  <Calendar />  {t("repeats every")}{" "}
                  {ev.everyMs >= 24 * 3_600_000
                    ? `${Math.round(ev.everyMs / (24 * 3_600_000))} days`
                    : `${Math.round(ev.everyMs / 3_600_000)} hours`}
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </Panel>
  );
}
