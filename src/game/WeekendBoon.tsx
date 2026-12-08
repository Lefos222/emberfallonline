import { useT } from "./i18n";
import { countdown, timeIn } from "./events";
import { WEEKEND_BLURB, WEEKEND_NAME, WEEKEND_REWARD, weekendBoonWindow } from "./weekend-event";

/** The weekend's own event card: every Saturday and Sunday pays 15% more XP and gold. */
export function WeekendBoonCard({ now, tz }: { now: number; tz?: string }) {
  const t = useT();
  const w = weekendBoonWindow(now);
  const at = w.live ? w.endsAt : w.startsAt;
  return (
    <article
      className="rounded border bg-background/60 p-4"
      style={{ borderColor: w.live ? "var(--xp)" : "var(--border)" }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold">
            {t(WEEKEND_NAME)}
            <span className="ml-2 rounded bg-muted px-2 py-0.5 text-xs uppercase tracking-wide text-muted-foreground">
              {t("Weekend event")}
            </span>
          </h3>
          <p className="text-sm text-muted-foreground">{t(WEEKEND_BLURB)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("Reward:")} {t(WEEKEND_REWARD)}
          </p>
        </div>
        <div className="text-right">
          <p
            className="font-display text-2xl font-bold tabular-nums"
            style={{ color: w.live ? "var(--xp)" : undefined }}
            aria-label={`${t(WEEKEND_NAME)} ${w.live ? t("live now · ends") : t("opens")} ${countdown(w.live ? w.endsAt - now : w.startsAt - now)}`}
          >
            {countdown(w.live ? w.endsAt - now : w.startsAt - now)}
          </p>
          <p className="text-xs text-muted-foreground">
            {w.live ? t("live now · ends") : t("opens")} {timeIn(at, tz)}
          </p>
        </div>
      </div>
    </article>
  );
}
