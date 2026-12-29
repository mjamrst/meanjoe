"use client";
import { useState } from "react";
import { setTotals } from "@/lib/routines";
import { WORKOUT_MIN_MINUTES } from "@/lib/rules";
import type { RoutineLog } from "@/lib/types";
import { formatClock, workoutMs, type WorkoutSession } from "@/lib/workout-mode";
import { Confetti } from "../celebration";
import { RoutineChecklist } from "../routines/routine-checklist";
import { Button, Field, Input, Textarea, Toggle } from "../ui";

export interface SummaryExtra {
  duration_min: number;
  outdoor: boolean;
  notes: string | null;
}

export function WorkoutSummary({ session: s, onLog, onBack, onDiscard, onSave }: { session: WorkoutSession; onLog: (l: RoutineLog) => void; onBack: () => void; onDiscard: () => void; onSave: (e: SummaryExtra) => Promise<void> }) {
  const ms = workoutMs(s, s.finishedAt ?? 0);
  const { done, total } = setTotals(s.log);
  const [minutes, setMinutes] = useState(String(Math.min(600, Math.max(1, Math.round(ms / 60_000)))));
  const [outdoor, setOutdoor] = useState(s.outdoor);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const mins = Number(minutes);
  const valid = Number.isInteger(mins) && mins >= 1 && mins <= 600;
  const all = total > 0 && done === total;

  return (
    <div role="dialog" aria-modal="true" aria-label="Workout summary" className="mj-night fixed inset-0 z-[60] overflow-y-auto">
      {!s.endedEarly && <Confetti pieces={48} />}
      <div className="relative mx-auto overflow-x-clip flex min-h-dvh max-w-xl flex-col gap-5 px-5 pt-safe" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 2.5rem)" }}>
        <div className="pt-8 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-muted">{s.routine.name}</p>
          <h1 className="animate-slam font-display text-5xl font-bold uppercase leading-none text-gold">{all ? "Every rep earned." : s.endedEarly ? "Good work." : "Final whistle."}</h1>
        </div>
        <dl className="grid grid-cols-2 gap-3 text-center">
          <div className="rounded-3xl bg-surface p-4"><dd className="font-display text-5xl font-bold tabular-nums">{formatClock(ms / 1000)}</dd><dt className="text-muted">workout time</dt></div>
          <div className="rounded-3xl bg-surface p-4"><dd className="font-display text-5xl font-bold tabular-nums">{done}/{total}</dd><dt className="text-muted">sets done</dt></div>
        </dl>
        {s.routine.note && (
          <div className="rounded-3xl border border-gold/50 bg-gold/15 p-4">
            <p className="font-display text-lg font-bold uppercase text-gold">Don&apos;t forget</p>
            <p className="whitespace-pre-line text-lg leading-snug">{s.routine.note}</p>
          </div>
        )}
        <ul className="divide-y divide-border rounded-3xl bg-surface px-4">
          {s.log.exercises.map((e, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3 py-3">
              <span className="font-medium">{e.name}</span>
              <span className="shrink-0 text-right text-muted">{e.sets.filter((x) => x.done).length}/{e.sets.length}{e.weight ? ` · ${e.weight}` : ""}</span>
            </li>
          ))}
        </ul>
        <details className="rounded-3xl bg-surface p-4">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">Fix sets, reps or weights</summary>
          <div className="mt-3"><RoutineChecklist log={s.log} onChange={onLog} /></div>
        </details>
        <div className="flex flex-col gap-4 rounded-3xl bg-surface p-4">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Field label="Minutes to log">{(id) => <Input id={id} type="number" inputMode="numeric" min={1} max={600} value={minutes} onChange={(e) => setMinutes(e.target.value)} />}</Field>
            </div>
            <Button variant="secondary" onClick={() => setMinutes(String(Math.min(600, (Number(minutes) || 0) + 15)))}>+15 min</Button>
          </div>
          <p className="-mt-2 text-sm text-muted">
            {valid && mins < WORKOUT_MIN_MINUTES ? `Under ${WORKOUT_MIN_MINUTES} minutes won't count toward today. ` : ""}Doing a ride or run right after? Add its minutes here, or edit the workout later.
          </p>
          <Toggle checked={outdoor} onChange={setOutdoor} label="Outdoors" color="var(--c-workouts)" />
          <Field label="Notes">{(id) => <Textarea id={id} rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="How'd it go?" />}</Field>
        </div>
        <Button
          size="lg"
          className="min-h-20 text-xl"
          disabled={!valid}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            await onSave({ duration_min: mins, outdoor, notes: notes.trim() || null });
          }}
        >
          Log it
        </Button>
        {confirm ? (
          <div className="rounded-2xl bg-danger/15 p-3 text-center" role="alert">
            <p className="font-semibold">Throw this workout away?</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setConfirm(false)}>Keep it</Button>
              <Button variant="danger" onClick={onDiscard}>Yes, discard</Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" onClick={onBack}>Back to workout</Button>
            <Button variant="danger" onClick={() => setConfirm(true)}>Discard</Button>
          </div>
        )}
      </div>
    </div>
  );
}
