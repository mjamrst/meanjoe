import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { cellFor, challengeMonths, formatWeight, lastWeight, monthGrid, summarize, weekCount, weekDates, weekOf, weightBefore } from "./stats";
import type { DayBundle } from "./types";

const C = { start_date: "2026-11-30", length_days: 75 };
const iso = (date: string, h: number) => `${date}T${String(h).padStart(2, "0")}:00:00.000Z`;

function fullDay(date: string, extra: { pages?: number; book?: string | null } = {}): DayBundle {
  return {
    date,
    day: { id: date, challenge_id: "c", date, day_number: 0, no_alcohol: true, reading_done: true, pages_read: extra.pages ?? 10, book_id: extra.book ?? "b1", passage: null, mood: null },
    workouts: [
      { id: `${date}-1`, day_id: date, type: "walk", started_at: iso(date, 12), duration_min: 45, outdoor: true, notes: null, kb_snapshot: null },
      { id: `${date}-2`, day_id: date, type: "weights", started_at: iso(date, 18), duration_min: 60, outdoor: false, notes: null, kb_snapshot: null },
    ],
    meals: (["breakfast", "lunch", "dinner"] as const).map((m) => ({ id: `${date}-${m}`, day_id: date, meal: m, photo_path: null, notes: "food" })),
    snacks: [],
    water: [{ id: `${date}-w`, day_id: date, ounces: 128, label: null, logged_at: iso(date, 9) }],
    photos: [
      { id: `${date}-f`, day_id: date, angle: "front", path: "f" },
      { id: `${date}-s`, day_id: date, angle: "side", path: "s" },
    ],
  };
}
function waterOnly(date: string, oz: number): DayBundle {
  return { date, day: null, workouts: [], meals: [], snacks: [], water: [{ id: `${date}-w`, day_id: date, ounces: oz, label: null, logged_at: iso(date, 9) }], photos: [] };
}
const map = (...bs: DayBundle[]) => new Map(bs.map((b) => [b.date, b]));

describe("cellFor", () => {
  const today = addDays(C.start_date, 3);
  it("classifies days", () => {
    expect(cellFor(C, addDays(C.start_date, -1), today, undefined).state).toBe("outside");
    expect(cellFor(C, addDays(C.start_date, 75), "2027-12-01", undefined).state).toBe("outside");
    expect(cellFor(C, addDays(today, 1), today, undefined).state).toBe("future");
    expect(cellFor(C, today, today, undefined).state).toBe("today");
    expect(cellFor(C, today, today, waterOnly(today, 16)).state).toBe("partial");
    expect(cellFor(C, C.start_date, today, fullDay(C.start_date)).state).toBe("complete");
    expect(cellFor(C, addDays(C.start_date, 1), today, undefined).state).toBe("missed");
    expect(cellFor(C, addDays(C.start_date, 2), today, waterOnly(addDays(C.start_date, 2), 20)).state).toBe("partial");
  });
  it("numbers days", () => {
    expect(cellFor(C, C.start_date, today, undefined).dayNumber).toBe(1);
    expect(cellFor(C, addDays(C.start_date, 74), "2028-01-01", undefined).dayNumber).toBe(75);
  });
});

