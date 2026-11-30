"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useChallenge } from "../app-shell";
import { useChallenges } from "@/lib/data";
import { dateForDayNumber } from "@/lib/dates";
import { lastDate } from "@/lib/stats";
import { trophyCase, type TrophyCase } from "@/lib/badges";
import { CATEGORIES, type Challenge } from "@/lib/types";
import { Bar, cx, ErrorState, LoadingScreen, ProgressRing } from "../ui";
import { CATEGORY_META } from "../day/category-card";
import { DayTile, Legend, PageHeader, shortDate, Stat, useSeason } from "./shared";

export function SeasonView() {
  const active = useChallenge();
  const all = useChallenges();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const list = all.data ?? [active];
  const picked = list.find((c) => c.id === params.get("c")) ?? active;

  return (
    <div className="flex flex-col gap-4">
      {list.length > 1 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pt-4 [scrollbar-width:none]" role="tablist" aria-label="Seasons">
          {list.map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={c.id === picked.id}
              onClick={() => router.replace(c.id === active.id ? path : `${path}?c=${c.id}`, { scroll: false })}
              className={cx(
                "shrink-0 rounded-full px-4 py-2 text-sm font-medium",
                c.id === picked.id ? "bg-gold text-on-gold" : "bg-surface-2 text-muted",
              )}
            >
              {c.name} · {c.status === "active" ? "now" : shortDate(c.start_date)}
            </button>
          ))}
        </div>
      )}
      <Season key={picked.id} challenge={picked} />
    </div>
  );
}

