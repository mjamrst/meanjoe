import type { Category, DayBundle, Meal, ProgressPhoto, WaterEntry, Workout } from "./types";
import { MEALS } from "./types";
import { addDays } from "./dates";

export const WATER_GOAL_OZ = 128;
export const WORKOUT_MIN_MINUTES = 45;
export const WORKOUT_GAP_MINUTES = 180;
export const READING_MIN_PAGES = 10;

export interface CategoryStatus {
  done: boolean;
  /** 0..1 progress for rings/bars */
  progress: number;
  /** Human-readable things still missing (empty when done) */
  missing: string[];
}

// ---------------------------------------------------------------------------
// Workouts
// ---------------------------------------------------------------------------
export interface WorkoutStatus extends CategoryStatus {
  checks: { twoLong: boolean; spaced: boolean; outdoor: boolean };
}

type W = Pick<Workout, "started_at" | "duration_min" | "outdoor">;

export function workoutStatus(workouts: W[]): WorkoutStatus {
  const long = workouts.filter((w) => w.duration_min >= WORKOUT_MIN_MINUTES);
  const twoLong = long.length >= 2;

  let spaced = false;
  let outdoorPair = false;
  for (let i = 0; i < long.length; i++) {
    for (let j = i + 1; j < long.length; j++) {
      const gap = Math.abs(Date.parse(long[i].started_at) - Date.parse(long[j].started_at)) / 60000;
      if (gap >= WORKOUT_GAP_MINUTES) {
        spaced = true;
        if (long[i].outdoor || long[j].outdoor) outdoorPair = true;
      }
    }
  }
  // Before a spaced pair exists, "outdoor" is satisfied by any 45+ outdoor session.
  const outdoor = spaced ? outdoorPair : long.some((w) => w.outdoor);
  const done = twoLong && spaced && outdoorPair;

  const missing: string[] = [];
  if (long.length === 0) missing.push("Two 45-minute workouts");
  else if (long.length === 1) missing.push("One more 45-minute workout");
  if (twoLong && !spaced) missing.push("Workouts must start 3+ hours apart");
  if (!outdoor || (spaced && !outdoorPair)) missing.push("One workout must be outdoors");

  const progress = done ? 1 : (Math.min(long.length, 2) + (spaced ? 0.5 : 0) + (outdoor ? 0.5 : 0)) / 3;
  return { done, progress: Math.min(progress, done ? 1 : 0.95), missing, checks: { twoLong, spaced, outdoor } };
}

// ---------------------------------------------------------------------------
// Water
// ---------------------------------------------------------------------------
export function waterTotal(entries: Pick<WaterEntry, "ounces">[]): number {
  // Round to 2dp to avoid float drift (e.g. 16.9 oz bottles).
  return Math.round(entries.reduce((s, e) => s + Number(e.ounces), 0) * 100) / 100;
}

export type WaterStatus = CategoryStatus & { total: number; remaining: number };
export function waterStatus(entries: Pick<WaterEntry, "ounces">[]): WaterStatus {
  const total = waterTotal(entries);
  const remaining = Math.max(0, Math.round((WATER_GOAL_OZ - total) * 100) / 100);
  const done = total >= WATER_GOAL_OZ;
  return {
    done,
    total,
    remaining,
    progress: Math.min(1, total / WATER_GOAL_OZ),
    missing: done ? [] : [`${remaining} oz to go`],
  };
}

// ---------------------------------------------------------------------------
// Diet
// ---------------------------------------------------------------------------
export function mealLogged(m: Pick<Meal, "photo_path" | "notes"> | undefined): boolean {
  return !!m && (!!m.photo_path || !!m.notes?.trim());
}

/**
 * Diet is done with no alcohol plus either the quick check-off ("stuck to the plan")
 * or all three meals logged. Fasting through breakfast counts as breakfast. Calories never count.
 */
