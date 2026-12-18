"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useChallenge } from "../app-shell";
import { dayNumberFor, weekdayShort } from "@/lib/dates";
import { waterTotal } from "@/lib/rules";
import { lastWeight, weekCount, weekDates, weekOf, type DayCell } from "@/lib/stats";
import { CATEGORIES } from "@/lib/types";
import { CheckIcon, cx, ErrorState, LoadingScreen } from "../ui";
import { CATEGORY_META } from "../day/category-card";
import { NutritionWeek } from "./nutrition-week";
import { dayHref, Legend, PageHeader, shortDate, Stat, stateLabel, useSeason, WeightStat } from "./shared";

export function WeekView() {
  const challenge = useChallenge();
  const { cd, today, now, bundles, cell } = useSeason(challenge);
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();

  const total = weekCount(challenge);
  const current = weekOf(challenge, today);
  const asked = Number(params.get("w"));
  const w = Number.isInteger(asked) && asked >= 1 && asked <= total ? asked : current;
  const go = (n: number) => router.replace(n === current ? path : `${path}?w=${n}`, { scroll: false });

  if (cd.isLoading) return <LoadingScreen label="Pulling the film…" />;
  if (cd.error) return <div className="pt-6"><ErrorState message={cd.error.message} onRetry={() => void cd.refetch()} /></div>;

  const dates = weekDates(challenge, w);
  const cells = dates.map(cell);
  const inPlay = cells.filter((c) => c.state !== "outside" && c.state !== "future");
  const won = inPlay.filter((c) => c.state === "complete").length;
  const weekBundles = inPlay.map((c) => bundles?.get(c.date)).filter((b) => !!b);
  const water = Math.round(weekBundles.reduce((s, b) => s + waterTotal(b.water), 0));
  const workouts = weekBundles.reduce((s, b) => s + b.workouts.length, 0);
  const pages = weekBundles.reduce((s, b) => s + (b.day?.reading_done ? (b.day.pages_read ?? 0) : 0), 0);
  const firstDay = (w - 1) * 7 + 1;
  const lastDay = Math.min(challenge.length_days, firstDay + 6);
  const lastDate = dates[lastDay - firstDay];
  const weight = lastWeight(bundles, inPlay.map((c) => c.date));
  const prevWeight = w > 1 ? lastWeight(bundles, weekDates(challenge, w - 1)) : null;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={`Days ${firstDay}–${lastDay} · ${shortDate(dates[0])} – ${shortDate(lastDate)}`}
        title={`Week ${w}`}
        sub={w === current ? "This week" : `of ${total}`}
        onPrev={w > 1 ? () => go(w - 1) : null}
        onNext={w < total ? () => go(w + 1) : null}
        prevLabel="Previous week"
        nextLabel="Next week"
      />

      <div className="grid grid-cols-6 gap-2">
        <Stat className="col-span-2" value={`${won}/${inPlay.length || 0}`} label="Days won" accent="var(--gold-strong)" />
        <Stat className="col-span-2" value={workouts} label="Workouts" />
        <Stat className="col-span-2" value={water} label="Oz water" />
        <Stat className="col-span-3" value={pages} label="Pages" />
        <WeightStat className="col-span-3" current={weight} previous={prevWeight} vs="last week" />
      </div>

      <section className="rounded-card bg-surface p-2 shadow-[var(--shadow)]" aria-label={`Week ${w} grid`}>
        <div className="grid grid-cols-[1fr_repeat(5,2.25rem)] items-center gap-x-1 px-2 pb-2 pt-1 text-center text-[10px] font-semibold uppercase tracking-wide text-muted">
          <span className="text-left">Day</span>
          {CATEGORIES.map((c) => (
            <span key={c} title={CATEGORY_META[c].title}>
              {SHORT[c]}
            </span>
          ))}
        </div>
        <ol className="flex flex-col gap-1">
          {cells.map((c) => (
            <WeekRow key={c.date} cell={c} today={today} challengeStart={challenge.start_date} />
          ))}
        </ol>
      </section>
      <Legend />
      <NutritionWeek key={w} bundles={bundles} start={challenge.start_date} lastDate={lastDate} today={now} />
    </div>
  );
}

const SHORT = { workouts: "Work", diet: "Diet", water: "H₂O", reading: "Read", photo: "Pic" } as const;

function WeekRow({ cell, today, challengeStart }: { cell: DayCell; today: string; challengeStart: string }) {
  const isToday = cell.date === today;
  const linkable = cell.state !== "future" && cell.state !== "outside";
  const n = dayNumberFor(challengeStart, cell.date);
  const row = (
    <div
      className={cx(
        "grid min-h-14 grid-cols-[1fr_repeat(5,2.25rem)] items-center gap-x-1 rounded-xl px-2 py-1.5",
        isToday && "bg-gold/10 ring-1 ring-gold/50",
        cell.state === "complete" && !isToday && "bg-gold/5",
        !linkable && "opacity-50",
      )}
    >
      <span className="min-w-0">
        <span className="block text-sm font-semibold">
          {weekdayShort(cell.date)} <span className="font-normal text-muted">{shortDate(cell.date)}</span>
        </span>
        <span className={cx("block text-xs", cell.state === "missed" || (cell.state === "partial" && !isToday) ? "text-danger" : "text-muted")}>
          {cell.dayNumber ? `Day ${n} · ` : ""}
          {stateLabel(cell, today)}
          {cell.state === "complete" && " ✓"}
        </span>
      </span>
      {CATEGORIES.map((k) => {
        const s = cell.status?.categories[k];
        const color = CATEGORY_META[k].color;
        if (!linkable) return <span key={k} className="mx-auto size-7 rounded-full border border-dashed border-border" />;
        return (
          <span
            key={k}
            aria-label={`${CATEGORY_META[k].title}: ${s?.done ? "done" : "not done"}`}
            className={cx("mx-auto grid size-7 place-items-center rounded-full", s?.done ? "text-white" : "border-2 border-border")}
            style={s?.done ? { background: color } : s && s.progress > 0 ? { borderColor: color, borderStyle: "dashed" } : undefined}
          >
            {s?.done && <CheckIcon className="size-3.5" />}
          </span>
        );
      })}
    </div>
  );
  return <li>{linkable ? <Link href={dayHref(cell.date, today)} className="block transition active:scale-[0.99]">{row}</Link> : row}</li>;
}

