"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { countPlaceholder, setTotals, targetRange, toggleSet } from "@/lib/routines";
import { audioReturned, loadSoundPrefs, playSignal, saveSoundPrefs, unlockAudio } from "@/lib/workout-audio";
import { useKeepAwake } from "@/lib/keep-awake";
import {
  addRest, advance, back, buildSteps, endEarly, formatClock, mainAction, pause, resume, setAt, setCount, setWeight, skipSet, stepLength, stepSeconds,
  undoEnd, upNext, workoutMs, type Signal, type Step, type WorkoutSession,
} from "@/lib/workout-mode";
import { markSeen } from "@/lib/workout-store";
import { Bar, cx } from "../ui";
import { WorkoutSummary, type SummaryExtra } from "./workout-summary";

const FLASH: Record<Exclude<Signal, "tick">, { word: string; bg: string; fg: string }> = {
  rest_over: { word: "Go!", bg: "#2fbf62", fg: "#06140b" },
  go: { word: "Go!", bg: "#2fbf62", fg: "#06140b" },
  minute: { word: "New minute", bg: "#2fbf62", fg: "#06140b" },
  min: { word: "Minimum!", bg: "#ffb81c", fg: "#15140f" },
  switch: { word: "Switch sides", bg: "#4ea2ff", fg: "#04101f" },
  done: { word: "Done", bg: "#ffffff", fg: "#0c0c0d" },
  finish: { word: "Finished!", bg: "#ffb81c", fg: "#15140f" },
};
const FLASH_MS = 900;

