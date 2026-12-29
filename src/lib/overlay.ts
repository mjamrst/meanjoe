import type { Op } from "./outbox";
import type { DayBundle, DayRow, Meal, ProgressPhoto, Snack, WaterEntry, Workout } from "./types";

type Row = Record<string, unknown>;

export const KEY_FIELD: Record<string, string> = {
  kb_routines: "user_id",
  nutrition_settings: "user_id",
  celebrations_seen: "key",
};

/** Apply one queued op to a flat list of rows (pure). */
export function applyToList<T extends Row>(list: T[], op: Op, table: string): T[] {
  const key = KEY_FIELD[table] ?? "id";
  if (op.kind === "upsert" && op.table === table) {
    const id = op.row[key];
    const i = list.findIndex((r) => r[key] === id);
    if (i === -1) return [...list, op.row as T];
    const next = list.slice();
    next[i] = { ...list[i], ...op.row };
    return next;
  }
  if (op.kind === "delete" && op.table === table) {
    return list.filter((r) => !Object.entries(op.match).every(([k, v]) => r[k] === v));
  }
  return list;
}

export interface ChallengeData {
  days: DayRow[];
  workouts: Workout[];
  meals: Meal[];
  snacks: Snack[];
  water_entries: WaterEntry[];
  progress_photos: ProgressPhoto[];
}

export const CHALLENGE_TABLES = ["days", "workouts", "meals", "snacks", "water_entries", "progress_photos"] as const;

export function applyToChallengeData(data: ChallengeData, op: Op): ChallengeData {
  if (op.kind !== "upsert" && op.kind !== "delete") return data;
  const t = op.table as (typeof CHALLENGE_TABLES)[number];
  if (!CHALLENGE_TABLES.includes(t)) return data;
  return { ...data, [t]: applyToList(data[t] as unknown as Row[], op, t) };
}

export function emptyChallengeData(): ChallengeData {
  return { days: [], workouts: [], meals: [], snacks: [], water_entries: [], progress_photos: [] };
}

const DAY_DEFAULTS = { no_alcohol: false, diet_followed: false, breakfast_fasted: false, reading_done: false, pages_read: null, book_id: null, passage: null, mood: null };

/** Group flat challenge data into per-date bundles. */
export function bundlesByDate(data: ChallengeData): Map<string, DayBundle> {
  const byId = new Map<string, DayBundle>();
  const byDate = new Map<string, DayBundle>();
  for (const raw of data.days) {
    const day = { ...DAY_DEFAULTS, ...raw };
    const b: DayBundle = { date: day.date, day, workouts: [], meals: [], snacks: [], water: [], photos: [] };
    byId.set(day.id, b);
    byDate.set(day.date, b);
  }
  for (const w of data.workouts) byId.get(w.day_id)?.workouts.push(w);
  for (const m of data.meals) byId.get(m.day_id)?.meals.push(m);
  for (const s of data.snacks) byId.get(s.day_id)?.snacks.push(s);
  for (const e of data.water_entries) byId.get(e.day_id)?.water.push(e);
  for (const p of data.progress_photos) byId.get(p.day_id)?.photos.push(p);
  for (const b of byDate.values()) {
    b.workouts.sort((a, c) => a.started_at.localeCompare(c.started_at));
    b.snacks.sort((a, c) => a.eaten_at.localeCompare(c.eaten_at) || a.id.localeCompare(c.id));
    b.water.sort((a, c) => a.logged_at.localeCompare(c.logged_at));
  }
  return byDate;
}

export function emptyBundle(date: string): DayBundle {
  return { date, day: null, workouts: [], meals: [], snacks: [], water: [], photos: [] };
}
