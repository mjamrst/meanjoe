"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth, useExerciseLogs, useRoutines } from "@/lib/data";
import type { DayActions } from "@/lib/day-actions";
import { formatTime, isoToLocalHHMM, localDateTimeToISO, todayIn } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { buildLog, finalizeLog, routineForDay, setTotals } from "@/lib/routines";
import type { WorkoutStatus } from "@/lib/rules";
import { clearDraft, loadDraft, saveDraft } from "@/lib/workout-draft";
import { WORKOUT_TYPES, type KbSnapshot, type Routine, type RoutineLog, type Workout, type WorkoutType } from "@/lib/types";
import { Button, CheckIcon, cx, DumbbellIcon, Field, Input, PlusIcon, Segmented, Sheet, Textarea, Toggle, TrashIcon } from "../ui";
import { RoutineChecklist } from "../routines/routine-checklist";
import { useWorkoutHost } from "../workout/workout-host";
import { CategoryCard } from "./category-card";

const COLOR = "var(--c-workouts)";
const TYPE_LABEL: Record<WorkoutType, string> = { walk: "Walk", run: "Run", bike: "Bike", weights: "Weights", hybrid: "Hybrid" };

export function WorkoutsCard({ date, workouts, status, actions }: { date: string; workouts: Workout[]; status: WorkoutStatus; actions: DayActions }) {
  const [editing, setEditing] = useState<Workout | "new" | null>(null);
  const host = useWorkoutHost();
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
                {w.routine_log ? ` · ${routineSummary(w.routine_log)}` : ""}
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
            onStart={
              // The timer logs what's happening now, so it's only offered on today.
              editing === "new" && date === todayIn()
                ? async (routine, outdoor) => {
                    const day = await actions.dayRef();
                    setEditing(null);
                    host.setUp({ routine, outdoor, day });
                  }
                : undefined
            }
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

function routineSummary(log: RoutineLog) {
  const { done, total } = setTotals(log);
  return `${log.routine_name}, ${done}/${total} sets`;
}

function nowHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function WorkoutForm({
  date,
  initial,
  suggestOutdoor,
  onStart,
  onSave,
  onDelete,
}: {
  date: string;
  initial: Workout | null;
  suggestOutdoor: boolean;
  onStart?: (r: Routine, outdoor: boolean) => Promise<void>;
  onSave: (w: Omit<Workout, "day_id" | "user_id" | "created_at">) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const { user } = useAuth();
  const routines = useRoutines();
  const logs = useExerciseLogs();
  // A half-ticked checklist survives closing the sheet or the phone dropping the app.
  const [draft, setDraft] = useState(() => (initial ? null : loadDraft(user?.id, date)));
  const [type, setType] = useState<WorkoutType>(initial?.type ?? draft?.type ?? "walk");
  const [time, setTime] = useState(initial ? isoToLocalHHMM(initial.started_at) : (draft?.time ?? nowHHMM()));
  const [duration, setDuration] = useState(String(initial?.duration_min ?? draft?.duration ?? 45));
  const [outdoor, setOutdoor] = useState(initial?.outdoor ?? draft?.outdoor ?? suggestOutdoor);
  const [notes, setNotes] = useState(initial?.notes ?? draft?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const mins = Number(duration);
  const valid = Number.isInteger(mins) && mins >= 1 && mins <= 600 && /^\d\d:\d\d$/.test(time);

  // Workouts logged before routines keep their original format and editor.
  const [kb, setKb] = useState<KbSnapshot | null>(initial?.kb_snapshot ?? null);
  const legacy = initial?.kb_snapshot != null;

  const active = routines.data?.filter((r) => !r.archived_at) ?? [];
  const todays = routineForDay(active, date);
  const [useRoutineChoice, setUseRoutine] = useState<boolean | null>(initial ? legacy || !!initial.routine_log : draft ? true : null);
  // On a routine's usual day, picking Weights opens it straight away.
  const routineOn = type === "weights" && (useRoutineChoice ?? !!todays);
  const [pickedId, setPickedId] = useState<string | null>(draft?.routineId ?? null);
  const picked = active.find((r) => r.id === pickedId) ?? todays ?? active[0];
  // One checklist per routine, so switching and switching back loses nothing.
  const [checklists, setChecklists] = useState<Record<string, RoutineLog>>(draft?.logs ?? {});
  const [savedLog, setSavedLog] = useState<RoutineLog | null>(initial?.routine_log ?? null);
  const log = !routineOn || legacy ? null : (savedLog ?? (picked ? (checklists[picked.id] ?? buildLog(picked, logs.data)) : null));

  const isNew = !initial;
  const pickedKey = picked?.id;
  useEffect(() => {
    if (!isNew || !routineOn || !pickedKey || !Object.keys(checklists).length) return;
    saveDraft(user?.id, date, { type, time, duration, outdoor, notes, routineId: pickedKey, logs: checklists });
  }, [isNew, routineOn, pickedKey, checklists, user?.id, date, type, time, duration, outdoor, notes]);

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
          kb_snapshot: legacy && routineOn ? kb : null,
          routine_log: log && finalizeLog(log),
        });
        if (isNew && log) clearDraft(user?.id, date);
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
        <Toggle checked={routineOn} onChange={setUseRoutine} label={legacy ? "Kettlebell circuit" : "Kettlebell routine"} sub={legacy ? "What you logged that day" : "Check off sets, reps and weight from your routine"} color={COLOR} />
      )}

      {routineOn && legacy && kb && <KettlebellLog snapshot={kb} onChange={setKb} />}

      {routineOn && !legacy && !savedLog && (
        <div>
          {draft && (
            <p className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-gold/15 px-3 text-sm">
              Picked up where you left off.
              <button
                type="button"
                className="min-h-11 font-semibold underline-offset-4 hover:underline"
                onClick={() => {
                  clearDraft(user?.id, date);
                  setDraft(null);
                  setChecklists({});
                  setTime(nowHHMM());
                }}
              >
                Start over
              </button>
            </p>
          )}
          {routines.isLoading && <div className="h-24 animate-pulse rounded-2xl bg-surface-2" />}
          {routines.error && !routines.data && <p className="text-sm text-danger">Couldn&apos;t load your routines. Check your connection.</p>}
          {routines.data && active.length === 0 && (
            <p className="text-sm text-muted">
              No routines yet. <Link href="/routines" className="underline">Create one</Link>.
            </p>
          )}
          {active.length > 1 && (
            <div role="radiogroup" aria-label="Routine" className="flex flex-wrap gap-2">
              {active.map((r) => (
                <button key={r.id} type="button" role="radio" aria-checked={r.id === pickedKey} onClick={() => setPickedId(r.id)} className={cx("min-h-11 rounded-xl px-3 text-sm font-semibold transition active:scale-95", r.id === pickedKey ? "bg-gold text-on-gold" : "bg-surface-2")}>
                  {r.name}
                  {r.id === todays?.id && <span className="font-normal opacity-80"> · usual day</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {onStart && picked && log && !savedLog && picked.exercises.length > 0 && (
        <div className="text-center">
          <Button type="button" size="lg" className="min-h-16 w-full text-lg" onClick={() => void onStart(picked, outdoor)}>Start workout</Button>
          <p className="mt-1 text-xs text-muted">Guided timer. Or check off the boxes yourself below.</p>
        </div>
      )}
      {log && (
        <RoutineChecklist
          log={log}
          onChange={(l) => (savedLog ? setSavedLog(l) : setChecklists((c) => ({ ...c, [l.routine_id]: l })))}
        />
      )}
      {log && !savedLog && (
        <Link href="/routines" className="-mt-2 min-h-11 content-center text-center text-sm text-muted underline-offset-4 hover:underline">
          Edit routines
        </Link>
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

/** Editor for workouts logged before routines existed. */
function KettlebellLog({ snapshot, onChange }: { snapshot: KbSnapshot; onChange: (s: KbSnapshot) => void }) {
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
    </div>
  );
}
