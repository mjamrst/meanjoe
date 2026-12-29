/** The workout in progress, kept on this phone so a reload or a killed app can pick it back up. */
import type { WorkoutSession } from "./workout-mode";

const key = (userId: string) => `mj-workout:${userId}`;
const seenKey = (userId: string) => `mj-workout-seen:${userId}`;

export function loadSession(userId: string): WorkoutSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(key(userId)) ?? "null") as WorkoutSession | null;
    return s?.v === 1 && s.log && s.routine ? s : null;
  } catch {
    return null;
  }
}

export function storeSession(userId: string, s: WorkoutSession) {
  try {
    localStorage.setItem(key(userId), JSON.stringify(s));
    markSeen(userId);
  } catch {} // storage blocked: the workout still runs, it just can't survive a reload
}

/** When the workout was last on screen. */
export function markSeen(userId: string) {
  try {
    localStorage.setItem(seenKey(userId), String(Date.now()));
  } catch {}
}

export function lastSeen(userId: string): number {
  try {
    return Number(localStorage.getItem(seenKey(userId))) || Date.now();
  } catch {
    return Date.now();
  }
}

export function dropSession(userId: string) {
  try {
    localStorage.removeItem(key(userId));
    localStorage.removeItem(seenKey(userId));
  } catch {}
}
