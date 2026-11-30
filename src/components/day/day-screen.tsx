"use client";
import Link from "next/link";
import { useMemo } from "react";
import { useChallenge } from "../app-shell";
import { useCelebrationsSeen, useChallengeData } from "@/lib/data";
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

      {before && <p className="rounded-xl bg-surface-2 p-3 text-sm">Your challenge starts {formatLong(challenge.start_date)}. Warm up now; it counts from Day 1.</p>}
      {future && <p className="rounded-xl bg-surface-2 p-3 text-sm">That day hasn&apos;t happened yet.</p>}
      {missed && <MissedDayBanner date={missed} dayNumber={dayNumberFor(challenge.start_date, missed)} />}

      {!future && (
        <>
          <WorkoutsCard date={date} workouts={bundle.workouts} status={status.categories.workouts} actions={actions} />
          <WaterCard entries={bundle.water} status={status.categories.water} actions={actions} />
          <DietCard plan={challenge.diet_plan} meals={bundle.meals} noAlcohol={!!bundle.day?.no_alcohol} status={status.categories.diet} actions={actions} />
          <ReadingCard day={bundle.day} lastBookId={lastBookId} status={status.categories.reading} actions={actions} />
          <PhotoCard photos={bundle.photos} mood={bundle.day?.mood ?? null} status={status.categories.photo} actions={actions} />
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
