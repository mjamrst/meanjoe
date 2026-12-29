/**
 * Workout Mode's timer logic, with no screen and no timers of its own. Everything is worked out
 * from real clock times ("this step began at 6:02:10"), never by counting ticks, so it stays right
 * after the phone locks, the app is in the background, or the page reloads.
 * No rule, streak or badge reads this. It ends by saving the same RoutineLog the checklist saves.
 */
import { buildLog, countUnit, targetRange, toggleSet, type HistoryRow } from "./routines";
import type { Routine, RoutineExercise, RoutineLog } from "./types";

export const DEFAULT_REST = 60;
export const DEFAULT_ROUND_REST = 80;
export const WARMUP_SEC = 180;
export const LEAD_SEC = 3;
export const SWITCH_SEC = 5;
/** Away longer than this and the time away is treated as a pause. */
export const AWAY_MS = 120_000;
/** A timed step that should have begun this long ago starts fresh instead of running unseen. */
const LATE_MS = 2_000;

// ---------------------------------------------------------------------------
// Timing settings, with blanks worked out from the target text
// ---------------------------------------------------------------------------
export interface Timing {
  rest: number;
  timed: boolean;
  min: number;
  max: number;
  perSide: boolean;
  emom: boolean;
  group: string | null;
}

export function timingOf(e: RoutineExercise, kind: Routine["kind"]): Timing {
  const unit = countUnit(e.target);
  const scale = unit === "min" ? 60 : 1;
  const range = unit === "sec" || unit === "min" ? targetRange(e.target) : null;
  const clamp = (n: number) => Math.max(1, Math.min(3600, Math.round(n)));
  const max = clamp(e.hold_max ?? (range ? range[1] * scale : (e.hold_min ?? 30)));
  return {
    rest: e.rest_sec ?? (kind === "circuit" ? 0 : DEFAULT_REST),
    timed: e.timed ?? !!range,
    max,
    min: Math.min(max, clamp(e.hold_min ?? (range ? range[0] * scale : max))),
    perSide: e.per_side ?? /\b(per|each)\s+(side|arm|leg)\b/i.test(e.target),
    emom: kind === "straight" && !!e.emom,
    group: kind === "straight" ? e.group || null : null,
  };
}

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------
interface SetRef {
  /** index into routine.exercises and log.exercises */
  ex: number;
  set: number;
  of: number;
  word: "Set" | "Round" | "Minute";
}
export type Step =
  | { kind: "warmup"; sec: number }
  | ({ kind: "reps" } & SetRef)
  | ({ kind: "hold"; lead: number; min: number; max: number; side: 1 | 2 | null } & SetRef)
  | ({ kind: "emom"; lead: number } & SetRef)
  | ({ kind: "rest"; sec: number; roundDone: boolean } & SetRef);

