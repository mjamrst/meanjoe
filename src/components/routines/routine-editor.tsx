"use client";
import { useState } from "react";
import { blankExercise, WEEKDAYS } from "@/lib/routines";
import { DEFAULT_ROUND_REST } from "@/lib/workout-mode";
import type { Routine, RoutineExercise } from "@/lib/types";
import { ArrowDownIcon, ArrowUpIcon, Button, Card, cx, Field, Input, PlusIcon, Segmented, Textarea, TrashIcon } from "../ui";
import { Stepper } from "./stepper";
import { SecondsInput, TimingFields } from "./timing-fields";

export function RoutineEditor({ initial, isNew, onSave, onDelete, onClose }: { initial: Routine; isNew: boolean; onSave: (r: Routine) => Promise<void>; onDelete: () => Promise<void>; onClose: () => void }) {
  const [draft, setDraft] = useState(initial);
  const [confirm, setConfirm] = useState<"leave" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const circuit = draft.kind === "circuit";
  const set = (p: Partial<Routine>) => setDraft((d) => ({ ...d, ...p }));
  const patch = (i: number, p: Partial<RoutineExercise>) => set({ exercises: draft.exercises.map((e, j) => (j === i ? { ...e, ...p } : e)) });
  const move = (i: number, d: -1 | 1) => {
    const ex = draft.exercises.slice();
    [ex[i], ex[i + d]] = [ex[i + d], ex[i]];
    set({ exercises: ex });
  };

  async function save() {
    setBusy(true);
    const exercises = draft.exercises
      .filter((e) => e.name.trim())
      .map((e) => ({ ...e, name: e.name.trim(), target: e.target.trim(), weight: e.weight.trim(), cue: e.cue.trim() }));
    await onSave({ ...draft, name: draft.name.trim(), note: draft.note.trim(), rest: draft.rest.trim(), exercises });
  }

  return (
    <div className="flex flex-col gap-4 pt-6">
      <div>
        <button type="button" onClick={() => (dirty ? setConfirm("leave") : onClose())} className="min-h-9 text-sm text-muted">‹ Routines</button>
        <h1 className="font-display text-3xl uppercase">{isNew ? "New routine" : "Edit routine"}</h1>
      </div>
      {confirm === "leave" && (
        <div className="rounded-2xl bg-danger/10 p-3 text-sm" role="alert">
          <p className="font-semibold">Leave without saving your changes?</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" className="min-h-11" variant="danger" onClick={onClose}>Discard changes</Button>
            <Button size="sm" className="min-h-11" variant="secondary" onClick={() => setConfirm(null)}>Keep editing</Button>
          </div>
        </div>
      )}

      <Card className="flex flex-col gap-4 p-4">
        <Field label="Name">{(id) => <Input id={id} maxLength={80} value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Push Day" />}</Field>
        <Segmented value={draft.kind} onChange={(kind) => set({ kind })} options={[{ value: "straight", label: "Straight sets" }, { value: "circuit", label: "Circuit" }]} />
        <p className="-mt-2 text-xs text-muted">{circuit ? "Every exercise once, then repeat for each round." : "Finish each exercise's sets before the next one."}</p>
        {circuit && (
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Rounds</span>
            <Stepper value={draft.rounds} label="rounds" onChange={(rounds) => set({ rounds })} />
          </div>
        )}
        {circuit && (
          <Field label="Timer: rest between rounds (seconds)" hint="Used by Workout Mode">
            {(id) => <SecondsInput id={id} value={draft.round_rest_sec} placeholder={String(DEFAULT_ROUND_REST)} onChange={(round_rest_sec) => set({ round_rest_sec })} />}
          </Field>
        )}
        <Field label="Rest note" hint="A reminder shown on the checklist">{(id) => <Input id={id} maxLength={120} value={draft.rest} onChange={(e) => set({ rest: e.target.value })} placeholder={circuit ? "75–90 sec" : "45–75 sec"} />}</Field>
        <div role="group" aria-label="Usual day">
          <p className="mb-1.5 text-sm font-medium">Usual day <span className="font-normal text-muted">(optional)</span></p>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((d, i) => (
              <button key={d} type="button" aria-label={d} aria-pressed={draft.weekday === i} onClick={() => set({ weekday: draft.weekday === i ? null : i })} className={cx("min-h-11 rounded-xl text-xs font-semibold transition active:scale-95", draft.weekday === i ? "bg-gold text-on-gold" : "bg-surface-2 text-muted")}>
                {d.slice(0, 3)}
              </button>
            ))}
          </div>
        </div>
        <Field label="Note">{(id) => <Textarea id={id} rows={3} maxLength={1000} value={draft.note} onChange={(e) => set({ note: e.target.value })} placeholder="Warm-up, reminders…" />}</Field>
      </Card>

      <h2 className="font-display text-lg uppercase tracking-wide text-muted">Exercises</h2>
      <ol className="flex flex-col gap-3">
        {draft.exercises.map((e, i) => (
          <li key={e.id}>
            <Card className="flex flex-col gap-3 p-4">
              <Field label={`Exercise ${i + 1}`}>{(id) => <Input id={id} maxLength={80} value={e.name} onChange={(ev) => patch(i, { name: ev.target.value })} placeholder="Goblet squat" />}</Field>
              {!circuit && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Stepper value={e.sets} label={e.count_as} onChange={(sets) => patch(i, { sets })} />
                  <div className="w-36">
                    <Segmented value={e.count_as} onChange={(count_as) => patch(i, { count_as })} options={[{ value: "sets", label: "Sets" }, { value: "rounds", label: "Rounds" }]} />
                  </div>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Target">{(id) => <Input id={id} maxLength={80} value={e.target} onChange={(ev) => patch(i, { target: ev.target.value })} placeholder="8–10 per side" />}</Field>
                <Field label="Weight">{(id) => <Input id={id} maxLength={80} value={e.weight} onChange={(ev) => patch(i, { weight: ev.target.value })} placeholder="35 lb" />}</Field>
              </div>
              <Field label="Cue">{(id) => <Input id={id} maxLength={200} value={e.cue} onChange={(ev) => patch(i, { cue: ev.target.value })} placeholder="Optional reminder" />}</Field>
              <TimingFields exercise={e} kind={draft.kind} onChange={(p) => patch(i, p)} />
              <div className="flex justify-end gap-1">
                <Button size="sm" className="min-h-11" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move exercise ${i + 1} up`}><ArrowUpIcon className="size-4" /></Button>
                <Button size="sm" className="min-h-11" variant="ghost" disabled={i === draft.exercises.length - 1} onClick={() => move(i, 1)} aria-label={`Move exercise ${i + 1} down`}><ArrowDownIcon className="size-4" /></Button>
                <Button size="sm" className="min-h-11" variant="danger" onClick={() => set({ exercises: draft.exercises.filter((_, j) => j !== i) })} aria-label={`Remove exercise ${i + 1}`}><TrashIcon className="size-4" /></Button>
              </div>
            </Card>
          </li>
        ))}
      </ol>
      {draft.exercises.length < 40 && (
        <Button variant="secondary" onClick={() => set({ exercises: [...draft.exercises, blankExercise()] })}>
          <PlusIcon /> Add exercise
        </Button>
      )}

      <div className="sticky bottom-20 z-10 rounded-2xl bg-bg/90 py-2 backdrop-blur">
        <Button size="lg" className="w-full" loading={busy} disabled={!draft.name.trim() || (!dirty && !isNew)} onClick={() => void save()}>
          {!draft.name.trim() ? "Name it to save" : "Save routine"}
        </Button>
      </div>
      {!isNew &&
        (confirm === "delete" ? (
          <div className="rounded-2xl bg-danger/10 p-3 text-sm" role="alert">
            <p className="font-semibold">Delete &ldquo;{initial.name}&rdquo; for good?</p>
            <p className="text-muted">Workouts you logged with it stay. To hide it instead, archive it.</p>
            <div className="mt-2 flex gap-2">
              <Button size="sm" className="min-h-11" variant="danger" onClick={() => void onDelete()}>Yes, delete</Button>
              <Button size="sm" className="min-h-11" variant="secondary" onClick={() => setConfirm(null)}>Keep it</Button>
            </div>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirm("delete")}><TrashIcon className="size-4" /> Delete routine</Button>
        ))}
    </div>
  );
}
