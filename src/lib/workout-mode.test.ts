import { describe, expect, it } from "vitest";
import type { Routine, RoutineExercise } from "./types";
import { addRest, advance, back, buildSteps, endEarly, mainAction, pause, reopen, resume, skipSet, startSession, stepSeconds, timingOf, undoEnd, workoutMs, type Step, type WorkoutSession } from "./workout-mode";

const ex = (name: string, sets: number, target: string, p: Partial<RoutineExercise> = {}): RoutineExercise => ({ id: name, name, sets, count_as: "sets", target, weight: "", cue: "", ...p });
const routine = (exercises: RoutineExercise[], p: Partial<Routine> = {}): Routine => ({ id: "r", name: "R", note: "", kind: "straight", rounds: 2, rest: "", weekday: null, position: 0, archived_at: null, created_at: "", exercises, ...p });
const T = 1_000_000;
const begin = (r: Routine, warmup = false) => ({ steps: buildSteps(r, warmup), s: startSession({ id: "w", day: { id: "d", challenge_id: "c", date: "2026-12-29", day_number: 1 }, routine: r, outdoor: false, warmup }, [], T) });
const brief = (steps: Step[]) => steps.map((s) => (s.kind === "warmup" ? "warm" : s.kind === "rest" ? `rest${s.sec}` : `${s.ex}.${s.set}${s.kind === "hold" ? `h${s.side ?? ""}` : s.kind === "emom" ? "m" : ""}`)).join(" ");
const sec = (n: number) => T + n * 1000;

describe("timing defaults", () => {
  it("reads blanks from the target, and settings win", () => {
    expect(timingOf(ex("a", 3, "30–45 seconds"), "straight")).toMatchObject({ timed: true, min: 30, max: 45, perSide: false, rest: 60 });
    expect(timingOf(ex("a", 3, "20 seconds per side"), "straight")).toMatchObject({ timed: true, min: 20, max: 20, perSide: true });
    expect(timingOf(ex("a", 3, "1–2 min"), "straight")).toMatchObject({ timed: true, min: 60, max: 120 });
    expect(timingOf(ex("a", 3, "8–12 with 3 seconds down"), "circuit")).toMatchObject({ timed: false, rest: 0 });
    expect(timingOf(ex("a", 3, "30 seconds", { timed: false, rest_sec: 0 }), "straight")).toMatchObject({ timed: false, rest: 0 });
    expect(timingOf(ex("a", 3, "hold", { timed: true, hold_min: 50, hold_max: 40 }), "straight")).toMatchObject({ min: 40, max: 40 });
  });
});

describe("step order", () => {
  it("straight sets rest after every set but the last", () => {
    expect(brief(buildSteps(routine([ex("a", 2, "8"), ex("b", 1, "8")]), true))).toBe("warm 0.0 rest60 0.1 rest60 1.0");
  });
  it("groups alternate, resting only after the round", () => {
    const r = routine([ex("bug", 2, "8", { group: "A" }), ex("plank", 2, "30 seconds", { group: "A", rest_sec: 45 }), ex("c", 1, "5")]);
    expect(brief(buildSteps(r, false))).toBe("0.0 1.0h rest45 0.1 1.1h rest45 2.0");
  });
  it("uneven groups keep going with whoever has sets left", () => {
    expect(brief(buildSteps(routine([ex("a", 1, "8", { group: "A" }), ex("b", 2, "8", { group: "A" })]), false))).toBe("0.0 1.0 rest60 1.1");
  });
  it("circuits rest between rounds only", () => {
    expect(brief(buildSteps(routine([ex("a", 9, "8", { group: "A", emom: true }), ex("b", 9, "8")], { kind: "circuit" }), false))).toBe("0.0 1.0 rest80 0.1 1.1");
    expect(brief(buildSteps(routine([ex("a", 9, "8")], { kind: "circuit", round_rest_sec: 0 }), false))).toBe("0.0 0.1");
  });
  it("every-minute sets have no added rest", () => {
    expect(brief(buildSteps(routine([ex("s", 3, "10", { emom: true }), ex("b", 1, "8")]), false))).toBe("0.0m 0.1m 0.2m 1.0");
  });
  it("copes with an empty routine", () => expect(buildSteps(routine([]), false)).toEqual([]));
});

