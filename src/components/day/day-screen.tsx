"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useChallenge } from "../app-shell";
import { celebrationsKey, useCelebrationsSeen, useChallengeData, useWrite } from "@/lib/data";
import { dayBadges, milestoneFor } from "@/lib/badges";
import { summarize, weightBefore } from "@/lib/stats";
import { Celebration, type CelebrationData } from "../celebration";
import { useDayActions } from "@/lib/day-actions";
import { addDays, dayNumberFor, formatLong, todayIn } from "@/lib/dates";
import { bundlesByDate, emptyBundle } from "@/lib/overlay";
import { currentStreak, dayStatus, firstMissedDay } from "@/lib/rules";
import { CATEGORIES, type Category } from "@/lib/types";
import { ChevronIcon, cx, ErrorState, LoadingScreen, ProgressRing } from "../ui";
import { CATEGORY_META } from "./category-card";
import { DietCard } from "./diet-card";
import { MissedDayBanner } from "./missed-day";
import { PhotoCard } from "./photo-card";
import { ReadingCard } from "./reading-card";
import { WaterCard } from "./water-card";
import { WorkoutsCard } from "./workouts-card";

export function DayScreen({ date: dateProp }: { date?: string }) {
  const challenge = useChallenge();
  const today = todayIn();
  const date = dateProp ?? today;
  const isToday = date === today;
  const cd = useChallengeData(challenge.id);
  const seen = useCelebrationsSeen(challenge.id);
  const acknowledged = useMemo(
    () => new Set((seen.data ?? []).filter((s) => s.key.startsWith("keep-going:")).map((s) => s.key.slice("keep-going:".length))),
    [seen.data],
  );

  const bundles = useMemo(() => (cd.data ? bundlesByDate(cd.data) : null), [cd.data]);
  const bundle = bundles?.get(date) ?? emptyBundle(date);
  const status = dayStatus(bundle);
  const actions = useDayActions(challenge, date, bundle);

  const completeDates = useMemo(() => {
    const s = new Set<string>();
    bundles?.forEach((b, d) => dayStatus(b).done && s.add(d));
    return s;
  }, [bundles]);

  const lastBookId = useMemo(() => {
    const prior = cd.data?.days.filter((d) => d.date < date && d.book_id).sort((a, b) => b.date.localeCompare(a.date))[0];
    return prior?.book_id ?? null;
  }, [cd.data, date]);

  const previousWeight = useMemo(() => {
    const w = weightBefore(bundles, date);
    return w ? { ...w, dayNumber: dayNumberFor(challenge.start_date, w.date) } : null;
  }, [bundles, date, challenge.start_date]);

  // --- Celebrations -------------------------------------------------------
  // Each won day celebrates once (across devices) via celebrations_seen.
  const write = useWrite();
  const [celebration, setCelebration] = useState<CelebrationData | null>(null);
  const [handled, setHandled] = useState<{ keys: string[] } | null>(null);
  const dayN = dayNumberFor(challenge.start_date, date);
  const winKey = `day:${date}`;
  const inPlay = dayN >= 1 && dayN <= challenge.length_days && date <= today;
  const seenKeys = useMemo(() => new Set((seen.data ?? []).map((s) => s.key)), [seen.data]);
  if (cd.data && seen.data && inPlay && status.done && !seenKeys.has(winKey) && handled?.keys[0] !== winKey) {
    const m = milestoneFor(dayN, challenge.length_days);
    const badges = dayBadges(bundle, status);
    const base = { dayNumber: dayN, length: challenge.length_days, badges };
    let data: CelebrationData = { kind: "day", ...base };
    if (m?.final && bundles) {
      const s = summarize(challenge, bundles, today);
      data = { kind: "finale", ...base, milestone: m, stats: { won: s.daysComplete, longest: s.longestStreak, gallons: s.totals.waterOz / 128, pages: s.totals.pagesRead } };
    } else if (m) data = { kind: "milestone", ...base, milestone: m };
    setHandled({ keys: m ? [winKey, `milestone:${m.id}`] : [winKey] });
    setCelebration(data);
  }
  useEffect(() => {
    if (!handled) return;
    void write(
      handled.keys.map((key) => ({
        op: { kind: "upsert" as const, table: "celebrations_seen" as const, row: { challenge_id: challenge.id, key } },
        cacheKey: celebrationsKey(challenge.id),
      })),
    );
  }, [handled, challenge.id, write]);

  if (cd.isLoading) return <LoadingScreen label="Loading the game plan…" />;
  if (cd.error) return <div className="pt-6"><ErrorState message={cd.error.message} onRetry={() => void cd.refetch()} /></div>;

  const n = dayNumberFor(challenge.start_date, date);
  const N = challenge.length_days;
  const before = n < 1;
  const after = n > N;
  const future = date > today;
  const streak = currentStreak(completeDates, today, challenge.start_date);
  // Look for misses only inside the challenge (up to the day after its last day).
  const missCutoff = today < addDays(challenge.start_date, N) ? today : addDays(challenge.start_date, N);
  const missed = isToday && seen.data ? firstMissedDay(completeDates, challenge.start_date, missCutoff, acknowledged) : null;
  const prev = addDays(date, -1);
  const next = addDays(date, 1);
  const canPrev = dayNumberFor(challenge.start_date, prev) >= 1;
  const canNext = next <= today && dayNumberFor(challenge.start_date, next) <= N;

  return (
    <div className="flex flex-col gap-4 pt-4">
      <header className="yardlines -mx-4 px-4 pb-2">
        <div className="flex items-center justify-between">
          <NavArrow href={canPrev ? (prev === today ? "/" : `/day/${prev}`) : null} dir="prev" />
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">{isToday ? "Today" : formatLong(date)}</p>
            <p className="font-display text-sm uppercase tracking-wider text-muted">{challenge.name}</p>
          </div>
          <NavArrow href={canNext ? (next === today ? "/" : `/day/${next}`) : null} dir="next" />
        </div>
        <div className="mt-3 flex items-center gap-5">
          <ProgressRing value={status.progress} size={132} stroke={12} color={status.done ? "var(--ok)" : "var(--gold)"}>
            <div>
              <p className="font-display text-5xl font-bold leading-none">{before ? "–" : n}</p>
              <p className="text-xs font-medium text-muted">{before ? "pregame" : `of ${N}`}</p>
            </div>
          </ProgressRing>
          <div className="flex-1">
            <p className="font-display text-3xl font-bold uppercase leading-tight">
              {before ? "Kickoff soon" : after ? "Overtime" : status.done ? "Day won." : `Day ${n} of ${N}`}
            </p>
            <p className="text-sm text-muted">
              {status.completedCount} of 5 done
              {streak > 0 && <> · <b className="text-text">{streak}</b>-day streak</>}
            </p>
            <Scoreboard done={Object.fromEntries(CATEGORIES.map((c) => [c, status.categories[c].done])) as Record<Category, boolean>} />
          </div>
        </div>
      </header>

      {celebration && <Celebration data={celebration} onClose={() => setCelebration(null)} />}
      {inPlay && <Hardware badges={dayBadges(bundle, status)} />}

      {before && <p className="rounded-xl bg-surface-2 p-3 text-sm">Your challenge starts {formatLong(challenge.start_date)}. Warm up now; it counts from Day 1.</p>}
      {future && <p className="rounded-xl bg-surface-2 p-3 text-sm">That day hasn&apos;t happened yet.</p>}
      {missed && <MissedDayBanner date={missed} dayNumber={dayNumberFor(challenge.start_date, missed)} />}

      {!future && (
        <>
          <WorkoutsCard date={date} workouts={bundle.workouts} status={status.categories.workouts} actions={actions} />
          <WaterCard entries={bundle.water} status={status.categories.water} actions={actions} />
          <DietCard date={date} plan={challenge.diet_plan} meals={bundle.meals} snacks={bundle.snacks} activeCalories={bundle.day?.active_calories ?? null} noAlcohol={!!bundle.day?.no_alcohol} followed={!!bundle.day?.diet_followed} fasted={!!bundle.day?.breakfast_fasted} status={status.categories.diet} actions={actions} />
          <ReadingCard day={bundle.day} lastBookId={lastBookId} status={status.categories.reading} actions={actions} />
          <PhotoCard
            photos={bundle.photos}
            mood={bundle.day?.mood ?? null}
            weight={bundle.day?.weight_lb ?? null}
            previous={previousWeight}
            dayNumber={n}
            status={status.categories.photo} actions={actions} />
        </>
      )}
    </div>
  );
}

