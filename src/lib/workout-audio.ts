"use client";
/**
 * Workout Mode's tones. iPhone rules this works around:
 * - Sound only starts from a tap, so unlockAudio() runs on every button press.
 * - The silent switch mutes web sound unless the audio session is "playback", which can pause
 *   music from other apps. That trade-off is the person's choice (overSilent).
 * - After the app has been in the background the sound engine can claim to run but stay silent,
 *   so it's rebuilt on the first tap after coming back.
 */
import type { Signal } from "./workout-mode";

export interface SoundPrefs {
  on: boolean;
  /** play even with the silent switch on; may pause other apps' music */
  overSilent: boolean;
}

const KEY = "mj-workout-sound";
let prefs: SoundPrefs = { on: true, overSilent: false };
let ctx: AudioContext | null = null;
let stale = false;

export function loadSoundPrefs(): SoundPrefs {
  try {
    prefs = { ...prefs, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<SoundPrefs>) };
  } catch {}
  return prefs;
}

export function saveSoundPrefs(p: SoundPrefs) {
  prefs = p;
  setSession();
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {}
}

function setSession(type = prefs.on && prefs.overSilent ? "playback" : "ambient") {
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  try {
    if (nav.audioSession) nav.audioSession.type = type;
  } catch {}
}

/** Call from inside a tap. */
export function unlockAudio() {
  if (!prefs.on) return;
  try {
    if (ctx && (stale || ctx.state === "closed")) {
      void ctx.close().catch(() => {});
      ctx = null;
    }
    stale = false;
    if (!ctx) {
      setSession();
      ctx = new AudioContext();
      const s = ctx.createBufferSource();
      s.buffer = ctx.createBuffer(1, 1, 22050);
      s.connect(ctx.destination);
      s.start();
    }
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
  } catch {
    ctx = null; // no sound available; the flashes still work
  }
}

/** Back from another app or a locked screen: try to revive now, rebuild on the next tap. */
export function audioReturned() {
  stale = true;
  if (ctx && ctx.state !== "running") void ctx.resume().catch(() => {});
}

export function closeAudio() {
  void ctx?.close().catch(() => {});
  ctx = null;
  setSession("auto");
}

// [start, length, pitch, pitch at end]
type Note = [number, number, number, number?];
const TONES: Record<Signal, Note[]> = {
  tick: [[0, 0.07, 700]],
  rest_over: [[0, 0.14, 660], [0.18, 0.3, 990]], // two notes up
  go: [[0, 0.14, 660], [0.18, 0.3, 990]],
  minute: [[0, 0.14, 660], [0.18, 0.3, 990]],
  min: [[0, 0.1, 1320], [0.14, 0.1, 1320], [0.28, 0.1, 1320]], // three quick high pips
  switch: [[0, 0.32, 440, 880], [0.36, 0.32, 880, 440]], // a siren, up then down
  done: [[0, 0.2, 784], [0.22, 0.55, 392]], // high to low
  finish: [[0, 0.15, 523], [0.17, 0.15, 659], [0.34, 0.15, 784], [0.51, 0.6, 1047]], // fanfare
};

export function playSignal(signal: Signal) {
  if (!prefs.on || !ctx) return;
  if (ctx.state !== "running") {
    // A late beep is worse than none, so don't queue it.
    void ctx.resume().catch(() => {});
    return;
  }
  const t0 = ctx.currentTime + 0.02;
  for (const [at, len, from, to] of TONES[signal]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = signal === "tick" ? "sine" : "triangle";
    osc.frequency.setValueAtTime(from, t0 + at);
    if (to) osc.frequency.linearRampToValueAtTime(to, t0 + at + len);
    const level = signal === "tick" ? 0.35 : 0.9;
    gain.gain.setValueAtTime(0, t0 + at);
    gain.gain.linearRampToValueAtTime(level, t0 + at + 0.01);
    gain.gain.setValueAtTime(level, t0 + at + len * 0.7);
    gain.gain.linearRampToValueAtTime(0, t0 + at + len);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0 + at);
    osc.stop(t0 + at + len + 0.02);
  }
}