function Season({ challenge }: { challenge: Challenge }) {
  const { cd, today, now, frozen, summary, cell, bundles } = useSeason(challenge);
  if (cd.isLoading || !summary) return cd.error ? <div className="pt-6"><ErrorState message={cd.error.message} onRetry={() => void cd.refetch()} /></div> : <LoadingScreen label="Pulling the film…" />;

  const N = challenge.length_days;
  const s = summary;
  // Today (if still in play) isn't incomplete yet; a frozen challenge's last day is.
  const openToday = !frozen && today >= challenge.start_date && today <= lastDate(challenge) && !s.completeDates.has(today);
  const incomplete = Math.max(0, s.daysElapsed - s.daysComplete - (openToday ? 1 : 0));
  const days = Array.from({ length: N }, (_, i) => dateForDayNumber(challenge.start_date, i + 1));
  const status =
    challenge.status === "completed" ? "Completed" : challenge.status === "abandoned" ? "Restarted" : s.daysElapsed === 0 ? "Pregame" : s.daysElapsed >= N && today > lastDate(challenge) ? "Final whistle" : "In season";

  return (
    <>
      <PageHeader eyebrow={`${shortDate(challenge.start_date)} – ${shortDate(lastDate(challenge))} · ${status}`} title={challenge.name} />

      <section className="flex items-center gap-5 rounded-card bg-surface p-4 shadow-[var(--shadow)]">
        <ProgressRing value={s.daysComplete / N} size={112} stroke={11}>
          <div>
            <p className="font-display text-4xl font-bold leading-none">{s.daysComplete}</p>
            <p className="text-xs text-muted">of {N} won</p>
          </div>
        </ProgressRing>
        <div className="flex-1">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted">{frozen ? "Final streak" : "Current streak"}</p>
          <p className="font-display text-5xl font-bold leading-none text-gold-strong">
            {s.currentStreak}
            <span className="ml-1 text-lg text-muted">{s.currentStreak === 1 ? "day" : "days"}</span>
          </p>
          <p className="mt-1 text-sm text-muted">
            {frozen ? `Ended on day ${s.daysElapsed}` : s.daysElapsed === 0 ? "Kickoff hasn't happened yet." : `Day ${Math.min(s.daysElapsed, N)} of ${N} · ${N - Math.min(s.daysElapsed, N)} to go`}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-3 gap-2">
        <Stat value={s.longestStreak} label="Longest streak" />
        <Stat value={`${Math.round(s.completionRate * 100)}%`} label="Win rate" accent="var(--gold-strong)" />
        <Stat value={incomplete} label="Incomplete" accent={incomplete ? "var(--danger)" : undefined} />
      </div>

      <section className="rounded-card bg-surface p-3 shadow-[var(--shadow)]" aria-label="Every day of the challenge">
        <h2 className="mb-2 px-1 font-display text-lg uppercase tracking-wide">The full drive</h2>
        <div className="grid grid-cols-10 gap-1">
          {days.map((d) => (
            <DayTile key={d} cell={cell(d)} today={now} linkable={!frozen && challenge.status === "active"} highlight={!frozen} label={cell(d).dayNumber} className="rounded-lg text-xs" />
          ))}
        </div>
        <div className="mt-3 px-1">
          <Legend />
        </div>
      </section>

      {bundles && <TrophyShelf t={trophyCase(challenge, bundles, today)} />}

      <section className="rounded-card bg-surface p-4 shadow-[var(--shadow)]">
        <h2 className="mb-3 font-display text-lg uppercase tracking-wide">Hit rate</h2>
        <ul className="flex flex-col gap-3">
          {CATEGORIES.map((k) => (
            <li key={k}>
              <div className="mb-1 flex justify-between text-sm">
                <span className="font-medium">{CATEGORY_META[k].title}</span>
                <span className="text-muted">{Math.round(s.categoryRate[k] * 100)}%</span>
              </div>
              <Bar value={s.categoryRate[k]} color={CATEGORY_META[k].color} />
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 font-display text-lg uppercase tracking-wide">The stat sheet</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat value={(s.totals.waterOz / 128).toFixed(1)} label="Gallons of water" accent="var(--c-water)" />
          <Stat value={s.totals.workouts} label="Workouts logged" accent="var(--c-workouts)" />
          <Stat value={(s.totals.workoutMinutes / 60).toFixed(1)} label="Hours trained" />
          <Stat value={s.totals.outdoorWorkouts} label="Outdoor sessions" />
          <Stat value={s.totals.pagesRead} label="Pages read" accent="var(--c-reading)" />
          <Stat value={s.totals.booksRead} label={s.totals.booksRead === 1 ? "Book" : "Books"} />
          <Stat value={s.totals.photoDays} label="Photo days" accent="var(--c-photo)" />
        </div>
      </section>
    </>
  );
}

function TrophyShelf({ t }: { t: TrophyCase }) {
  return (
    <section className="rounded-card bg-surface p-4 shadow-[var(--shadow)]" aria-labelledby="trophy-case">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="trophy-case" className="font-display text-lg uppercase tracking-wide">
          Trophy case
        </h2>
        <span className="text-sm text-muted">{t.earnedCount} earned</span>
      </div>

      <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">Milestones</h3>
      <ul className="grid grid-cols-5 gap-2">
        {t.milestones.map((m) => (
          <Trophy key={m.id} emoji={m.emoji} name={m.name} sub={`Day ${m.day}`} earned={m.earned} desc={m.desc} />
        ))}
      </ul>

      <h3 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-widest text-muted">Streaks</h3>
      <ul className="grid grid-cols-5 gap-2">
        {t.streaks.map((s) => (
          <Trophy key={s.id} emoji={s.emoji} name={s.name} sub={`${s.days} straight`} earned={s.earned} desc={s.desc} />
        ))}
      </ul>

      <h3 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-widest text-muted">Daily hardware</h3>
      <ul className="grid grid-cols-2 gap-2">
        {t.dayBadges.map((b) => (
          <li key={b.id} className={cx("flex items-center gap-2 rounded-xl p-2", b.count ? "bg-surface-2" : "bg-surface-2/40 text-muted")}>
            <span aria-hidden className={cx("text-2xl", !b.count && "opacity-30 grayscale")}>{b.emoji}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{b.name}</span>
              <span className="block truncate text-[11px] text-muted">{b.desc}</span>
            </span>
            <span className={cx("font-display text-lg font-bold", b.count ? "text-gold-strong" : "text-muted")} aria-label={`earned ${b.count} times`}>
              ×{b.count}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Trophy({ emoji, name, sub, earned, desc }: { emoji: string; name: string; sub: string; earned: boolean; desc: string }) {
  return (
    <li title={desc} aria-label={`${name}: ${earned ? "earned" : "locked"}. ${desc}`} className="flex flex-col items-center text-center">
      <span
        aria-hidden
        className={cx(
          "grid size-14 place-items-center rounded-full text-2xl",
          earned ? "bg-gold/20 ring-2 ring-gold" : "bg-surface-2 opacity-40 grayscale",
        )}
      >
        {earned ? emoji : "🔒"}
      </span>
      <span className={cx("mt-1 text-[11px] font-semibold leading-tight", !earned && "text-muted")}>{name}</span>
      <span className="text-[10px] text-muted">{sub}</span>
    </li>
  );
}
