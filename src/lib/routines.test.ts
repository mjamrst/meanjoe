import { describe, expect, it } from "vitest";
import { buildLog, countUnit, duplicateRoutine, exerciseHistory, finalizeLog, markAllDone, resizeSets, routineForDay, setTotals, suggestedCount, toggleSet, weightInPounds, type HistoryRow } from "./routines";
import type { Routine } from "./types";

const ex = (name: string, target: string, weight = "", sets = 3) => ({ id: name, name, sets, count_as: "sets" as const, target, weight, cue: "" });
const routine = (p: Partial<Routine> = {}): Routine => ({
  id: "r1", name: "Push Day", note: "", kind: "straight", rounds: 4, rest: "", weekday: 1, position: 0, archived_at: null, created_at: "",
  exercises: [ex("Press", "6–8 per side", "35 lb", 4), ex("Extension", "12", "20–25 lb", 2), ex("Plank", "30–45 seconds")], ...p,
});

describe("reading targets", () => {
  it("tells timed holds from reps", () => {
    expect(["30–45 seconds", "30 seconds per side", "8–12 with 3 seconds down", "10 reps, one set each minute", "2 min", ""].map(countUnit)).toEqual(["sec", "sec", "reps", "reps", "min", null]);
  });
  it("only suggests a count when there's one number", () => {
    expect(["10 reps, one set each minute", "8 per side", "6–8 per side", "to failure"].map(suggestedCount)).toEqual([10, 8, null, null]);
  });
  it("reads pounds", () => {
    expect(["35 lb", "two 35s", "2 x 20", "bodyweight", ""].map(weightInPounds)).toEqual([35, 70, 40, null, null]);
  });
});

describe("logging", () => {
  it("uses each exercise's sets, or the circuit's rounds", () => {
    expect(buildLog(routine()).exercises.map((e) => e.sets.length)).toEqual([4, 2, 3]);
    expect(buildLog(routine({ kind: "circuit" })).exercises.map((e) => e.sets.length)).toEqual([4, 4, 4]);
  });
  it("prefills only an exact target weight, then last time's weight", () => {
    const log = buildLog(routine());
    expect(log.exercises.map((e) => e.weight)).toEqual(["35 lb", "", ""]);
    const used = { ...log, exercises: log.exercises.map((e, i) => (i ? e : toggleSet({ ...e, weight: "40 lb" }, 0))) };
    expect(buildLog(routine(), [{ id: "w", started_at: "2026-12-01", kb_snapshot: null, routine_log: used }]).exercises[0].weight).toBe("40 lb");
  });
  it("carries the previous set's count forward and drops counts on skipped sets", () => {
    let e = buildLog(routine()).exercises[0];
    e = toggleSet(e, 0);
    expect(e.sets[0]).toEqual({ done: true, count: null });
    e = { ...e, sets: e.sets.map((s, i) => (i ? s : { done: true, count: 7 })) };
    e = toggleSet(e, 1);
    expect(e.sets[1]).toEqual({ done: true, count: 7 });
    e = toggleSet(e, 1);
    expect(finalizeLog({ ...buildLog(routine()), exercises: [e] }).exercises[0].sets[1]).toEqual({ done: false, count: null });
    expect(resizeSets(e, 99).sets).toHaveLength(20);
  });
  it("is a copy: editing the routine later doesn't change it", () => {
    const r = routine();
    const log = finalizeLog(markAllDone(buildLog(r)));
    const saved = JSON.stringify(log);
    r.name = "Changed";
    r.exercises[0].name = "Changed";
    r.exercises.pop();
    expect(JSON.stringify(log)).toBe(saved);
    expect(setTotals(log)).toEqual({ done: 9, total: 9 });
  });
  it("picks the routine for the weekday", () => {
    expect(routineForDay([routine()], "2026-12-28")?.id).toBe("r1"); // a Monday
    expect(routineForDay([routine()], "2026-12-29")).toBeUndefined();
    expect(duplicateRoutine(routine(), 5)).toMatchObject({ name: "Push Day (copy)", weekday: null, position: 5 });
  });
});

it("history merges old and new logs by name and ignores skipped exercises", () => {
  const log = buildLog(routine());
  log.exercises[0] = toggleSet({ ...log.exercises[0], name: "kettlebell  row" }, 0);
  const rows: HistoryRow[] = [
    { id: "b", started_at: "2026-12-20", kb_snapshot: null, routine_log: log },
    { id: "a", started_at: "2026-12-02", routine_log: null, kb_snapshot: { sets: 2, exercises: [{ name: "Kettlebell Row", per_side: true, weight_lb: 28, reps: [10, 9] }, { name: "Push-ups", per_side: false, weight_lb: 0, reps: [10] }] } },
  ];
  const h = exerciseHistory(rows);
  expect(h.map((x) => x.key)).toEqual(["kettlebell row", "push-ups"]);
  expect(h[0].sessions.map((s) => s.pounds)).toEqual([28, 35]);
  expect(h[1].sessions[0].weight).toBe("");
});