function NavArrow({ href, dir }: { href: string | null; dir: "prev" | "next" }) {
  const cls = "grid size-11 place-items-center rounded-full";
  const icon = <ChevronIcon className={cx("size-5", dir === "prev" && "rotate-180")} />;
  if (!href) return <span className={cx(cls, "opacity-20")}>{icon}</span>;
  return (
    <Link href={href} className={cx(cls, "bg-surface-2")} aria-label={dir === "prev" ? "Previous day" : "Next day"}>
      {icon}
    </Link>
  );
}

function Scoreboard({ done }: { done: Record<Category, boolean> }) {
  return (
    <div className="mt-2 flex gap-1.5">
      {CATEGORIES.map((c) => (
        <a
          key={c}
          href={`#${c}`}
          aria-label={`${CATEGORY_META[c].title}: ${done[c] ? "done" : "not done"}`}
          className="h-2.5 flex-1 rounded-full transition-colors"
          style={{ background: done[c] ? CATEGORY_META[c].color : "var(--surface-2)" }}
        />
      ))}
    </div>
  );
}

function Hardware({ badges }: { badges: ReturnType<typeof dayBadges> }) {
  if (!badges.length) return null;
  return (
    <ul className="-mt-1 flex flex-wrap gap-1.5" aria-label="Badges earned today">
      {badges.map((b) => (
        <li key={b.id} title={b.desc} className="flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-medium shadow-card">
          <span aria-hidden>{b.emoji}</span>
          {b.name}
        </li>
      ))}
    </ul>
  );
}
