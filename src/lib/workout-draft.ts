/** An unfinished routine checklist, kept on this phone until the workout is saved. */
import type { RoutineLog, WorkoutType } from "./types";

export interface WorkoutDraft {
  type: WorkoutType;
  time: string;
  duration: string;
  outdoor: boolean;
  notes: string;
  routineId: string;
  logs: Record<string, RoutineLog>;
}

const PREFIX = "mj-workout-draft:";
const key = (userId: string, date: string) => `${PREFIX}${userId}:${date}`;

export function loadDraft(userId: string | undefined, date: string): WorkoutDraft | null {
  if (!userId) return null;
  try {
    const d = JSON.parse(localStorage.getItem(key(userId, date)) ?? "null") as WorkoutDraft | null;
    return d?.logs && d.routineId ? d : null;
  } catch {
    return null;
  }
}

export function saveDraft(userId: string | undefined, date: string, d: WorkoutDraft) {
  if (!userId) return;
  try {
    localStorage.setItem(key(userId, date), JSON.stringify(d));
  } catch {} // storage blocked: the open form still works
}

export function clearDraft(userId: string | undefined, date: string) {
  if (!userId) return;
  try {
    localStorage.removeItem(key(userId, date));
  } catch {}
}
