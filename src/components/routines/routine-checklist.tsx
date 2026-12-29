"use client";
import Link from "next/link";
import { countPlaceholder, markAllDone, resizeSets, setTotals, toggleSet } from "@/lib/routines";
import type { RoutineLog, RoutineLogExercise } from "@/lib/types";
import { Bar, CheckIcon, cx } from "../ui";
import { Stepper } from "./stepper";

const COLOR = "var(--c-workouts)";
const UNIT = { reps: "reps", sec: "seconds", min: "minutes" };

/** The mid-workout checklist: one big box per set, plus weight and reps or seconds. */
export function RoutineChecklist({ log, onChange }: { log: RoutineLog; onChange: (l: RoutineLog) => void }) {
  const { done, total } = setTotals(log);
  const patch = (i: number, e: RoutineLogExercise) => onChange({ ...log, exercises: log.exercises.map((x, j) => (j === i ? e : x)) });
  const rounds = Math.max(1, ...log.exercises.map((e) => e.sets.length));

  if (!log.exercises.length)
    return (
      <p className="rounded-2xl border border-border p-3 text-sm text-muted">
        This routine is empty. <Link href="/routines" className="underline">Add exercises</Link>.
      </p>
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="sticky -top-5 z-10 -mx-1 bg-surface px-1 py-2">
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <p className="truncate font-display text-lg uppercase tracking-wide">{log.routine_name}</p>
          <p className="shrink-0 text-sm font-semibold tabular-nums" aria-live="polite">{total > 0 && done === total ? "All sets done" : `${done} of ${total}`}</p>
        </div>
        <Bar value={total ? done / total : 0} color={COLOR} />
      </div>
      {(log.rest || log.note) && (
        <p className="whitespace-pre-line text-sm text-muted">{[log.rest && `Rest: ${log.rest}`, log.note].filter(Boolean).join("\n")}</p>
      )}
      {log.kind === "circuit" && (
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Rounds today</span>
          <Stepper value={rounds} label="rounds" onChange={(n) => onChange({ ...log, exercises: log.exercises.map((e) => resizeSets(e, n)) })} />
        </div>
      )}
      <ol className="flex flex-col gap-3">
        {log.exercises.map((e, i) => (
          <Exercise key={i} e={e} circuit={log.kind === "circuit"} onChange={(x) => patch(i, x)} />
        ))}
      </ol>
      {done < total && (
        <button type="button" onClick={() => onChange(markAllDone(log))} className="min-h-11 text-sm text-muted underline-offset-4 hover:underline">
          Did it all? Check every box
        </button>
      )}
    </div>
  );
}

function Exercise({ e, circuit, onChange }: { e: RoutineLogExercise; circuit: boolean; onChange: (e: RoutineLogExercise) => void }) {
  const finished = e.sets.every((s) => s.done);
  const word = e.count_as === "rounds" ? "Round" : "Set";
  return (
    <li className={cx("rounded-2xl border p-3 transition-colors", finished ? "border-transparent" : "border-border")} style={finished ? { background: `color-mix(in srgb, ${COLOR} 12%, transparent)` } : undefined}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold leading-snug">{e.name}</p>
          <p className="text-sm text-muted">{[e.target, e.target_weight].filter(Boolean).join(" · ")}</p>
        </div>
        <label className="shrink-0 text-right text-xs text-muted">
          Weight used
          <input
            value={e.weight}
            maxLength={40}
            placeholder="35 lb"
            onChange={(ev) => onChange({ ...e, weight: ev.target.value })}
            className="mt-0.5 block min-h-11 w-28 rounded-xl border border-border bg-surface px-2 text-right text-text"
            aria-label={`${e.name}: weight used`}
          />
        </label>
      </div>
      {e.cue && <p className="mt-1 text-xs text-muted">{e.cue}</p>}
      <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
        {e.sets.map((s, i) => (
          <div key={i} className="flex flex-col gap-1">
            <button
              type="button"
              role="checkbox"
              aria-checked={s.done}
              aria-label={`${e.name}, ${word.toLowerCase()} ${i + 1}`}
              onClick={() => onChange(toggleSet(e, i))}
              className={cx("grid min-h-14 place-items-center rounded-xl border-2 font-display text-lg transition active:scale-95", s.done ? "border-transparent text-on-gold" : "border-border bg-surface text-muted")}
              style={s.done ? { background: COLOR } : undefined}
            >
              {s.done ? <CheckIcon className="size-6 animate-pop" /> : i + 1}
            </button>
            {e.unit && (
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={9999}
                value={s.count ?? ""}
                placeholder={countPlaceholder(e.target)}
                onChange={(ev) => {
                  const n = ev.target.value === "" ? null : Math.max(0, Math.min(9999, Math.round(Number(ev.target.value)) || 0));
                  // Typing a number means the set happened.
                  onChange({ ...e, sets: e.sets.map((x, k) => (k === i ? { done: x.done || !!n, count: n } : x)) });
                }}
                className="min-h-11 w-full min-w-0 rounded-xl border border-border bg-surface-2 text-center text-text placeholder:text-muted/60"
                aria-label={`${e.name}, ${word.toLowerCase()} ${i + 1} ${UNIT[e.unit]}`}
              />
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-xs text-muted">{e.unit ? `${word}s on top, ${UNIT[e.unit]} below` : `Tap each ${word.toLowerCase()}`}</span>
        {!circuit && <Stepper value={e.sets.length} label={e.count_as} onChange={(n) => onChange(resizeSets(e, n))} />}
      </div>
    </li>
  );
}
