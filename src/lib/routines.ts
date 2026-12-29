/** Routine logic: building a log, tidying it for saving, and exercise history. No rule or badge reads this. */
import { newId } from "./ids";
import type { CountUnit, KbSnapshot, Routine, RoutineExercise, RoutineLog, RoutineLogExercise } from "./types";

export const MAX_SETS = 20;
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const clampSets = (n: number) => Math.max(1, Math.min(MAX_SETS, n));

export function blankExercise(): RoutineExercise {
  return { id: newId(), name: "", sets: 3, count_as: "sets", target: "10 reps", weight: "", cue: "" };
}

export function blankRoutine(position: number): Routine {
  return {
    id: newId(), name: "", note: "", kind: "straight", rounds: 3, rest: "", round_rest_sec: null, weekday: null, position,
    exercises: [blankExercise()], archived_at: null, created_at: new Date().toISOString(),
  };
}

export function duplicateRoutine(r: Routine, position: number): Routine {
  return {
    ...r, id: newId(), name: `${r.name.slice(0, 73)} (copy)`, weekday: null, position, archived_at: null,
    created_at: new Date().toISOString(), exercises: r.exercises.map((e) => ({ ...e, id: newId() })),
  };
}

/** The whole row, minus fields the database owns. Upserts need every required column. */
export function routineRow(r: Routine): Record<string, unknown> {
  return {
    id: r.id, name: r.name, note: r.note, kind: r.kind, rounds: r.rounds, rest: r.rest, round_rest_sec: r.round_rest_sec ?? null, weekday: r.weekday,
    position: r.position, exercises: r.exercises, archived_at: r.archived_at, created_at: r.created_at,
  };
}

export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** The routine whose usual day this is, if any. */
export function routineForDay(active: Routine[], date: string): Routine | undefined {
  const day = weekdayOf(date);
  return active.find((r) => r.weekday === day);
}

// ---------------------------------------------------------------------------
// Reading numbers out of free-text targets
// ---------------------------------------------------------------------------
const COUNT = /^\s*(\d+)(?:\s*(?:–|-|to)\s*(\d+))?\s*([a-z]*)/i;

/** "30–45 seconds" is timed; "8–12 with 3 seconds down" is reps; "to failure" has nothing to suggest. */
export function countUnit(target: string): CountUnit | null {
  if (!target.trim()) return null;
  const word = COUNT.exec(target)?.[3].toLowerCase() ?? "";
  if (/^(s|sec|secs|second|seconds)$/.test(word)) return "sec";
  if (/^(m|min|mins|minute|minutes)$/.test(word)) return "min";
  return "reps";
}

/** A target with one number is a safe guess at what was done. A range isn't. */
export function suggestedCount(target: string): number | null {
  const m = COUNT.exec(target);
  return m && !m[2] ? Number(m[1]) : null;
}

/** The low and high numbers in a target: "30–45 seconds" is [30, 45], "10 reps" is [10, 10]. */
export function targetRange(target: string): [number, number] | null {
  const m = COUNT.exec(target);
  return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null;
}

export function countPlaceholder(target: string): string {
  const m = COUNT.exec(target);
  return m ? (m[2] ? `${m[1]}–${m[2]}` : m[1]) : "";
}

/** Only prefill a weight that says exactly one thing: not "20–25 lb" or "bodyweight, then two 20s". */
function suggestedWeight(target: string): string {
  return /^\s*(bodyweight|two \d+(\.\d+)?s|\d+(\.\d+)?( ?lbs?)?)\s*$/i.test(target) ? target.trim() : "";
}

