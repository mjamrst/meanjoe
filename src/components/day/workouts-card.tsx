"use client";
import Link from "next/link";
import { useState } from "react";
import { useRoutine } from "@/lib/data";
import type { DayActions } from "@/lib/day-actions";
import { formatTime, isoToLocalHHMM, localDateTimeToISO } from "@/lib/dates";
import { newId } from "@/lib/ids";
import type { WorkoutStatus } from "@/lib/rules";
import { WORKOUT_TYPES, type KbRoutine, type KbSnapshot, type Workout, type WorkoutType } from "@/lib/types";
import { Button, CheckIcon, cx, DumbbellIcon, Field, Input, PlusIcon, Segmented, Sheet, Textarea, Toggle, TrashIcon } from "../ui";
import { CategoryCard } from "./category-card";

const COLOR = "var(--c-workouts)";
const TYPE_LABEL: Record<WorkoutType, string> = { walk: "Walk", run: "Run", bike: "Bike", weights: "Weights", hybrid: "Hybrid" };

export function WorkoutsCard({ date, workouts, status, actions }: { date: string; workouts: Workout[]; status: WorkoutStatus; actions: DayActions }) {
  const [editing, setEditing] = useState<Workout | "new" | null>(null);
  const checks = [
    { ok: status.checks.twoLong, label: "Two 45-minute workouts" },
    { ok: status.checks.spaced, label: "Started 3+ hours apart" },
    { ok: status.checks.outdoor, label: "At least one outdoors" },
  ];
  return (
    <CategoryCard id="workouts" icon={<DumbbellIcon className="size-6" />} title="Workouts" color={COLOR} status={status} summary="Two-a-days in the books.">
      <ul className="grid gap-1.5">
        {checks.map((c) => (
          <li key={c.label} className={cx("flex items-center gap-2 text-sm", c.ok ? "" : "text-muted")}>
            <span className={cx("grid size-5 place-items-center rounded-full", c.ok ? "text-white" : "border border-border")} style={c.ok ? { background: COLOR } : undefined}>
              {c.ok && <CheckIcon className="size-3" />}
            </span>
            {c.label}
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-2">
        {workouts.map((w, i) => (
          <button key={w.id} type="button" onClick={() => setEditing(w)} className="flex min-h-16 items-center gap-3 rounded-2xl border border-border p-3 text-left transition active:scale-[0.99]">
            <span className="font-display grid size-10 place-items-center rounded-xl bg-surface-2 text-lg font-bold">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">
                {TYPE_LABEL[w.type]} · {w.duration_min} min
              </span>
              <span className="block truncate text-xs text-muted">
                {formatTime(w.started_at)} · {w.outdoor ? "Outdoors" : "Indoors"}
                {w.kb_snapshot ? ` · KB circuit, ${w.kb_snapshot.sets} sets` : ""}
                {w.notes ? ` · ${w.notes}` : ""}
              </span>
            </span>
            {w.duration_min < 45 && <span className="text-xs font-semibold text-danger">&lt;45</span>}
          </button>
        ))}
        <Button variant="secondary" size="lg" onClick={() => setEditing("new")}>
          <PlusIcon /> Log workout
        </Button>
      </div>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Log workout" : "Edit workout"}>
        {editing !== null && (
          <WorkoutForm
            key={editing === "new" ? "new" : editing.id}
            date={date}
            initial={editing === "new" ? null : editing}
            suggestOutdoor={!workouts.some((w) => w.outdoor)}
            onSave={async (w) => {
              await actions.saveWorkout(w);
              setEditing(null);
            }}
            onDelete={
              editing === "new"
                ? undefined
                : async () => {
                    await actions.deleteWorkout(editing.id);
                    setEditing(null);
                  }
            }
          />
        )}
      </Sheet>
    </CategoryCard>
  );
}

function snapshotFrom(r: KbRoutine | null | undefined): KbSnapshot {
  const sets = r?.sets ?? 3;
  return {
    sets,
    exercises: (r?.exercises ?? []).map((e) => ({ name: e.name, per_side: e.per_side, weight_lb: null, reps: Array.from({ length: sets }, () => e.reps) })),
  };
}

function nowHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function WorkoutForm({
  date,
  initial,
  suggestOutdoor,
  onSave,
  onDelete,
}: {
  date: string;
  initial: Workout | null;
  suggestOutdoor: boolean;
  onSave: (w: Omit<Workout, "day_id" | "user_id" | "created_at">) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const routine = useRoutine();
  const [type, setType] = useState<WorkoutType>(initial?.type ?? "walk");
  const [time, setTime] = useState(initial ? isoToLocalHHMM(initial.started_at) : nowHHMM());
  const [duration, setDuration] = useState(String(initial?.duration_min ?? 45));
  const [outdoor, setOutdoor] = useState(initial?.outdoor ?? suggestOutdoor);
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [kb, setKb] = useState<KbSnapshot | null>(initial?.kb_snapshot ?? null);
  const [circuit, setCircuit] = useState(initial?.kb_snapshot != null);
  const [busy, setBusy] = useState(false);
  const mins = Number(duration);
  const valid = Number.isInteger(mins) && mins >= 1 && mins <= 600 && /^\d\d:\d\d$/.test(time);

  const snapshot = type === "weights" && circuit ? (kb ?? snapshotFrom(routine.data)) : null;

  function chooseType(t: WorkoutType) {
    setType(t);
    if (!initial) setOutdoor(t === "walk" || t === "run");
  }

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid) return;
        setBusy(true);
        await onSave({
          id: initial?.id ?? newId(),
          type,
          started_at: localDateTimeToISO(date, time),
          duration_min: mins,
          outdoor,
          notes: notes.trim() || null,
          kb_snapshot: snapshot,
        });
        setBusy(false);
      }}
      className="flex flex-col gap-4"
    >
      <Segmented value={type} onChange={chooseType} options={WORKOUT_TYPES.map((t) => ({ value: t, label: TYPE_LABEL[t] }))} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start time">{(id) => <Input id={id} type="time" required value={time} onChange={(e) => setTime(e.target.value)} />}</Field>
        <Field label="Minutes" error={mins > 0 && mins < 45 ? "Under 45 won't count" : null}>
          {(id) => (
            <div className="flex gap-1">
              <Input id={id} type="number" inputMode="numeric" min={1} max={600} required value={duration} onChange={(e) => setDuration(e.target.value)} />
            </div>
          )}
        </Field>
      </div>
      <div className="flex gap-2">
        {[45, 60, 75].map((m) => (
          <button key={m} type="button" onClick={() => setDuration(String(m))} className={cx("min-h-10 flex-1 rounded-xl text-sm font-medium", mins === m ? "bg-gold text-on-gold" : "bg-surface-2")}>
            {m} min
          </button>
        ))}
      </div>
      <Toggle checked={outdoor} onChange={setOutdoor} label="Outdoors" sub="One of today's two has to be outside" color={COLOR} />

      {type === "weights" && (
        <Toggle checked={circuit} onChange={setCircuit} label="Kettlebell circuit" sub="Log sets, reps and weight from your routine" color={COLOR} />
      )}

      {snapshot && (
        <KettlebellLog
          snapshot={snapshot}
          loading={routine.isLoading}
          onChange={setKb}
          onReset={() => setKb(snapshotFrom(routine.data))}
        />
      )}

      <Field label="Notes">{(id) => <Textarea id={id} rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="How'd it go?" />}</Field>
      <Button type="submit" size="lg" loading={busy} disabled={!valid}>
        {initial ? "Save workout" : "Log it"}
      </Button>
      {onDelete && (
        <Button type="button" variant="danger" onClick={() => void onDelete()}>
          <TrashIcon className="size-4" /> Delete workout
        </Button>
      )}
    </form>
  );
}