describe("running", () => {
  it("rest starts on the tap, ends by the clock, and +15 extends it", () => {
    const { steps, s: s0 } = begin(routine([ex("a", 2, "10 reps")]));
    let s = s0;
    s = mainAction(s, steps, sec(20));
    expect(s.log.exercises[0].sets[0]).toEqual({ done: true, count: 10 });
    s = addRest(s);
    expect(advance(s, steps, sec(20), sec(94)).session.i).toBe(1);
    const r = advance(s, steps, sec(94), sec(95));
    expect(r.session.i).toBe(2);
    expect(r.signals).toEqual(["rest_over"]);
  });
  it("a hold signals go, minimum and done, and records its seconds", () => {
    const { steps, s: s0 } = begin(routine([ex("p", 1, "30–45 seconds"), ex("b", 1, "8")]));
    let s = s0;
    const heard: string[] = [];
    for (let t = 0; t < 500; t++) {
      const r = advance(s, steps, sec(t / 10), sec((t + 1) / 10));
      r.signals.forEach((x) => heard.push(`${x}@${((t + 1) / 10).toFixed(0)}`));
      s = r.session;
    }
    expect(heard).toEqual(["tick@0", "tick@1", "tick@2", "go@3", "min@33", "done@48"]);
    expect(s.log.exercises[0].sets[0]).toEqual({ done: true, count: 45 });
  });
  it("per side runs twice with a switch cue and records the shorter side", () => {
    const { steps, s: s0 } = begin(routine([ex("p", 1, "20–30 sec per side")]));
    let s = s0;
    let r = advance(s, steps, sec(32), sec(33));
    expect(r.signals).toEqual(["switch"]);
    s = r.session;
    expect(stepSeconds(s, sec(33))).toBe(0);
    expect(mainAction(s, steps, sec(36))).toBe(s); // still switching
    s = mainAction(s, steps, sec(33 + 5 + 22.6));
    expect(s.finishedAt).not.toBeNull();
    expect(s.log.exercises[0].sets[0].count).toBe(22);
    r = advance(s, steps, sec(61), sec(90));
    expect(r.signals).toEqual([]);
  });
  it("minutes stay on the minute after the phone was locked, and missed ones aren't ticked", () => {
    const { steps, s: s0 } = begin(routine([ex("s", 6, "10 reps", { emom: true })]));
    let s = s0;
    s = mainAction(s, steps, sec(20));
    s = advance(s, steps, sec(21), sec(3 + 60 * 3 + 7)).session;
    expect(s.i).toBe(3);
    expect(stepSeconds(s, sec(190))).toBe(7);
    expect(s.log.exercises[0].sets.map((x) => x.done)).toEqual([true, false, false, false, false, false]);
    expect(back(mainAction(s, steps, sec(191)), steps, sec(192))).toMatchObject({ i: 3, stepAt: s.stepAt }); // un-tick only
  });
  it("a hold that came up while the phone was locked starts fresh", () => {
    const { steps, s: s0 } = begin(routine([ex("a", 1, "8"), ex("p", 1, "30 sec")]));
    let s = s0;
    s = mainAction(s, steps, T);
    const r = advance(s, steps, sec(1), sec(300));
    expect(r.session).toMatchObject({ i: 2, stepAt: sec(300), finishedAt: null });
  });
  it("pausing stops both the step and the total", () => {
    const { steps, s: s0 } = begin(routine([ex("a", 2, "8")]));
    let s = s0;
    s = pause(mainAction(s, steps, sec(10)), sec(30));
    expect(advance(s, steps, sec(30), sec(500)).session.i).toBe(1);
    expect(workoutMs(s, sec(500))).toBe(30_000);
    s = resume(s, sec(500));
    expect(stepSeconds(s, sec(501))).toBe(21);
    expect(workoutMs(s, sec(501))).toBe(31_000);
  });
  it("back undoes a mis-tap, even the last one", () => {
    const { steps, s: s0 } = begin(routine([ex("a", 1, "8")]));
    let s = s0;
    s = mainAction(s, steps, sec(5));
    expect(s.finishedAt).toBe(sec(5));
    s = back(s, steps, sec(25));
    expect(s).toMatchObject({ i: 0, finishedAt: null, pausedMs: 20_000 });
    expect(s.log.exercises[0].sets[0].done).toBe(false);
  });
  it("skipping leaves the set undone and passes its rest", () => {
    const { s, steps } = begin(routine([ex("p", 2, "20 sec per side")]));
    expect(steps[skipSet(s, steps, sec(1)).i]).toMatchObject({ kind: "hold", set: 1, side: 1 });
  });
  it("ending early can be undone without counting the time", () => {
    let { s } = begin(routine([ex("a", 2, "8")]));
    s = undoEnd(endEarly(s, sec(60)), sec(100));
    expect(s).toMatchObject({ finishedAt: null, pausedAt: null, endedEarly: false });
    expect(workoutMs(s, sec(100))).toBe(60_000);
  });
  it("reopening: a quick reload keeps the clock, a long absence counts as a pause", () => {
    const { steps, s: s0 } = begin(routine([ex("a", 2, "8")]));
    let s = s0;
    s = mainAction(s, steps, sec(10));
    expect(stepSeconds(reopen(s, sec(20), sec(30)), sec(30))).toBe(20);
    const later = reopen(JSON.parse(JSON.stringify(s)) as WorkoutSession, sec(20), sec(4000));
    expect(stepSeconds(later, sec(4000))).toBe(10);
    expect(workoutMs(later, sec(4000))).toBe(20_000);
  });
});
