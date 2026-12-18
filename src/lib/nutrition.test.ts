import { describe, expect, it } from "vitest";
import { dayBadges } from "./badges";
import { addDays } from "./dates";
import { cleanItems, dayTotals, isFoodPhoto, isStale, isUsersOwn, remainingCalories, sevenDayAverages, weightTrend } from "./nutrition";
import { emptyBundle } from "./overlay";
import { dayStatus } from "./rules";
import type { DayBundle, DayRow, Nutrition } from "./types";

const food = (calories: number, protein_g = 0, carbs_g = 0, fat_g = 0): Nutrition => ({
  items: [{ name: "food", calories, protein_g, carbs_g, fat_g }],
  source: "ai",
  adjusted: false,
  unsure: null,
  basis: { photo_path: null, notes: "x" },
});
const meal = (kind: "breakfast" | "lunch" | "dinner", nutrition: Nutrition | null = null) => ({ id: kind, day_id: "d", meal: kind, photo_path: null, notes: "x", nutrition });
const snack = (id: string, nutrition: Nutrition | null = null) => ({ id, day_id: "d", eaten_at: "2026-12-01T15:00:00Z", photo_path: null, notes: "x", nutrition });
const day = (date: string, extra: Partial<DayRow>): DayRow => ({ id: date, challenge_id: "c", date, day_number: 1, no_alcohol: false, reading_done: false, pages_read: null, book_id: null, passage: null, mood: null, ...extra });
const bundle = (date: string, b: Partial<DayBundle>): DayBundle => ({ ...emptyBundle(date), ...b });
const map = (...bs: DayBundle[]) => new Map(bs.map((b) => [b.date, b]));
const D = "2026-12-07";

describe("daily totals", () => {
  it("adds meals and snacks alike, including every item", () => {
    const two = food(100, 5);
    two.items.push({ name: "more", calories: 50, protein_g: 2.5, carbs_g: 1, fat_g: 1 });
    const t = dayTotals({ meals: [meal("breakfast", food(400, 30, 40, 10)), meal("lunch", two)], snacks: [snack("a", food(200, 20)), snack("b", food(90, 1))] });
    expect(t).toMatchObject({ calories: 840, protein_g: 58.5, carbs_g: 41, fat_g: 11, counted: 4, uncounted: 0 });
  });
  it("is fine with zero snacks, and with nothing at all", () => {
    expect(dayTotals({ meals: [meal("lunch", food(500))], snacks: [] }).calories).toBe(500);
    expect(dayTotals({ meals: [], snacks: [] })).toMatchObject({ calories: 0, counted: 0, uncounted: 0 });
  });
  it("reports logged entries that have no numbers yet", () => {
    expect(dayTotals({ meals: [meal("lunch")], snacks: [snack("a"), snack("b", food(10))] })).toMatchObject({ counted: 1, uncounted: 2 });
  });
  it("avoids float drift", () => {
    expect(dayTotals({ meals: [], snacks: [snack("a", food(0, 0.1)), snack("b", food(0, 0.2))] }).protein_g).toBe(0.3);
  });
});

describe("remaining calories", () => {
  it("subtracts food from the target, and goes negative when over", () => {
    expect(remainingCalories(2000, 1240)).toBe(760);
    expect(remainingCalories(2000, 2150)).toBe(-150);
  });
  it("has no answer without a target", () => {
    expect(remainingCalories(null, 500)).toBeNull();
    expect(remainingCalories(undefined, 500)).toBeNull();
  });
});

describe("7-day averages", () => {
  it("averages only days with entries, snacks included", () => {
    const b = map(
      bundle(D, { meals: [meal("lunch", food(1800, 150))], snacks: [snack("a", food(200, 20))], day: day(D, { active_calories: 600 }) }),
      bundle(addDays(D, -1), { snacks: [snack("b", food(1000, 100))] }),
      bundle(addDays(D, -2), { meals: [meal("lunch")], day: day(addDays(D, -2), { active_calories: 0 }) }),
    );
    const a = sevenDayAverages(b, D);
    expect(a.calories).toEqual({ value: 1500, days: 2 });
    expect(a.protein).toEqual({ value: 135, days: 2 });
    expect(a.active).toEqual({ value: 300, days: 2 }); // a typed 0 counts
  });
  it("uses exactly seven days", () => {
    const b = map(bundle(addDays(D, -6), { snacks: [snack("a", food(100))] }), bundle(addDays(D, -7), { snacks: [snack("b", food(900))] }), bundle(addDays(D, 1), { snacks: [snack("c", food(900))] }));
    expect(sevenDayAverages(b, D)).toMatchObject({ from: addDays(D, -6), to: D, calories: { value: 100, days: 1 } });
  });
  it("is blank, not zero, with no data", () => {
    expect(sevenDayAverages(map(), D).calories).toEqual({ value: null, days: 0 });
  });
});

