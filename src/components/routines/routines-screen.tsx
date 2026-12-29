"use client";
import Link from "next/link";
import { useState } from "react";
import { routinesKey, useRoutines, useWrite } from "@/lib/data";
import { blankRoutine, duplicateRoutine, routineRow, WEEKDAYS } from "@/lib/routines";
import type { Routine } from "@/lib/types";
import { ArrowDownIcon, ArrowUpIcon, Button, Card, Chip, EmptyState, ErrorState, LoadingScreen, PlusIcon, Segmented } from "../ui";
import { ExerciseProgress } from "./exercise-progress";
import { RoutineEditor } from "./routine-editor";

export function RoutinesScreen() {
  const [tab, setTab] = useState<"routines" | "progress">("routines");
  const [editing, setEditing] = useState<{ routine: Routine; isNew: boolean } | null>(null);
  const routines = useRoutines();
  const write = useWrite();

  const save = (rows: Routine[]) => write(rows.map((r) => ({ op: { kind: "upsert", table: "routines", row: routineRow(r) }, cacheKey: routinesKey })));

  if (editing)
    return (
      <RoutineEditor
        key={editing.routine.id}
        initial={editing.routine}
        isNew={editing.isNew}
        onClose={() => setEditing(null)}
        onSave={async (r) => {
          await save([r]);
          setEditing(null);
        }}
        onDelete={async () => {
          await write([{ op: { kind: "delete", table: "routines", match: { id: editing.routine.id } }, cacheKey: routinesKey }]);
          setEditing(null);
        }}
      />
    );

  const all = routines.data ?? [];
  const active = all.filter((r) => !r.archived_at);
  const archived = all.filter((r) => r.archived_at);
  const nextPosition = Math.max(-1, ...all.map((r) => r.position)) + 1;

  function move(i: number, d: -1 | 1) {
    const order = active.slice();
    [order[i], order[i + d]] = [order[i + d], order[i]];
    void save(order.map((r, position) => ({ ...r, position })).filter((r) => active.find((a) => a.id === r.id)!.position !== r.position));
  }

  return (
    <div className="flex flex-col gap-4 pt-6">
      <div>
        <Link href="/settings" className="inline-flex min-h-9 items-center text-sm text-muted">‹ Playbook</Link>
        <h1 className="font-display text-3xl uppercase">Routines</h1>
      </div>
      <Segmented value={tab} onChange={setTab} options={[{ value: "routines", label: "My routines" }, { value: "progress", label: "Progress" }]} />

      {tab === "progress" ? (
        <ExerciseProgress />
      ) : routines.error && !routines.data ? (
        <ErrorState message={routines.error.message} onRetry={() => void routines.refetch()} />
      ) : !routines.data ? (
        <LoadingScreen />
      ) : (
        <>
          <p className="text-xs text-muted">Only you can see these. Changes apply to future workouts. Logged workouts keep exactly what you did.</p>
          {active.length === 0 && <EmptyState title="No plays drawn up yet" message="Add a routine and it shows up when you log Weights." />}
          <ul className="flex flex-col gap-3">
            {active.map((r, i) => (
              <li key={r.id}>
                <Card className="p-4">
                  <button type="button" onClick={() => setEditing({ routine: r, isNew: false })} className="block w-full text-left" aria-label={`Edit ${r.name}`}>
                    <span className="flex items-start justify-between gap-2">
                      <span className="font-display text-xl uppercase leading-tight">{r.name}</span>
                      {r.weekday != null && <Chip tone="gold">{WEEKDAYS[r.weekday]}</Chip>}
                    </span>
                    <span className="mt-0.5 block text-sm text-muted">{describe(r)}</span>
                  </button>
                  <div className="mt-2 flex items-center gap-1">
                    <Button size="sm" variant="secondary" className="min-h-11" onClick={() => setEditing({ routine: r, isNew: false })}>Edit</Button>
                    <Button size="sm" variant="ghost" className="min-h-11" onClick={() => void save([duplicateRoutine(r, nextPosition)])}>Duplicate</Button>
                    <Button size="sm" variant="ghost" className="min-h-11" onClick={() => void save([{ ...r, archived_at: new Date().toISOString() }])}>Archive</Button>
                    <span className="flex-1" />
                    <Button size="sm" variant="ghost" className="min-h-11 px-2" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${r.name} up`}><ArrowUpIcon className="size-4" /></Button>
                    <Button size="sm" variant="ghost" className="min-h-11 px-2" disabled={i === active.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${r.name} down`}><ArrowDownIcon className="size-4" /></Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          <Button size="lg" onClick={() => setEditing({ routine: blankRoutine(nextPosition), isNew: true })}>
            <PlusIcon /> New routine
          </Button>
          {archived.length > 0 && (
            <details>
              <summary className="min-h-11 cursor-pointer content-center text-sm text-muted">Archived ({archived.length})</summary>
              <ul className="mt-1 flex flex-col gap-2">
                {archived.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 rounded-2xl bg-surface p-3">
                    <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
                    <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setEditing({ routine: r, isNew: false })}>Open</Button>
                    <Button size="sm" variant="secondary" className="min-h-11" onClick={() => void save([{ ...r, archived_at: null }])}>Bring back</Button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}

function describe(r: Routine) {
  const n = r.exercises.length;
  const moves = `${n} exercise${n === 1 ? "" : "s"}`;
  return r.kind === "circuit" ? `Circuit · ${r.rounds} round${r.rounds === 1 ? "" : "s"} · ${moves}` : `Straight sets · ${moves}`;
}