export function WorkoutRunner({ initial, userId, onChange, onExit, onDiscard, onSave }: {
  initial: WorkoutSession;
  userId: string;
  onChange: (s: WorkoutSession) => void;
  onExit: (s: WorkoutSession) => void;
  onDiscard: () => void;
  onSave: (s: WorkoutSession, extra: SummaryExtra) => Promise<void>;
}) {
  const steps = useMemo(() => buildSteps(initial.routine, initial.warmup), [initial]);
  const [s, setS] = useState(initial);
  const [now, setNow] = useState(() => Date.now());
  const [flash, setFlash] = useState<{ n: number; signal: Exclude<Signal, "tick"> } | null>(null);
  const [soundOn, setSoundOn] = useState(() => loadSoundPrefs().on);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const awake = useKeepAwake();
  const live = useRef(initial);
  const prev = useRef<number | null>(null);
  const changed = useRef(onChange);
  useEffect(() => {
    changed.current = onChange;
  });

  const commit = useCallback((next: WorkoutSession) => {
    if (next === live.current) return;
    live.current = next;
    setS(next);
    changed.current(next);
  }, []);

  const signal = useCallback((list: Signal[]) => {
    // Several at once means the phone was away: only the latest still matters.
    const big = list.findLast((x): x is Exclude<Signal, "tick"> => x !== "tick");
    if (big) {
      playSignal(big);
      setFlash((f) => ({ n: (f?.n ?? 0) + 1, signal: big }));
    } else if (list.length) playSignal("tick");
  }, []);

  // The interval only redraws. What to draw always comes from the clock.
  useEffect(() => {
    let seen = 0;
    const tick = () => {
      const t = Date.now();
      const r = advance(live.current, steps, prev.current ?? t, t);
      prev.current = t;
      commit(r.session);
      if (r.signals.length) signal(r.signals);
      setNow(t);
      if (t - seen > 3000 && document.visibilityState === "visible") {
        seen = t;
        markSeen(userId);
      }
    };
    const onVisible = () => {
      if (document.visibilityState !== "visible") return markSeen(userId);
      audioReturned();
      tick();
    };
    const timer = setInterval(tick, 100);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [steps, userId, commit, signal]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), FLASH_MS);
    return () => clearTimeout(t);
  }, [flash]);

  /** Every button: wake the sound and screen lock, then act on the real current moment. */
  function act(fn: (x: WorkoutSession, t: number) => WorkoutSession) {
    unlockAudio();
    awake.nudge();
    const t = Date.now();
    const caughtUp = advance(live.current, steps, prev.current ?? t, t);
    // The step changed under the finger: show it rather than acting on the wrong one.
    if (caughtUp.signals.length) signal(caughtUp.signals);
    if (caughtUp.session.i !== live.current.i) {
      commit(caughtUp.session);
    } else {
      const next = fn(caughtUp.session, t);
      if (next.finishedAt != null && caughtUp.session.finishedAt == null && !next.endedEarly) signal(["finish"]);
      commit(next);
    }
    prev.current = t;
    setNow(t);
  }

  const overlay = flash && (
    <div key={flash.n} role="status" className="pointer-events-none fixed inset-0 z-[70] grid place-items-center p-6 text-center" style={{ background: FLASH[flash.signal].bg, color: FLASH[flash.signal].fg }}>
      <span className="font-display text-7xl font-bold uppercase leading-none">{FLASH[flash.signal].word}</span>
    </div>
  );

  if (s.finishedAt != null)
    return (
      <>
        <WorkoutSummary
          session={s}
          onLog={(log) => commit({ ...live.current, log })}
          onBack={() => act((x, t) => (x.endedEarly ? undoEnd(x, t) : back(x, steps, t)))}
          onDiscard={onDiscard}
          onSave={(extra) => onSave(live.current, extra)}
        />
        {overlay}
      </>
    );

  const step = steps[s.i];
  const totals = setTotals(s.log);
  const paused = s.pausedAt != null;
  const at = stepSeconds(s, now);
  const len = stepLength(step, s.extra);
  const left = len == null ? 0 : Math.max(0, len - at);
  const ex = step.kind === "warmup" ? null : s.log.exercises[step.ex];
  const set = setAt(s, step);
  const next = upNext(steps, s.i);
  const lead = step.kind === "hold" || step.kind === "emom" ? step.lead - at : 0;
  const pastMin = step.kind === "hold" && at >= step.lead + step.min;
  const resting = step.kind === "rest" || (step.kind === "emom" && !!set?.done);
  const background = paused ? "#26262b" : lead > 0 ? "#4a3500" : pastMin ? "#0d4a26" : resting ? "#0b2342" : "#0c0c0d";
  const pill = "min-h-12 rounded-2xl bg-white/12 px-4 text-base font-semibold transition active:scale-95";
  const big = "min-h-24 w-full rounded-3xl font-display font-bold uppercase transition active:scale-[0.98] disabled:opacity-40";

  return (
    <div role="dialog" aria-modal="true" aria-label={`Workout Mode: ${s.routine.name}`} className="mj-night fixed inset-0 z-[60] overflow-hidden transition-colors" style={{ background }}>
      <div className="mx-auto flex h-dvh max-w-xl flex-col px-5 pt-safe" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 1.75rem)" }}>
        <div className="flex shrink-0 items-center justify-between gap-2 pt-2">
          <button type="button" className={pill} onClick={() => { const t = Date.now(); const p = pause(live.current, t); commit(p); onExit(p); }}>Leave</button>
          <p className="font-display text-2xl font-bold tabular-nums" aria-label="Total time">{formatClock(workoutMs(s, now) / 1000)}</p>
          <button
            type="button"
            className={pill}
            aria-pressed={soundOn}
            onClick={() => {
              const on = !soundOn;
              setSoundOn(on);
              saveSoundPrefs({ ...loadSoundPrefs(), on });
              if (on) unlockAudio();
            }}
          >
            Sound {soundOn ? "on" : "off"}
          </button>
        </div>
        <div className="mt-2 shrink-0"><Bar value={totals.total ? totals.done / totals.total : 0} color="var(--gold)" /></div>
        {(awake.state === "fallback" || awake.state === "failed") && (
          <p className="mt-2 rounded-xl bg-white/10 px-3 py-2 text-sm">
            Your screen may lock by itself on this phone. The timer stays right either way. To stop it: Settings → Display &amp; Brightness → Auto-Lock, and turn off Low Power Mode.
          </p>
        )}

        {/* Only this middle part ever scrolls, so the buttons can't be pushed off screen. */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto py-2 text-center">
        <div className="m-auto flex w-full flex-col items-center gap-2.5">
          {paused && <p className="font-display text-3xl font-bold uppercase text-gold">Paused</p>}
          {step.kind === "warmup" && (
            <>
              <Heading top="Warm-up" name="Get loose" />
              <BigTime text={formatClock(Math.ceil(left))} />
              {s.routine.note && <p className="max-w-md text-lg leading-snug text-muted">{s.routine.note}</p>}
              <UpNext s={s} step={next} />
            </>
          )}
          {step.kind === "rest" && ex && (
            <>
              <Heading top={step.roundDone ? `Round ${step.set + 1} of ${step.of} done` : `${step.word} ${step.set + 1} of ${step.of} done`} name="Rest" />
              <BigTime text={formatClock(Math.ceil(left))} />
              {ex.unit === "reps" && set?.done && <Count s={s} step={step} onChange={(n) => act((x) => setCount(x, step, n))} label={`${ex.name}: reps done`} />}
              <UpNext s={s} step={next} />
            </>
          )}
          {step.kind !== "warmup" && step.kind !== "rest" && ex && (
            <>
              <Heading top={`${step.word} ${step.set + 1} of ${step.of}${step.kind === "hold" && step.side ? ` · side ${step.side}` : ""}`} name={ex.name} />
              {step.kind === "hold" && (
                <>
                  <BigTime text={lead > 0 ? String(Math.ceil(lead)) : formatClock(Math.ceil(left))} />
                  <p className="text-2xl font-semibold">
                    {lead > 0 ? (step.side === 2 ? "Switch sides" : "Get ready") : pastMin && step.min < step.max ? "Past the minimum. Keep going!" : step.min < step.max ? `Minimum in ${Math.ceil(step.lead + step.min - at)}` : "Hold"}
                  </p>
                </>
              )}
              {step.kind === "emom" && (
                <>
                  <BigTime text={lead > 0 ? String(Math.ceil(lead)) : formatClock(Math.ceil(left))} />
                  <p className="text-2xl font-semibold">{lead > 0 ? "Get ready" : set?.done ? (next?.kind === "emom" ? "Rest until the next minute" : "Last one done. Rest up") : ex.target}</p>
                </>
              )}
              {step.kind === "reps" && <p className={cx("font-display font-bold leading-tight text-gold", ex.target.length > 16 ? "text-4xl" : "text-6xl")}>{ex.target || "Your set"}</p>}
              {(ex.weight || ex.target_weight || step.kind !== "hold") && <Weight key={step.ex} value={ex.weight} target={ex.target_weight} name={ex.name} onChange={(w) => commit(setWeight(live.current, step.ex, w))} />}
              {ex.cue && <p className="max-w-md text-lg leading-snug text-muted">{ex.cue}</p>}
              {ex.unit === "reps" && (step.kind === "reps" || set?.done) && <Count s={s} step={step} onChange={(n) => act((x) => setCount(x, step, n))} label="Reps" />}
            </>
          )}
        </div>
        </div>

        <div className="flex shrink-0 flex-col gap-2.5">
          {confirmEnd ? (
            <div className="rounded-3xl bg-black/40 p-4 text-center">
              <p className="text-xl font-semibold">End the workout here?</p>
              <p className="text-muted">You can still save what you did.</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button type="button" className={cx(pill, "min-h-16")} onClick={() => setConfirmEnd(false)}>Keep going</button>
                <button type="button" className={cx(pill, "min-h-16 bg-danger/80")} onClick={() => { setConfirmEnd(false); act(endEarly); }}>End workout</button>
              </div>
            </div>
          ) : paused ? (
            <button type="button" className={cx(big, "bg-gold text-4xl text-on-gold")} onClick={() => act(resume)}>Resume</button>
          ) : step.kind === "rest" ? (
            <div className="grid grid-cols-2 gap-3">
              <button type="button" className={cx(big, "bg-white/15 text-[1.65rem]")} onClick={() => act((x) => addRest(x))}>+15 sec</button>
              <button type="button" className={cx(big, "bg-gold text-[1.65rem] text-on-gold")} onClick={() => act((x, t) => mainAction(x, steps, t))}>Skip rest</button>
            </div>
          ) : (
            <button
              type="button"
              className={cx(big, "bg-gold text-4xl text-on-gold")}
              disabled={lead > 0 || (step.kind === "emom" && !!set?.done) || (step.kind === "hold" && at < step.lead + 1)}
              onClick={() => act((x, t) => mainAction(x, steps, t))}
            >
              {step.kind === "warmup" ? "Skip warm-up" : step.kind === "hold" ? "Stop here" : step.kind === "emom" ? (set?.done ? "Nice" : "Reps done") : "Set done"}
            </button>
          )}
          {!confirmEnd && (
            <div className={cx("grid gap-2", paused || step.kind === "warmup" || step.kind === "rest" ? "grid-cols-3" : "grid-cols-4")}>
              <button type="button" className={cx(pill, "px-1")} onClick={() => act((x, t) => back(x, steps, t))}>Back</button>
              <button type="button" className={cx(pill, "px-1")} onClick={() => act(paused ? resume : pause)}>{paused ? "Resume" : "Pause"}</button>
              {!paused && step.kind !== "warmup" && step.kind !== "rest" && (
                <button type="button" className={cx(pill, "px-1")} onClick={() => act((x, t) => skipSet(x, steps, t))}>{step.kind === "emom" ? "Skip all" : "Skip"}</button>
              )}
              <button type="button" className={cx(pill, "px-1")} onClick={() => setConfirmEnd(true)}>End</button>
            </div>
          )}
        </div>
      </div>
      {overlay}

    </div>
  );
}