export function dietStatus(meals: Pick<Meal, "meal" | "photo_path" | "notes">[], noAlcohol: boolean, followed = false, fasted = false): CategoryStatus {
  const missing: string[] = [];
  let count = 0;
  let logged = 0;
  const unlogged: string[] = [];
  for (const kind of MEALS) {
    const has = mealLogged(meals.find((m) => m.meal === kind));
    if (has) logged++;
    if (has || (kind === "breakfast" && fasted)) count++;
    else unlogged.push(`Log ${kind}`);
  }
  const food = followed || count === MEALS.length;
  // Someone who has started logging meals sees which are left; otherwise the quick ask.
  // A fast alone isn't logging: it can be checked from either view.
  if (!food) missing.push(...(logged > 0 ? unlogged : ["Check off your diet"]));
  if (!noAlcohol) missing.push("Confirm no alcohol");
  const done = missing.length === 0;
  const foodProgress = food ? 1 : count / MEALS.length;
  return { done, progress: (foodProgress * 3 + (noAlcohol ? 1 : 0)) / 4, missing };
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------
export function readingStatus(readingDone: boolean, pagesRead: number | null): CategoryStatus {
  const enoughPages = pagesRead == null || pagesRead >= READING_MIN_PAGES;
  const done = readingDone && enoughPages;
  const missing: string[] = [];
  if (!readingDone) missing.push("Read 10 pages");
  else if (!enoughPages) missing.push(`${READING_MIN_PAGES - (pagesRead ?? 0)} more pages`);
  const progress = done ? 1 : pagesRead ? Math.min(0.9, pagesRead / READING_MIN_PAGES) : 0;
  return { done, progress, missing };
}

// ---------------------------------------------------------------------------
// Progress photo
// ---------------------------------------------------------------------------
export function photoStatus(photos: Pick<ProgressPhoto, "angle">[]): CategoryStatus {
  const front = photos.some((p) => p.angle === "front");
  const side = photos.some((p) => p.angle === "side");
  const missing: string[] = [];
  if (!front) missing.push("Front photo");
  if (!side) missing.push("Side photo");
  return { done: front && side, progress: ((front ? 1 : 0) + (side ? 1 : 0)) / 2, missing };
}

// ---------------------------------------------------------------------------
// Whole day
// ---------------------------------------------------------------------------
export interface DayStatus {
  categories: Record<Category, CategoryStatus> & { workouts: WorkoutStatus; water: WaterStatus };
  completedCount: number;
  done: boolean;
  progress: number;
}

export function dayStatus(b: Pick<DayBundle, "day" | "workouts" | "meals" | "water" | "photos">): DayStatus {
  const categories: DayStatus["categories"] = {
    workouts: workoutStatus(b.workouts),
    diet: dietStatus(b.meals, b.day?.no_alcohol ?? false, b.day?.diet_followed ?? false, b.day?.breakfast_fasted ?? false),
    water: waterStatus(b.water),
    reading: readingStatus(b.day?.reading_done ?? false, b.day?.pages_read ?? null),
    photo: photoStatus(b.photos),
  };
  const vals = Object.values(categories);
  const completedCount = vals.filter((c) => c.done).length;
  return {
    categories,
    completedCount,
    done: completedCount === vals.length,
    progress: vals.reduce((s, c) => s + c.progress, 0) / vals.length,
  };
}

// ---------------------------------------------------------------------------
// Streaks
// ---------------------------------------------------------------------------
/**
 * Current streak of complete days ending at `today`. If today isn't complete yet it
 * doesn't break the streak: we count back from yesterday instead.
 */
export function currentStreak(completeDates: Set<string>, today: string, startDate: string): number {
  let cursor = completeDates.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (cursor >= startDate && completeDates.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

export function longestStreak(completeDates: Set<string>, startDate: string, endDate: string): number {
  let best = 0;
  let run = 0;
  for (let d = startDate; d <= endDate; d = addDays(d, 1)) {
    if (completeDates.has(d)) {
      run++;
      best = Math.max(best, run);
    } else run = 0;
  }
  return best;
}

/**
 * Earliest past day (before today, inside the challenge) that is not complete and that
 * the user hasn't already chosen to "keep counting" past.
 */
export function firstMissedDay(
  completeDates: Set<string>,
  startDate: string,
  today: string,
  acknowledged: Set<string> = new Set(),
): string | null {
  for (let d = startDate; d < today; d = addDays(d, 1)) {
    if (!completeDates.has(d) && !acknowledged.has(d)) return d;
  }
  return null;
}