export function buildSteps(r: Routine, warmup: boolean): Step[] {
  const circuit = r.kind === "circuit";
  const timings = r.exercises.map((e) => timingOf(e, r.kind));
  const setsOf = (i: number) => (circuit ? r.rounds : r.exercises[i].sets);

  // Blocks run one after another. A group (or a whole circuit) is one block.
  const blocks: number[][] = [];
  if (circuit) blocks.push(r.exercises.map((_, i) => i));
  else
    r.exercises.forEach((_, i) => {
      const g = timings[i].group;
      const mates = g ? r.exercises.flatMap((_, j) => (timings[j].group === g ? [j] : [])) : [i];
      if (mates[0] === i) blocks.push(mates);
    });

  const steps: Step[] = warmup ? [{ kind: "warmup", sec: WARMUP_SEC }] : [];
  for (const block of blocks) {
    const together = circuit || block.length > 1;
    const rounds = Math.max(0, ...block.map(setsOf));
    for (let set = 0; set < rounds; set++) {
      const inRound = block.filter((i) => set < setsOf(i));
      inRound.forEach((ex, k) => {
        const t = timings[ex];
        const lastInRound = k === inRound.length - 1;
        const ref: SetRef = { ex, set, of: together ? rounds : setsOf(ex), word: together || r.exercises[ex].count_as === "rounds" ? "Round" : "Set" };
        if (t.emom && !together) {
          // The rest of each minute is the rest, so nothing extra is added.
          steps.push({ ...ref, kind: "emom", word: "Minute", lead: set === 0 ? LEAD_SEC : 0 });
          return;
        }
        if (t.timed) {
          const hold = { ...ref, kind: "hold" as const, min: t.min, max: t.max };
          if (t.perSide) steps.push({ ...hold, lead: LEAD_SEC, side: 1 }, { ...hold, lead: SWITCH_SEC, side: 2 });
          else steps.push({ ...hold, lead: LEAD_SEC, side: null });
        } else steps.push({ ...ref, kind: "reps" });

        // Grouped moves go straight into each other; the rest comes after the round.
        const sec = circuit && lastInRound ? (r.round_rest_sec ?? DEFAULT_ROUND_REST) : together && !circuit && !lastInRound ? 0 : t.rest;
        if (sec > 0) steps.push({ ...ref, kind: "rest", sec, roundDone: together && lastInRound });
      });
    }
  }
  while (steps.at(-1)?.kind === "rest") steps.pop(); // nothing to rest for
  return steps;
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------
export interface WorkoutSession {
  v: 1;
  /** becomes the logged workout's id, so saving twice can't log it twice */
  id: string;
  day: { id: string; challenge_id: string; date: string; day_number: number };
  /** frozen at the start: editing the routine mid-workout changes nothing here */
  routine: Routine;
  log: RoutineLog;
  outdoor: boolean;
  warmup: boolean;
  startedAt: number;
  /** current step; equals the number of steps once finished */
  i: number;
  stepAt: number;
  /** seconds added with +15 */
  extra: number;
  /** seconds held on the first side */
  side1: number | null;
  pausedAt: number | null;
  pausedMs: number;
  finishedAt: number | null;
  endedEarly: boolean;
}

export type Signal = "tick" | "go" | "min" | "switch" | "done" | "rest_over" | "minute" | "finish";

export function startSession(p: Pick<WorkoutSession, "id" | "day" | "routine" | "outdoor" | "warmup">, history: HistoryRow[], now: number): WorkoutSession {
  const log = buildLog(p.routine, history);
  // Timed holds are recorded in seconds, whatever the target's wording.
  const exercises = log.exercises.map((e, i) => (timingOf(p.routine.exercises[i], p.routine.kind).timed ? { ...e, unit: "sec" as const } : e));
  return { v: 1, ...p, log: { ...log, exercises }, startedAt: now, i: 0, stepAt: now, extra: 0, side1: null, pausedAt: null, pausedMs: 0, finishedAt: null, endedEarly: false };
}

/** The moment to draw: frozen while paused or finished. */
export const clock = (s: WorkoutSession, now: number) => s.finishedAt ?? s.pausedAt ?? now;
export const workoutMs = (s: WorkoutSession, now: number) => Math.max(0, clock(s, now) - s.startedAt - s.pausedMs);
/** Seconds into the current step. */
export const stepSeconds = (s: WorkoutSession, now: number) => Math.max(0, (clock(s, now) - s.stepAt) / 1000);

/** How long a step lasts by itself; null = until you tap. */
export function stepLength(step: Step | undefined, extra = 0): number | null {
  if (!step || step.kind === "reps") return null;
  if (step.kind === "warmup") return step.sec;
  if (step.kind === "rest") return step.sec + extra;
  if (step.kind === "emom") return step.lead + 60;
  return step.lead + step.max;
}

export const setAt = (s: WorkoutSession, step: Step) => (step.kind === "warmup" ? null : s.log.exercises[step.ex].sets[step.set]);

function patchSet(s: WorkoutSession, ref: { ex: number; set: number }, v: { done: boolean; count: number | null }): WorkoutSession {
  return {
    ...s,
    log: { ...s.log, exercises: s.log.exercises.map((e, i) => (i === ref.ex ? { ...e, sets: e.sets.map((x, k) => (k === ref.set ? v : x)) } : e)) },
  };
}

/** Marks a rep set done, filling in reps the way tapping a checklist box does. */
function markDone(s: WorkoutSession, ref: { ex: number; set: number }): WorkoutSession {
  const e = s.log.exercises[ref.ex];
  return e.sets[ref.set].done ? s : patchSet(s, ref, toggleSet(e, ref.set).sets[ref.set]);
}

function goTo(s: WorkoutSession, steps: Step[], i: number, at: number): WorkoutSession {
  const next = { ...s, i, stepAt: at, extra: 0 };
  return i >= steps.length ? { ...next, i: steps.length, finishedAt: at } : next;
}

/** Finish one hold: remember side 1, or record the set. Per side, the shorter side counts. */
function finishHold(s: WorkoutSession, step: Extract<Step, { kind: "hold" }>, held: number): WorkoutSession {
  if (step.side === 1) return { ...s, side1: held };
  const count = step.side === 2 && s.side1 != null ? Math.min(s.side1, held) : held;
  return { ...patchSet(s, step, { done: true, count }), side1: null };
}

/**
 * Bring the session up to `now`, moving through any steps that ended by themselves since `prev`
 * (the last time this ran). Returns the sounds that fell due in between.
 */
export function advance(s: WorkoutSession, steps: Step[], prev: number, now: number): { session: WorkoutSession; signals: Signal[] } {
  const signals: Signal[] = [];
  let from = prev;
  while (s.pausedAt == null && s.finishedAt == null) {
    const step = steps[s.i];
    const len = stepLength(step, s.extra);
    if (len == null) break;
    const end = s.stepAt + len * 1000;
    const passed = (sec: number) => {
      const t = s.stepAt + sec * 1000;
      return t > from && t <= now && t < end;
    };
    if (step.kind === "hold" || step.kind === "emom") {
      for (let k = 0; k < step.lead; k++) if (step.lead - k <= 3 && (passed(k) || (k === 0 && s.stepAt === from))) signals.push("tick");
      if (step.lead && passed(step.lead)) signals.push("go");
      if (step.kind === "hold" && step.min < step.max && passed(step.lead + step.min)) signals.push("min");
    }
    if (step.kind === "rest" || step.kind === "warmup") for (const k of [3, 2, 1]) if (len > 3 && passed(len - k)) signals.push("tick");
    if (now < end) break;

    const next = steps[s.i + 1];
    if (step.kind === "hold") s = finishHold(s, step, step.max);
    signals.push(!next ? "finish" : step.kind === "hold" ? (step.side === 1 ? "switch" : "done") : step.kind === "emom" ? (next.kind === "emom" && next.ex === step.ex ? "minute" : "done") : "rest_over");
    // If the phone was locked past the start of a hold, begin it now rather than count it unseen.
    const fresh = next && (next.kind === "hold" || (next.kind === "emom" && next.lead > 0));
    s = goTo(s, steps, s.i + 1, fresh && now - end > LATE_MS ? now : end);
    from = Math.max(from, s.stepAt);
  }
  return { session: s, signals };
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------
/** The big button: set done, reps done, stop the hold, skip the rest or the warm-up. */
export function mainAction(s: WorkoutSession, steps: Step[], now: number): WorkoutSession {
  const step = steps[s.i];
  if (!step || s.pausedAt != null || s.finishedAt != null) return s;
  if (step.kind === "reps") return goTo(markDone(s, step), steps, s.i + 1, now);
  if (step.kind === "emom") return stepSeconds(s, now) < step.lead ? s : markDone(s, step);
  if (step.kind === "hold") {
    const held = Math.floor(stepSeconds(s, now) - step.lead);
    return held < 1 ? s : goTo(finishHold(s, step, Math.min(held, step.max)), steps, s.i + 1, now);
  }
  return goTo(s, steps, s.i + 1, now);
}

/** Leave a set undone and move past its rest. In an every-minute block, leaves the whole block. */
export function skipSet(s: WorkoutSession, steps: Step[], now: number): WorkoutSession {
  const step = steps[s.i];
  if (!step || step.kind === "warmup" || step.kind === "rest" || s.pausedAt != null) return s;
  let i = s.i + 1;
  while (i < steps.length) {
    const n = steps[i];
    if (n.kind !== "warmup" && n.ex === step.ex && (step.kind === "emom" ? n.kind === "emom" : n.set === step.set)) i++;
    else break;
  }
  return goTo({ ...s, side1: null }, steps, i, now);
}

/** Undo the last tap: back to the previous step, with its set unticked. */
export function back(s: WorkoutSession, steps: Step[], now: number): WorkoutSession {
  s = resume(s, now);
  if (s.finishedAt != null) s = { ...s, pausedMs: s.pausedMs + (now - s.finishedAt), finishedAt: null, endedEarly: false };
  const undo = (x: WorkoutSession, step: Step) => (step.kind === "warmup" || step.kind === "rest" ? x : patchSet(x, step, { done: false, count: null }));
  const here = steps[s.i];
  // Mid-minute, a mis-tap is just the "reps done" tick.
  if (here?.kind === "emom" && setAt(s, here)?.done) return undo(s, here);
  if (s.i === 0) return { ...s, stepAt: now, extra: 0 };
  let i = s.i - 1;
  // Going back into a per-side hold restarts it from the first side.
  const prev = steps[i];
  if (prev.kind === "hold" && prev.side === 2) i--;
  return { ...undo(s, steps[i]), i, stepAt: now, extra: 0, side1: null };
}

export const addRest = (s: WorkoutSession, sec = 15): WorkoutSession => ({ ...s, extra: s.extra + sec });

export const pause = (s: WorkoutSession, now: number): WorkoutSession => (s.pausedAt != null || s.finishedAt != null ? s : { ...s, pausedAt: now });

export function resume(s: WorkoutSession, now: number): WorkoutSession {
  if (s.pausedAt == null || s.finishedAt != null) return s;
  const gap = Math.max(0, now - s.pausedAt);
  return { ...s, pausedAt: null, stepAt: s.stepAt + gap, pausedMs: s.pausedMs + gap };
}

export function endEarly(s: WorkoutSession, now: number): WorkoutSession {
  if (s.finishedAt != null) return s;
  const at = s.pausedAt ?? now;
  return { ...s, pausedAt: at, finishedAt: at, endedEarly: true };
}

export const undoEnd = (s: WorkoutSession, now: number): WorkoutSession => resume({ ...s, finishedAt: null, endedEarly: false }, now);

/** Reopening after a reload or a while in another app. `seenAt` is when it was last on screen. */
export function reopen(s: WorkoutSession, seenAt: number, now: number): WorkoutSession {
  if (s.finishedAt != null) return s;
  return resume(s.pausedAt == null && now - seenAt > AWAY_MS ? pause(s, Math.max(seenAt, s.stepAt)) : s, now);
}

export function setCount(s: WorkoutSession, ref: { ex: number; set: number }, count: number | null): WorkoutSession {
  return patchSet(s, ref, { ...s.log.exercises[ref.ex].sets[ref.set], count });
}

export function setWeight(s: WorkoutSession, ex: number, weight: string): WorkoutSession {
  return { ...s, log: { ...s.log, exercises: s.log.exercises.map((e, i) => (i === ex ? { ...e, weight } : e)) } };
}

/** The next thing to do after the current step, skipping rests. */
export function upNext(steps: Step[], i: number): Exclude<Step, { kind: "warmup" | "rest" }> | null {
  for (const s of steps.slice(i + 1)) if (s.kind !== "warmup" && s.kind !== "rest") return s;
  return null;
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
}