describe("summarize", () => {
  const d = (n: number) => addDays(C.start_date, n - 1);

  it("is empty before the start", () => {
    const s = summarize(C, new Map(), addDays(C.start_date, -1));
    expect(s.daysElapsed).toBe(0);
    expect(s.completionRate).toBe(0);
    expect(s.currentStreak).toBe(0);
  });

  it("doesn't count an unfinished today against the rate", () => {
    const s = summarize(C, map(fullDay(d(1)), fullDay(d(2)), waterOnly(d(3), 40)), d(3));
    expect(s.daysElapsed).toBe(3);
    expect(s.daysComplete).toBe(2);
    expect(s.completionRate).toBe(1);
    expect(s.currentStreak).toBe(2);
    expect(s.categoryRate.water).toBe(1);
  });

  it("counts a completed today", () => {
    const s = summarize(C, map(fullDay(d(1)), fullDay(d(2))), d(2));
    expect(s.completionRate).toBe(1);
    expect(s.currentStreak).toBe(2);
  });

  it("tracks streaks, rates and totals", () => {
    const s = summarize(C, map(fullDay(d(1), { pages: 12, book: "a" }), fullDay(d(2), { book: "b" }), waterOnly(d(3), 64), fullDay(d(4), { book: "b" })), d(5));
    expect(s.daysElapsed).toBe(5);
    expect(s.daysComplete).toBe(3);
    expect(s.completionRate).toBe(3 / 4);
    expect(s.currentStreak).toBe(1);
    expect(s.longestStreak).toBe(2);
    expect(s.categoryRate.workouts).toBe(3 / 4);
    expect(s.totals.waterOz).toBe(128 * 3 + 64);
    expect(s.totals.workouts).toBe(6);
    expect(s.totals.workoutMinutes).toBe(3 * 105);
    expect(s.totals.outdoorWorkouts).toBe(3);
    expect(s.totals.pagesRead).toBe(32);
    expect(s.totals.booksRead).toBe(2);
    expect(s.totals.photoDays).toBe(3);
  });

  it("ignores data outside the challenge and caps at the last day", () => {
    const s = summarize(C, map(fullDay(d(0)), fullDay(d(75)), fullDay(d(76))), "2027-06-01");
    expect(s.daysElapsed).toBe(75);
    expect(s.daysComplete).toBe(1);
    expect(s.currentStreak).toBe(1);
    expect(s.completionRate).toBe(1 / 75);
  });
});

describe("weeks", () => {
  it("splits 75 days into 11 weeks", () => {
    expect(weekCount(C)).toBe(11);
    expect(weekOf(C, C.start_date)).toBe(1);
    expect(weekOf(C, addDays(C.start_date, 6))).toBe(1);
    expect(weekOf(C, addDays(C.start_date, 7))).toBe(2);
    expect(weekOf(C, "2020-01-01")).toBe(1);
    expect(weekOf(C, "2030-01-01")).toBe(11);
    expect(weekDates(C, 2)[0]).toBe(addDays(C.start_date, 7));
    expect(weekDates(C, 11)).toHaveLength(7);
  });
});

describe("months", () => {
  it("lists every month the challenge touches", () => {
    expect(challengeMonths(C)).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });
  it("builds a Sunday-first grid", () => {
    const g = monthGrid("2026-11"); // Nov 1 2026 is a Sunday
    expect(g[0][0]).toBe("2026-11-01");
    expect(g.flat().filter(Boolean)).toHaveLength(30);
    expect(g.every((r) => r.length === 7)).toBe(true);
    const dec = monthGrid("2026-12"); // Dec 1 2026 is a Tuesday
    expect(dec[0].slice(0, 2)).toEqual([null, null]);
    expect(dec[0][2]).toBe("2026-12-01");
  });
});

describe("lastWeight / weightBefore", () => {
  const withWeight = (date: string, w: number | null): DayBundle => ({ ...waterOnly(date, 0), day: { ...fullDay(date).day!, weight_lb: w } });
  const bs = map(withWeight("2026-12-01", 200), withWeight("2026-12-03", 198.5), withWeight("2026-12-04", null), waterOnly("2026-12-05", 10));

  it("returns the latest logged weight in the period", () => {
    expect(lastWeight(bs, ["2026-12-05", "2026-12-01", "2026-12-03", "2026-12-04"])).toEqual({ date: "2026-12-03", weight: 198.5 });
  });
  it("skips blank days and returns null when nothing is logged", () => {
    expect(lastWeight(bs, ["2026-12-04", "2026-12-05"])).toBeNull();
    expect(lastWeight(bs, [])).toBeNull();
    expect(lastWeight(null, ["2026-12-01"])).toBeNull();
  });
  it("finds the previous weigh-in before a date", () => {
    expect(weightBefore(bs, "2026-12-03")).toEqual({ date: "2026-12-01", weight: 200 });
    expect(weightBefore(bs, "2026-12-10")).toEqual({ date: "2026-12-03", weight: 198.5 });
    expect(weightBefore(bs, "2026-12-01")).toBeNull();
  });
  it("formats weights", () => {
    expect(formatWeight(182)).toBe("182");
    expect(formatWeight(182.44)).toBe("182.4");
  });
});