function Heading({ top, name }: { top: string; name: string }) {
  return (
    <div>
      <p className="text-2xl font-semibold text-gold">{top}</p>
      <h1 className="font-display text-4xl font-bold uppercase leading-none">{name}</h1>
    </div>
  );
}

function BigTime({ text }: { text: string }) {
  return (
    <p role="timer" className="font-display font-bold leading-none tabular-nums" style={{ fontSize: "min(38vw, 26dvh, 15rem)" }}>
      {text}
    </p>
  );
}

function UpNext({ s, step }: { s: WorkoutSession; step: Exclude<Step, { kind: "warmup" | "rest" }> | null }) {
  if (!step) return null;
  const e = s.log.exercises[step.ex];
  return (
    <div className="w-full rounded-3xl bg-white/10 px-4 py-3">
      <p className="text-base font-semibold uppercase tracking-wider text-gold">Next</p>
      <p className="font-display text-2xl font-bold uppercase leading-tight">{e.name}</p>
      <p className="text-lg">{[`${step.word} ${step.set + 1} of ${step.of}`, e.target, e.weight || e.target_weight].filter(Boolean).join(" · ")}</p>
    </div>
  );
}

/** One tap opens the keyboard with the old weight selected, ready to type over. */
function Weight({ value, target, name, onChange }: { value: string; target: string; name: string; onChange: (w: string) => void }) {
  return (
    <label className="flex items-center gap-3 rounded-2xl bg-white/10 px-4">
      <span className="text-lg text-muted">Weight</span>
      <input
        value={value}
        maxLength={40}
        placeholder={target || "add"}
        enterKeyHint="done"
        aria-label={`${name}: weight used`}
        onFocus={(e) => {
          // Safari drops the selection when the finger lifts, so select just after.
          const el = e.currentTarget;
          setTimeout(() => el.setSelectionRange(0, el.value.length), 60);
        }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-14 w-40 bg-transparent text-center font-display font-bold text-text outline-none"
        style={{ fontSize: "1.75rem" }}
      />
    </label>
  );
}

function Count({ s, step, onChange, label }: { s: WorkoutSession; step: Exclude<Step, { kind: "warmup" }>; onChange: (n: number) => void; label: string }) {
  const e = s.log.exercises[step.ex];
  const set = e.sets[step.set];
  // Before "Set done", show what that tap would record.
  const shown = set.count ?? (set.done ? null : toggleSet(e, step.set).sets[step.set].count);
  const range = targetRange(e.target);
  const btn = "grid size-16 place-items-center rounded-2xl bg-white/15 font-display text-4xl font-bold transition active:scale-95";
  return (
    <div className="flex items-center gap-4" role="group" aria-label={label}>
        <button type="button" className={btn} aria-label="Fewer reps" onClick={() => onChange(shown == null ? (range?.[0] ?? 8) : Math.max(0, shown - 1))}>−</button>
        <span className="min-w-24 text-center" aria-live="polite">
          <span className={cx("block font-display text-4xl font-bold leading-none tabular-nums", shown == null && "text-muted/60")}>{shown ?? (countPlaceholder(e.target) || "–")}</span>
          <span className="mt-1 block text-sm text-muted">{shown == null ? "how many reps?" : "reps"}</span>
        </span>
        <button type="button" className={btn} aria-label="More reps" onClick={() => onChange(shown == null ? (range?.[1] ?? 10) : Math.min(999, shown + 1))}>+</button>
    </div>
  );
}
