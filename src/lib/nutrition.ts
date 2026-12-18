/**
 * Calorie and macro math. Pure and unit-tested. Everything here is informational:
 * rules.ts and badges.ts must never import it.
 */
import { addDays } from "./dates";
import type { DayBundle, FoodItem, Nutrition } from "./types";

export const DAILY_ESTIMATE_LIMIT = 15; // enforced in the database by claim_estimate()
export const MAX_ITEMS = 40;

export interface Totals {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}
const FIELDS = ["calories", "protein_g", "carbs_g", "fat_g"] as const;
const round1 = (n: number) => Math.round(n * 10) / 10;

export function sumItems(items: Pick<FoodItem, (typeof FIELDS)[number]>[]): Totals {
  const t: Totals = { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };
  for (const i of items) for (const f of FIELDS) t[f] += Number(i[f]) || 0;
  for (const f of FIELDS) t[f] = round1(t[f]);
  return t;
}

export interface DayTotals extends Totals {
  /** entries that have numbers */
  counted: number;
  /** entries logged with a photo or note but no numbers yet */
  uncounted: number;
}

/** Meals plus snacks, treated identically. */
export function dayTotals(b: Pick<DayBundle, "meals" | "snacks">): DayTotals {
  const entries = [...b.meals, ...b.snacks];
  const withNumbers = entries.filter((e) => e.nutrition?.items.length);
  const uncounted = entries.filter((e) => !e.nutrition?.items.length && (e.photo_path || e.notes?.trim())).length;
  return { ...sumItems(withNumbers.flatMap((e) => e.nutrition!.items)), counted: withNumbers.length, uncounted };
}

/** Target minus food eaten; negative when over. Active calories are deliberately not an input. */
export function remainingCalories(target: number | null | undefined, eaten: number): number | null {
  return target == null ? null : Math.round(target - eaten);
}

export interface Average {
  value: number | null;
  /** how many of the days had something entered */
  days: number;
}
function average(values: number[]): Average {
  return { value: values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null, days: values.length };
}

export interface WeekAverages {
  from: string;
  to: string;
  calories: Average;
  protein: Average;
  active: Average;
}

/** The 7 days ending on `lastDay`. Days with nothing entered are skipped, never counted as zero. */
export function sevenDayAverages(bundles: Map<string, DayBundle> | null | undefined, lastDay: string): WeekAverages {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(lastDay, i - 6));
  const found = dates.map((d) => bundles?.get(d)).filter((b) => !!b);
  const food = found.map(dayTotals).filter((t) => t.counted > 0);
  return {
    from: dates[0],
    to: lastDay,
    calories: average(food.map((t) => t.calories)),
    protein: average(food.map((t) => t.protein_g)),
    active: average(found.map((b) => b.day?.active_calories).filter((n) => n != null)),
  };
}

export interface TrendPoint {
  date: string;
  /** that day's weigh-in, if any */
  weight: number | null;
  /** mean of the weigh-ins in the 7 days ending here */
  average: number;
}

/** Rolling 7-day average weight. Days whose window holds no weigh-in are left out. */
export function weightTrend(bundles: Map<string, DayBundle> | null | undefined, from: string, to: string): TrendPoint[] {
  const weigh = (d: string) => bundles?.get(d)?.day?.weight_lb ?? null;
  const out: TrendPoint[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const window = Array.from({ length: 7 }, (_, i) => weigh(addDays(d, -i))).filter((w) => w != null);
    if (window.length) out.push({ date: d, weight: weigh(d), average: round1(window.reduce((a, b) => a + b, 0) / window.length) });
  }
  return out;
}

/** True when the photo or notes changed after the numbers were made. */
export function isStale(n: Nutrition, photo_path: string | null | undefined, notes: string | null | undefined): boolean {
  return n.basis.photo_path !== (photo_path ?? null) || n.basis.notes !== (notes ?? "").trim();
}

/** Numbers the user made or changed themselves; replacing them always needs a yes. */
export function isUsersOwn(n: Nutrition | null | undefined): boolean {
  return !!n && (n.adjusted || n.source !== "ai");
}

const clamp = (v: unknown, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(0, round1(n))) : 0;
};

/** Keep item lists sane no matter where they came from (model output or typed input). */
export function cleanItems(items: FoodItem[]): FoodItem[] {
  return items
    .map((i) => ({
      name: i.name.trim().slice(0, 140),
      calories: Math.round(clamp(i.calories, 10_000)),
      protein_g: clamp(i.protein_g, 1000),
      carbs_g: clamp(i.carbs_g, 2000),
      fat_g: clamp(i.fat_g, 1000),
    }))
    .filter((i) => i.name)
    .slice(0, MAX_ITEMS);
}

/**
 * The only photos allowed to go to the AI: this user's own files saved from a meal or
 * snack slot. Progress photos are named front-/side- and can never match.
 */
export function isFoodPhoto(path: string, userId: string): boolean {
  const parts = path.split("/");
  return parts.length === 4 && parts[0] === userId && /^(meal-(breakfast|lunch|dinner)|snack)-[0-9a-f-]{36}\.jpg$/.test(parts[3]);
}