/** Total pounds for the chart. "two 35s" is 70; "bodyweight" has no number. */
export function weightInPounds(text: string): number | null {
  const nums = (text.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  if (!nums.length) return null;
  const pair = /^\s*2\s*(?:x|×)\s*(\d+(?:\.\d+)?)/i.exec(text);
  if (pair) return Number(pair[1]) * 2;
  return Math.max(...nums) * (/\b(two|double|pair)\b/i.test(text) ? 2 : 1);
}

// ---------------------------------------------------------------------------
// Logging
// ---------------------------------------------------------------------------
export interface HistoryRow {
  id: string;
  started_at: string;
  kb_snapshot: KbSnapshot | null;
  routine_log: RoutineLog | null;
}

/** A fresh checklist. Weights start at what was used last time in this routine. */
export function buildLog(r: Routine, history: HistoryRow[] = []): RoutineLog {
  const past = history.filter((h) => h.routine_log?.routine_id === r.id).sort((a, b) => b.started_at.localeCompare(a.started_at));
  const lastWeight = (name: string) => {
    for (const h of past) {
      const e = h.routine_log!.exercises.find((x) => exerciseKey(x.name) === exerciseKey(name) && x.weight && x.sets.some((s) => s.done));
      if (e) return e.weight;
    }
    return "";
  };
  return {
    routine_id: r.id,
    routine_name: r.name,
    kind: r.kind,
    rest: r.rest,
    note: r.note,
    exercises: r.exercises.map((e) => ({
      name: e.name,
      count_as: r.kind === "circuit" ? "rounds" : e.count_as,
      target: e.target,
      target_weight: e.weight,
      cue: e.cue,
      weight: lastWeight(e.name) || suggestedWeight(e.weight),
      unit: countUnit(e.target),
      sets: Array.from({ length: r.kind === "circuit" ? r.rounds : e.sets }, () => ({ done: false, count: null })),
    })),
  };
}

/** Tick or untick one set. Ticking fills in a count from the set before it, or a single-number target. */
export function toggleSet(e: RoutineLogExercise, i: number): RoutineLogExercise {
  const done = !e.sets[i].done;
  const before = e.sets.slice(0, i).reverse().find((s) => s.done && s.count != null)?.count;
  const count = e.sets[i].count ?? (done && e.unit ? (before ?? suggestedCount(e.target)) : null);
  return { ...e, sets: e.sets.map((s, k) => (k === i ? { done, count } : s)) };
}

export function resizeSets(e: RoutineLogExercise, n: number): RoutineLogExercise {
  return { ...e, sets: Array.from({ length: clampSets(n) }, (_, i) => e.sets[i] ?? { done: false, count: null }) };
}

export function markAllDone(log: RoutineLog): RoutineLog {
  return { ...log, exercises: log.exercises.map((e) => e.sets.reduce((acc, s, i) => (s.done ? acc : toggleSet(acc, i)), e)) };
}

/** Skipped sets never carry a count, so the saved copy says only what was done. */
export function finalizeLog(log: RoutineLog): RoutineLog {
  return {
    ...log,
    exercises: log.exercises.map((e) => ({ ...e, weight: e.weight.trim(), sets: e.sets.map((s) => (s.done ? s : { done: false, count: null })) })),
  };
}

export function setTotals(log: RoutineLog): { done: number; total: number } {
  const all = log.exercises.flatMap((e) => e.sets);
  return { done: all.filter((s) => s.done).length, total: all.length };
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------
export interface ExerciseSession {
  key: string;
  at: string;
  source: string;
  weight: string;
  pounds: number | null;
  counts: number[];
  sets: number;
  unit: CountUnit | null;
}
export interface ExerciseHistory {
  key: string;
  name: string;
  sessions: ExerciseSession[]; // oldest first
}

export const exerciseKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/** One entry per exercise, most recently done first. Matches on the exercise's name, across routines. */
export function exerciseHistory(rows: HistoryRow[]): ExerciseHistory[] {
  const out = new Map<string, ExerciseHistory>();
  const add = (name: string, s: ExerciseSession) => {
    const key = exerciseKey(name);
    const h = out.get(key) ?? { key, name, sessions: [] };
    h.name = name.trim(); // newest spelling wins
    h.sessions.push(s);
    out.set(key, h);
  };
  for (const row of rows.slice().sort((a, b) => a.started_at.localeCompare(b.started_at))) {
    if (row.routine_log) {
      row.routine_log.exercises.forEach((e, i) => {
        const done = e.sets.filter((s) => s.done);
        if (!done.length) return;
        add(e.name, {
          key: `${row.id}-${i}`, at: row.started_at, source: row.routine_log!.routine_name, weight: e.weight, pounds: weightInPounds(e.weight),
          counts: done.flatMap((s) => (s.count == null ? [] : [s.count])), sets: done.length, unit: e.unit,
        });
      });
    } else if (row.kb_snapshot) {
      row.kb_snapshot.exercises.forEach((e, i) => {
        // The old form saved 0 for "no weight".
        const lb = e.weight_lb || null;
        add(e.name, {
          key: `${row.id}-${i}`, at: row.started_at, source: "Original circuit", weight: lb ? `${lb} lb` : "", pounds: lb,
          counts: e.reps, sets: e.reps.length, unit: "reps",
        });
      });
    }
  }
  return [...out.values()].sort((a, b) => b.sessions.at(-1)!.at.localeCompare(a.sessions.at(-1)!.at));
}
