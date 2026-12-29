"use client";
import { useMemo, useState, type PointerEvent } from "react";
import { useExerciseLogs } from "@/lib/data";
import { exerciseHistory, type ExerciseSession } from "@/lib/routines";
import { shortDate } from "../progress/shared";
import { EmptyState, ErrorState, Field, LoadingScreen, Segmented } from "../ui";

const UNIT = { reps: "reps", sec: "sec", min: "min" };
const day = (s: ExerciseSession) => shortDate(localDate(s.at));
function localDate(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const best = (s: ExerciseSession) => (s.counts.length ? Math.max(...s.counts) : null);

export function ExerciseProgress() {
  const logs = useExerciseLogs();
  const list = useMemo(() => exerciseHistory(logs.data ?? []), [logs.data]);
  const [picked, setPicked] = useState<string | null>(null);
  const [metric, setMetric] = useState<"weight" | "count">("weight");
  if (logs.error && !logs.data) return <ErrorState message={logs.error.message} onRetry={() => void logs.refetch()} />;
  if (!logs.data) return <LoadingScreen />;
  if (!list.length) return <EmptyState title="No film yet" message="Log a Weights workout from a routine and each exercise shows up here." />;

  const ex = list.find((e) => e.key === picked) ?? list[0];
  const weights = ex.sessions.flatMap((s) => (s.pounds == null ? [] : [{ s, v: s.pounds }]));
  // Only sessions counted the same way as the latest one, so seconds never mix with reps.
  const unit = ex.sessions.findLast((s) => s.counts.length)?.unit ?? "reps";
  const counts = ex.sessions.flatMap((s) => (best(s) == null || s.unit !== unit ? [] : [{ s, v: best(s)! }]));
  const shown = weights.length && counts.length ? metric : weights.length ? "weight" : "count";
  const points = shown === "weight" ? weights : counts;
  const label = shown === "weight" ? "lb" : UNIT[unit];

  return (
    <div className="flex flex-col gap-4">
      <Field label="Exercise">
        {(id) => (
          <select id={id} value={ex.key} onChange={(e) => setPicked(e.target.value)} className="min-h-12 w-full rounded-xl border border-border bg-surface px-3 text-text">
            {list.map((e) => <option key={e.key} value={e.key}>{e.name} ({e.sessions.length})</option>)}
          </select>
        )}
      </Field>
      <div className="rounded-2xl bg-surface p-4 shadow-[var(--shadow)]">
        <h2 className="mb-2 font-semibold">{ex.name}</h2>
        {weights.length > 0 && counts.length > 0 && (
          <Segmented value={shown} onChange={setMetric} options={[{ value: "weight", label: "Weight" }, { value: "count", label: unit === "reps" ? "Reps" : "Time" }]} />
        )}
        {points.length < 2 ? (
          <p className="mt-2 text-sm text-muted">{points.length ? "One more logged workout starts the line." : "No weights or reps logged yet."}</p>
        ) : (
          <>
            <p className="mt-2 text-xs text-muted">{shown === "weight" ? "Weight used each time. A pair counts both bells." : `Best set each time, in ${label}.`}</p>
            <LineChart key={ex.key + shown} points={points} label={label} />
          </>
        )}
      </div>
      <div className="rounded-2xl bg-surface p-4 shadow-[var(--shadow)]">
        <h2 className="mb-1 font-semibold">Every time you did it</h2>
        <ul className="divide-y divide-border">
          {ex.sessions.slice().reverse().map((s) => (
            <li key={s.key} className="flex items-baseline justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block text-sm font-medium">{day(s)}</span>
                <span className="block truncate text-xs text-muted">{s.source}</span>
              </span>
              <span className="text-right">
                <span className="block text-sm font-semibold">{s.weight || "No weight noted"}</span>
                <span className="block text-xs tabular-nums text-muted">
                  {s.counts.length ? `${s.counts.join(", ")} ${s.unit ? UNIT[s.unit] : ""}` : `${s.sets} set${s.sets === 1 ? "" : "s"}`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const W = 340;
const H = 170;
const PAD = { l: 34, r: 12, t: 12, b: 22 };

function LineChart({ points, label }: { points: Array<{ s: ExerciseSession; v: number }>; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const values = points.map((p) => p.v);
  const range = Math.max(...values) - Math.min(...values);
  const step = [1, 2, 5, 10, 20, 50, 100].find((s) => range / s <= 3) ?? 200;
  const lo = Math.max(0, Math.floor(Math.min(...values) / step) * step - (range ? 0 : step));
  const hi = Math.max(lo + step, Math.ceil(Math.max(...values) / step) * step + (range ? 0 : step));
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  const t0 = Date.parse(points[0].s.at);
  const span = Math.max(1, Date.parse(points.at(-1)!.s.at) - t0);
  const x = (i: number) => PAD.l + 6 + ((Date.parse(points[i].s.at) - t0) / span) * (W - PAD.l - PAD.r - 6);
  const y = (v: number) => PAD.t + ((hi - v) / (hi - lo)) * (H - PAD.t - PAD.b);
  const color = "var(--c-workouts)";
  const shown = active ?? points.length - 1;
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    let near = 0;
    points.forEach((_, i) => Math.abs(x(i) - px) < Math.abs(x(near) - px) && (near = i));
    setActive(near);
  };
  return (
    <div className="mt-2">
      <p className="h-5 text-xs" aria-live="polite">
        <b>{points[shown].v} {label}</b> <span className="text-muted">· {day(points[shown].s)}</span>
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-pan-y rounded outline-none focus-visible:ring-2 focus-visible:ring-gold"
        role="img"
        tabIndex={0}
        aria-label={`From ${points[0].v} to ${points.at(-1)!.v} ${label}, ${day(points[0].s)} to ${day(points.at(-1)!.s)}. Use arrow keys to read each workout. The full list is below.`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
          if (!d) return;
          e.preventDefault();
          setActive(Math.max(0, Math.min(points.length - 1, shown + d)));
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={1} />
            <text x={PAD.l - 6} y={y(t) + 3.5} textAnchor="end" fontSize={10} fill="var(--muted)">{t}</text>
          </g>
        ))}
        <text x={PAD.l} y={H - 6} fontSize={10} fill="var(--muted)">{day(points[0].s)}</text>
        <text x={W - PAD.r} y={H - 6} textAnchor="end" fontSize={10} fill="var(--muted)">{day(points.at(-1)!.s)}</text>
        {active != null && <line x1={x(active)} x2={x(active)} y1={PAD.t} y2={H - PAD.b} stroke="var(--muted)" strokeWidth={1} />}
        <path d={points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join("")} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => <circle key={p.s.key} cx={x(i)} cy={y(p.v)} r={i === shown ? 5.5 : 4} fill={color} stroke="var(--surface)" strokeWidth={2} />)}
      </svg>
    </div>
  );
}
