/** Pure challenge-level stats and calendar helpers for the Week / Month / Season views. */
import { addDays, dateForDayNumber, dayNumberFor, diffDays } from "./dates";
import { dayStatus, longestStreak, currentStreak, type DayStatus } from "./rules";
import { CATEGORIES, type Category, type Challenge, type DayBundle } from "./types";

export type DayState =
  | "complete" // all five done
  | "partial" // today, or a past day with something logged but not finished
  | "missed" // past challenge day with nothing complete
  | "today" // today with nothing done yet
  | "future" // inside the challenge, not reached yet
  | "outside"; // before Day 1 or after the last day

export interface DayCell {
  date: string;
  dayNumber: number | null; // null when outside the challenge
  state: DayState;
  status: DayStatus | null; // null for future/outside
}

export interface ChallengeSummary {
  /** last challenge day that has started (clamped to [0, length]) */
  daysElapsed: number;
  daysComplete: number;
  /** completed / elapsed days that are over (today excluded unless complete) */
  completionRate: number;
  currentStreak: number;
  longestStreak: number;
  /** share of elapsed days on which each category was done */
  categoryRate: Record<Category, number>;
  totals: {
    waterOz: number;
    workouts: number;
    workoutMinutes: number;
    outdoorWorkouts: number;
    pagesRead: number;
    booksRead: number;
    photoDays: number;
  };
  completeDates: Set<string>;
}

export function lastDate(c: Pick<Challenge, "start_date" | "length_days">): string {
  return dateForDayNumber(c.start_date, c.length_days);
}

export function cellFor(c: Pick<Challenge, "start_date" | "length_days">, date: string, today: string, bundle: DayBundle | undefined): DayCell {
  const n = dayNumberFor(c.start_date, date);
  if (n < 1 || n > c.length_days) return { date, dayNumber: null, state: "outside", status: null };
  if (date > today) return { date, dayNumber: n, state: "future", status: null };
  const status = bundle ? dayStatus(bundle) : null;
  if (status?.done) return { date, dayNumber: n, state: "complete", status };
  if (date === today) return { date, dayNumber: n, state: status && status.progress > 0 ? "partial" : "today", status };
  return { date, dayNumber: n, state: status && status.progress > 0 ? "partial" : "missed", status };
}

export function summarize(c: Pick<Challenge, "start_date" | "length_days">, bundles: Map<string, DayBundle>, today: string): ChallengeSummary {
  const end = lastDate(c);
  const lastSeen = today < end ? today : end;
  const daysElapsed = Math.max(0, Math.min(c.length_days, diffDays(lastSeen, c.start_date) + 1));

  const completeDates = new Set<string>();
  const catDone: Record<Category, number> = { workouts: 0, diet: 0, water: 0, reading: 0, photo: 0 };
  const totals = { waterOz: 0, workouts: 0, workoutMinutes: 0, outdoorWorkouts: 0, pagesRead: 0, booksRead: 0, photoDays: 0 };
  const books = new Set<string>();

  for (const [date, b] of bundles) {
    const n = dayNumberFor(c.start_date, date);
    if (n < 1 || n > c.length_days || date > today) continue;
    const s = dayStatus(b);
    if (s.done) completeDates.add(date);
    for (const k of CATEGORIES) if (s.categories[k].done) catDone[k]++;
    totals.waterOz += s.categories.water.total;
    totals.workouts += b.workouts.length;
    totals.workoutMinutes += b.workouts.reduce((m, w) => m + w.duration_min, 0);
    totals.outdoorWorkouts += b.workouts.filter((w) => w.outdoor).length;
    if (b.day?.reading_done) totals.pagesRead += b.day.pages_read ?? 0;
    if (b.day?.reading_done && b.day.book_id) books.add(b.day.book_id);
    if (s.categories.photo.done) totals.photoDays++;
  }
  totals.waterOz = Math.round(totals.waterOz * 10) / 10;
  totals.booksRead = books.size;

  // Today only counts against the rate once it's complete (it isn't over yet).
  const todayInRange = daysElapsed > 0 && today <= end && today >= c.start_date;
  const denom = Math.max(0, daysElapsed - (todayInRange && !completeDates.has(today) ? 1 : 0));
  const rate = (x: number) => (denom ? Math.min(1, x / denom) : 0);

  return {
    daysElapsed,
    daysComplete: completeDates.size,
    completionRate: rate(completeDates.size),
    currentStreak: daysElapsed ? currentStreak(completeDates, lastSeen, c.start_date) : 0,
    longestStreak: daysElapsed ? longestStreak(completeDates, c.start_date, lastSeen) : 0,
    categoryRate: Object.fromEntries(CATEGORIES.map((k) => [k, rate(catDone[k])])) as Record<Category, number>,
    totals,
    completeDates,
  };
}

/** Challenge week index (1-based) containing a date; clamped to the challenge. */
export function weekOf(c: Pick<Challenge, "start_date" | "length_days">, date: string): number {
  const n = Math.max(1, Math.min(c.length_days, dayNumberFor(c.start_date, date)));
  return Math.ceil(n / 7);
}

export function weekCount(c: Pick<Challenge, "length_days">): number {
  return Math.ceil(c.length_days / 7);
}

/** Dates of challenge week `w` (always 7; the last may run past the final day). */
export function weekDates(c: Pick<Challenge, "start_date">, w: number): string[] {
  const first = dateForDayNumber(c.start_date, (w - 1) * 7 + 1);
  return Array.from({ length: 7 }, (_, i) => addDays(first, i));
}

/** "YYYY-MM" keys of every calendar month the challenge touches. */
export function challengeMonths(c: Pick<Challenge, "start_date" | "length_days">): string[] {
  const out: string[] = [];
  let m = c.start_date.slice(0, 7);
  const last = lastDate(c).slice(0, 7);
  while (m <= last) {
    out.push(m);
    m = nextMonth(m);
  }
  return out;
}

export function nextMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** Sunday-first calendar grid for a month: rows of 7, null for padding cells. */
export function monthGrid(ym: string): Array<Array<string | null>> {
  const first = `${ym}-01`;
  const lead = new Date(`${first}T00:00:00Z`).getUTCDay();
  const days: Array<string | null> = Array.from({ length: lead }, () => null);
  for (let d = first; d.startsWith(ym); d = addDays(d, 1)) days.push(d);
  while (days.length % 7) days.push(null);
  const rows: Array<Array<string | null>> = [];
  for (let i = 0; i < days.length; i += 7) rows.push(days.slice(i, i + 7));
  return rows;
}

export function monthLabel(ym: string): string {
  return new Date(`${ym}-01T00:00:00Z`).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
}

export interface WeighIn {
  date: string;
  weight: number;
}

/** Most recent weigh-in among the given dates (order doesn't matter), or null if none. */
export function lastWeight(bundles: Map<string, DayBundle> | null | undefined, dates: string[]): WeighIn | null {
  let best: WeighIn | null = null;
  for (const date of dates) {
    const w = bundles?.get(date)?.day?.weight_lb;
    if (w == null || !Number.isFinite(w)) continue;
    if (!best || date > best.date) best = { date, weight: w };
  }
  return best;
}

/** Most recent weigh-in strictly before `date`. */
export function weightBefore(bundles: Map<string, DayBundle> | null | undefined, date: string): WeighIn | null {
  return lastWeight(bundles, bundles ? [...bundles.keys()].filter((d) => d < date) : []);
}

/** "182.4" — one decimal, trailing ".0" dropped. */
export function formatWeight(w: number): string {
  return String(Math.round(w * 10) / 10);
}