function KettlebellLog({ snapshot, loading, onChange, onReset }: { snapshot: KbSnapshot; loading: boolean; onChange: (s: KbSnapshot) => void; onReset: () => void }) {
  if (loading) return <div className="h-24 animate-pulse rounded-2xl bg-surface-2" />;
  const setSets = (n: number) => {
    const sets = Math.max(1, Math.min(20, n));
    onChange({
      sets,
      exercises: snapshot.exercises.map((e) => ({ ...e, reps: Array.from({ length: sets }, (_, i) => e.reps[i] ?? e.reps[e.reps.length - 1] ?? 10) })),
    });
  };
  const patchEx = (i: number, patch: Partial<KbSnapshot["exercises"][number]>) =>
    onChange({ ...snapshot, exercises: snapshot.exercises.map((e, j) => (j === i ? { ...e, ...patch } : e)) });

  return (
    <div className="rounded-2xl border border-border p-3">
      <div className="mb-3 flex items-center justify-between">
        <p className="font-display uppercase tracking-wide">Circuit</p>
        <div className="flex items-center gap-2">
          <button type="button" className="grid size-9 place-items-center rounded-lg bg-surface-2 text-lg" onClick={() => setSets(snapshot.sets - 1)} aria-label="Fewer sets">
            −
          </button>
          <span className="w-14 text-center text-sm font-semibold">{snapshot.sets} sets</span>
          <button type="button" className="grid size-9 place-items-center rounded-lg bg-surface-2 text-lg" onClick={() => setSets(snapshot.sets + 1)} aria-label="More sets">
            +
          </button>
        </div>
      </div>
      {snapshot.exercises.length === 0 && (
        <p className="text-sm text-muted">
          Your routine is empty. <Link href="/settings#routine" className="underline">Add exercises</Link>.
        </p>
      )}
      <div className="flex flex-col gap-3">
        {snapshot.exercises.map((e, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">
                {e.name}
                {e.per_side && <span className="font-normal text-muted"> (per arm)</span>}
              </p>
              <label className="flex items-center gap-1 text-xs text-muted">
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  placeholder="lb"
                  value={e.weight_lb ?? ""}
                  onChange={(ev) => patchEx(i, { weight_lb: ev.target.value === "" ? null : Number(ev.target.value) })}
                  className="w-16 rounded-lg border border-border bg-surface px-2 py-1.5 text-right text-text"
                  aria-label={`${e.name} weight in pounds`}
                />
                lb
              </label>
            </div>
            <div className="flex gap-1.5">
              {e.reps.map((r, s) => (
                <input
                  key={s}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={r}
                  onChange={(ev) => patchEx(i, { reps: e.reps.map((x, k) => (k === s ? Number(ev.target.value) || 0 : x)) })}
                  className="min-h-10 w-full min-w-0 rounded-lg border border-border bg-surface-2 text-center text-text"
                  aria-label={`${e.name} set ${s + 1} reps`}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-between text-xs text-muted">
        <button type="button" onClick={onReset} className="min-h-9 underline-offset-4 hover:underline">
          Reset to routine
        </button>
        <Link href="/settings#routine" className="min-h-9 content-center underline-offset-4 hover:underline">
          Edit routine
        </Link>
      </div>
    </div>
  );
}
