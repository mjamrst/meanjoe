"use client";
import { useMemo, useState, type PointerEvent } from "react";
import { addDays, diffDays } from "@/lib/dates";
import { sevenDayAverages, weightTrend, type Average } from "@/lib/nutrition";
import { formatWeight } from "@/lib/stats";
import type { DayBundle } from "@/lib/types";
import { shortDate, Stat } from "./shared";

/** 7-day averages and the weight trend, as of the week being viewed. */
export function NutritionWeek({ bundles, start, lastDate, today }: { bundles: Map<string, DayBundle> | null; start: string; lastDate: string; today: string }) {
  // Today isn't over, so food averages stop at yesterday. A weigh-in is final once taken.
  const yesterday = addDays(today, -1);
  const avg = sevenDayAverages(bundles, lastDate < yesterday ? lastDate : yesterday);
  const to = lastDate < today ? lastDate : today;
  const from = addDays(to, -89) > start ? addDays(to, -89) : start;
  const points = useMemo(() => weightTrend(bundles, from, to), [bundles, from, to]);
  return (
    <section aria-label="Food and weight" className="flex flex-col gap-3">
      <div>
        <h2 className="font-display text-lg uppercase tracking-wide">7-day averages</h2>
        <p className="text-xs text-muted">
          {shortDate(avg.from)} – {shortDate(avg.to)}. Food numbers are estimates. Days with nothing entered are skipped.
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <AverageStat a={avg.calories} label="Calories" />
        <AverageStat a={avg.protein} label="Protein (g)" />
        <AverageStat a={avg.active} label="Active calories" />
      </div>
      <WeightTrend points={points} />
    </section>
  );
}

function AverageStat({ a, label }: { a: Average; label: string }) {
  return <Stat value={a.value == null ? "—" : a.value.toLocaleString()} label={label} sub={`${a.days} of 7 days`} />;
}

const W = 340;
const H = 170;
const PAD = { l: 34, r: 12, t: 12, b: 22 };

function WeightTrend({ points }: { points: ReturnType<typeof weightTrend> }) {
  const [active, setActive] = useState<number | null>(null);
  const weighIns = points.filter((p) => p.weight != null);
  const last = points.at(-1);
  return (
    <div className="rounded-2xl bg-surface p-4 shadow-[var(--shadow)]">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold">Weight trend</h3>
        {last && <p className="text-sm"><b>{formatWeight(last.average)} lb</b> <span className="text-xs text-muted">7-day avg</span></p>}
      </div>
      {weighIns.length < 2 ? (
        <p className="mt-1 text-sm text-muted">{weighIns.length ? "One more weigh-in starts the line." : "No weigh-ins yet."} Add them on the Progress photo card.</p>
      ) : (
        <>
          <p className="text-xs text-muted">Line: rolling 7-day average. Dots: daily weigh-ins.</p>
          <Chart points={points} active={active} setActive={setActive} />
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-xs text-muted">Show as a table</summary>
            <table className="mt-2 w-full text-left tabular-nums">
              <thead className="text-xs text-muted"><tr><th className="font-medium">Day</th><th className="font-medium">Weigh-in</th><th className="font-medium">7-day avg</th></tr></thead>
              <tbody>
                {weighIns.slice().reverse().map((p) => (
                  <tr key={p.date}><td className="py-0.5">{shortDate(p.date)}</td><td>{formatWeight(p.weight!)}</td><td>{formatWeight(p.average)}</td></tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </div>
  );
}

function Chart({ points, active, setActive }: { points: ReturnType<typeof weightTrend>; active: number | null; setActive: (i: number | null) => void }) {
  const first = points[0].date;
  const span = Math.max(1, diffDays(points.at(-1)!.date, first));
  const all = points.flatMap((p) => (p.weight == null ? [p.average] : [p.average, p.weight]));
  const range = Math.max(...all) - Math.min(...all);
  const step = [1, 2, 5, 10, 20, 50, 100].find((s) => range / s <= 3) ?? 200;
  const lo = Math.floor(Math.min(...all) / step) * step;
  const hi = Math.max(lo + step, Math.ceil(Math.max(...all) / step) * step);
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  const x = (date: string) => PAD.l + (diffDays(date, first) / span) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + ((hi - v) / (hi - lo)) * (H - PAD.t - PAD.b);
  // Break the line where a week or more has no weigh-ins.
  const path = points.map((p, i) => `${i && diffDays(p.date, points[i - 1].date) === 1 ? "L" : "M"}${x(p.date).toFixed(1)} ${y(p.average).toFixed(1)}`).join("");
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    points.forEach((p, i) => Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px) && (best = i));
    setActive(best);
  };
  const a = active == null ? null : points[active];
  const end = points.at(-1)!;
  const color = "var(--c-photo)";
  return (
    <div className="relative mt-2">
      <p className="h-5 text-xs" aria-live="polite">
        {a && (
          <>
            <b>{formatWeight(a.average)} lb</b> <span className="text-muted">avg{a.weight != null && `, weighed ${formatWeight(a.weight)}`} · {shortDate(a.date)}</span>
          </>
        )}
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-pan-y rounded outline-none focus-visible:ring-2 focus-visible:ring-gold"
        role="img"
        tabIndex={0}
        aria-label={`7-day average weight from ${formatWeight(points[0].average)} to ${formatWeight(end.average)} pounds, ${shortDate(first)} to ${shortDate(end.date)}. Use arrow keys to read each day.`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
          if (!d) return;
          e.preventDefault();
          setActive(Math.max(0, Math.min(points.length - 1, (active ?? points.length) + d)));
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={1} />
            <text x={PAD.l - 6} y={y(t) + 3.5} textAnchor="end" fontSize={10} fill="var(--muted)">{t}</text>
          </g>
        ))}
        <text x={PAD.l} y={H - 6} fontSize={10} fill="var(--muted)">{shortDate(first)}</text>
        <text x={W - PAD.r} y={H - 6} textAnchor="end" fontSize={10} fill="var(--muted)">{shortDate(end.date)}</text>
        {a && <line x1={x(a.date)} x2={x(a.date)} y1={PAD.t} y2={H - PAD.b} stroke="var(--muted)" strokeWidth={1} />}
        {points.map((p) => p.weight != null && <circle key={p.date} cx={x(p.date)} cy={y(p.weight)} r={2.5} fill="var(--muted)" fillOpacity={0.6} />)}
        <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x((a ?? end).date)} cy={y((a ?? end).average)} r={4.5} fill={color} stroke="var(--surface)" strokeWidth={2} />
      </svg>
    </div>
  );
}
