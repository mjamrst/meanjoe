"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useChallenge } from "../app-shell";
import { challengeMonths, lastWeight, monthGrid, monthLabel } from "@/lib/stats";
import { ErrorState, LoadingScreen } from "../ui";
import { DayTile, Legend, PageHeader, Stat, useSeason, WeightStat } from "./shared";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

export function MonthView() {
  const challenge = useChallenge();
  const { cd, today, cell, bundles } = useSeason(challenge);
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();

  const months = challengeMonths(challenge);
  const thisMonth = today.slice(0, 7);
  const fallback = months.includes(thisMonth) ? thisMonth : thisMonth < months[0] ? months[0] : months[months.length - 1];
  const asked = params.get("m") ?? "";
  const ym = months.includes(asked) ? asked : fallback;
  const i = months.indexOf(ym);
  const go = (m: string) => router.replace(m === fallback ? path : `${path}?m=${m}`, { scroll: false });

  if (cd.isLoading) return <LoadingScreen label="Pulling the film…" />;
  if (cd.error) return <div className="pt-6"><ErrorState message={cd.error.message} onRetry={() => void cd.refetch()} /></div>;

  const grid = monthGrid(ym);
  const cells = grid.flat().filter((d): d is string => !!d).map(cell);
  const inChallenge = cells.filter((c) => c.state !== "outside");
  const played = inChallenge.filter((c) => c.state !== "future");
  const won = played.filter((c) => c.state === "complete").length;
  const missed = played.filter((c) => c.date < today && c.state !== "complete").length;
  const weight = lastWeight(bundles, inChallenge.map((c) => c.date));
  const prevYm = i > 0 ? months[i - 1] : null;
  const prevWeight = prevYm ? lastWeight(bundles, monthGrid(prevYm).flat().filter((d): d is string => !!d)) : null;
  const dayNums = inChallenge.map((c) => c.dayNumber!).filter(Boolean);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={dayNums.length ? `Days ${Math.min(...dayNums)}–${Math.max(...dayNums)}` : "Calendar"}
        title={monthLabel(ym)}
        onPrev={i > 0 ? () => go(months[i - 1]) : null}
        onNext={i < months.length - 1 ? () => go(months[i + 1]) : null}
        prevLabel="Previous month"
        nextLabel="Next month"
      />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat value={won} label="Days won" accent="var(--gold-strong)" />
        <Stat value={missed} label="Incomplete" accent={missed ? "var(--danger)" : undefined} />
        <Stat value={inChallenge.length - played.length} label="To play" />
        <WeightStat current={weight} previous={prevWeight} vs={prevYm ? monthLabel(prevYm).split(" ")[0].slice(0, 3) : ""} />
      </div>

      <section className="rounded-card bg-surface p-3 shadow-[var(--shadow)]" aria-label={monthLabel(ym)}>
        <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-muted">
          {WEEKDAYS.map((d, k) => (
            <span key={k}>{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {grid.flat().map((d, k) =>
            d ? (
              <DayTile key={d} cell={cell(d)} today={today} label={Number(d.slice(8))} sub={cell(d).dayNumber ? `D${cell(d).dayNumber}` : undefined} />
            ) : (
              <span key={`pad-${k}`} />
            ),
          )}
        </div>
      </section>
      <Legend />
    </div>
  );
}
