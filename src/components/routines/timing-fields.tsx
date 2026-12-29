"use client";
import { DEFAULT_REST, timingOf, type Timing } from "@/lib/workout-mode";
import type { RoutineExercise, RoutineKind } from "@/lib/types";
import { cx, Field, Input, Toggle } from "../ui";

export function timingSummary(t: Timing, kind: RoutineKind): string {
  const hold = t.timed && !t.emom ? `Timed ${t.min === t.max ? t.max : `${t.min}–${t.max}`} sec${t.perSide ? " per side" : ""}` : null;
  return [t.emom ? "Every minute on the minute" : null, hold, t.emom ? null : t.rest ? `${t.rest} sec rest` : "No rest after", kind === "straight" && t.group ? `Group ${t.group}` : null].filter(Boolean).join(" · ");
}

/** A whole number of seconds, or blank for the default. */
export function SecondsInput({ id, value, placeholder, min = 0, onChange }: { id: string; value: number | null | undefined; placeholder: string; min?: number; onChange: (n: number | null) => void }) {
  return (
    <Input
      id={id}
      type="number"
      inputMode="numeric"
      min={min}
      max={3600}
      value={value ?? ""}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value === "" ? null : Math.max(min, Math.min(3600, Math.round(Number(e.target.value)) || 0)))}
    />
  );
}

const GROUPS = ["A", "B", "C", "D"];

export function TimingFields({ exercise: e, kind, onChange }: { exercise: RoutineExercise; kind: RoutineKind; onChange: (p: Partial<RoutineExercise>) => void }) {
  const t = timingOf(e, kind);
  // What it would be if left blank, for the placeholders.
  const auto = timingOf({ ...e, hold_min: null, hold_max: null }, kind);
  return (
    <details className="rounded-xl bg-surface-2/60 px-3">
      <summary className="min-h-11 cursor-pointer content-center text-sm">
        <span className="font-medium">Timer:</span> <span className="text-muted">{timingSummary(t, kind)}</span>
      </summary>
      <div className="flex flex-col gap-3 pb-3 pt-1">
        <Field label="Rest after each set (seconds)" hint={kind === "circuit" ? "Blank = no rest between moves" : t.group ? "In a group, rest comes after the round" : undefined}>
          {(id) => <SecondsInput id={id} value={e.rest_sec} placeholder={kind === "circuit" ? "0" : String(DEFAULT_REST)} onChange={(rest_sec) => onChange({ rest_sec })} />}
        </Field>
        {kind === "straight" && <Toggle checked={!!e.emom} onChange={(emom) => onChange({ emom })} label="Every minute on the minute" sub="One set starts at the top of each minute" />}
        {!t.emom && (
          <>
            <Toggle checked={t.timed} onChange={(timed) => onChange({ timed })} label="Timed hold" sub="Counts seconds instead of reps" />
            {t.timed && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Minimum sec">{(id) => <SecondsInput id={id} min={1} value={e.hold_min} placeholder={String(auto.min)} onChange={(hold_min) => onChange({ hold_min })} />}</Field>
                  <Field label="Maximum sec">{(id) => <SecondsInput id={id} min={1} value={e.hold_max} placeholder={String(auto.max)} onChange={(hold_max) => onChange({ hold_max })} />}</Field>
                </div>
                <Toggle checked={t.perSide} onChange={(per_side) => onChange({ per_side })} label="Per side" sub="Runs twice, with a switch cue between" />
              </>
            )}
          </>
        )}
        {kind === "straight" && (
          <div role="group" aria-label="Group">
            <p className="text-sm font-medium">Group</p>
            <p className="mb-1.5 text-xs text-muted">Exercises with the same letter are done back to back as rounds.</p>
            <div className="grid grid-cols-5 gap-1">
              {[null, ...GROUPS].map((g) => (
                <button key={g ?? "none"} type="button" aria-pressed={(e.group || null) === g} onClick={() => onChange({ group: g })} className={cx("min-h-11 rounded-xl text-sm font-semibold transition active:scale-95", (e.group || null) === g ? "bg-gold text-on-gold" : "bg-surface text-muted")}>
                  {g ?? "None"}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </details>
  );
}