describe("weight trend", () => {
  const w = (n: number, lb: number | null) => bundle(addDays(D, n), { day: day(addDays(D, n), { weight_lb: lb }) });
  it("rolls a 7-day average and bridges missed days", () => {
    const t = weightTrend(map(w(0, 200), w(2, 197), w(8, 190)), D, addDays(D, 8));
    expect(t[0]).toEqual({ date: D, weight: 200, average: 200 });
    expect(t[1]).toEqual({ date: addDays(D, 1), weight: null, average: 200 });
    expect(t[2].average).toBe(198.5);
    expect(t[7].average).toBe(197); // day 0 has aged out
    expect(t[8].average).toBe(193.5);
  });
  it("skips stretches with no weigh-in in the window", () => {
    expect(weightTrend(map(w(0, 200)), D, addDays(D, 10))).toHaveLength(7);
    expect(weightTrend(map(), D, addDays(D, 3))).toEqual([]);
  });
});

describe("rules stay untouched", () => {
  it("snacks and calories never change completion, progress or badges", () => {
    const plain = bundle(D, { meals: [meal("breakfast"), meal("lunch")], day: day(D, { no_alcohol: true }) });
    const loaded = { ...plain, meals: plain.meals.map((m) => ({ ...m, nutrition: food(900, 80) })), snacks: [snack("a", food(5000)), snack("b")], day: day(D, { no_alcohol: true, active_calories: 900 }) };
    expect(dayStatus(loaded)).toEqual(dayStatus(plain));
    expect(dayBadges(loaded)).toEqual(dayBadges(plain));
  });
});

describe("estimates and edits", () => {
  it("notices a changed photo or note", () => {
    const n = food(100);
    expect(isStale(n, null, " x ")).toBe(false);
    expect(isStale(n, null, "y")).toBe(true);
    expect(isStale(n, "p", "x")).toBe(true);
  });
  it("protects the user's own numbers", () => {
    expect(isUsersOwn(food(1))).toBe(false);
    expect(isUsersOwn({ ...food(1), adjusted: true })).toBe(true);
    expect(isUsersOwn({ ...food(1), source: "manual" })).toBe(true);
  });
  it("cleans bad numbers and blank items", () => {
    expect(cleanItems([{ name: " Egg ", calories: -5, protein_g: NaN, carbs_g: 1.26, fat_g: 99999 }, { name: "  ", calories: 1, protein_g: 1, carbs_g: 1, fat_g: 1 }])).toEqual([
      { name: "Egg", calories: 0, protein_g: 0, carbs_g: 1.3, fat_g: 1000 },
    ]);
  });
  it("only lets this user's meal and snack photos through", () => {
    const id = "0b8f5a2e-1111-4222-8333-444455556666";
    expect(isFoodPhoto(`u1/c/2026-12-01/meal-lunch-${id}.jpg`, "u1")).toBe(true);
    expect(isFoodPhoto(`u1/c/2026-12-01/snack-${id}.jpg`, "u1")).toBe(true);
    expect(isFoodPhoto(`u1/c/2026-12-01/front-${id}.jpg`, "u1")).toBe(false);
    expect(isFoodPhoto(`u1/c/2026-12-01/side-${id}.jpg`, "u1")).toBe(false);
    expect(isFoodPhoto(`u2/c/2026-12-01/snack-${id}.jpg`, "u1")).toBe(false);
    expect(isFoodPhoto(`u1/c/snack-x/../front-${id}.jpg`, "u1")).toBe(false);
  });
});
