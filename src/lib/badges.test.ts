import { describe, expect, it } from "vitest";
import { dayBadges, milestoneFor, milestones, trophyCase } from "./badges";
import { addDays } from "./dates";
import type { DayBundle, Workout } from "./types";

const C = { start_date: "2026-11-30", length_days: 75 };
/** local-time ISO so hour-based badges behave the same in any TZ */
const local = (date: string, h: number) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d, h).toISOString();
};
const wk = (date: string, h: number, min: number, outdoor: boolean): Workout => ({
  id: `${date}-${h}`,
  day_id: date,
  type: "walk",
  started_at: local(date, h),
  duration_min: min,
  outdoor,
  notes: null,
  kb_snapshot: null,
});

function day(date: string, o: { complete?: boolean; workouts?: Workout[]; water?: number; pages?: number; mealPhotos?: boolean } = {}): DayBundle {
  const complete = o.complete ?? true;
  return {
    date,
    day: { id: date, challenge_id: "c", date, day_number: 0, no_alcohol: complete, reading_done: complete, pages_read: o.pages ?? 10, book_id: null, passage: null, mood: null },
    workouts: o.workouts ?? [wk(date, 8, 45, true), wk(date, 18, 45, false)],
    meals: (["breakfast", "lunch", "dinner"] as const).map((m) => ({ id: m, day_id: date, meal: m, photo_path: o.mealPhotos ? "p" : null, notes: "x" })),
    snacks: [],
    water: [{ id: "w", day_id: date, ounces: o.water ?? 128, label: null, logged_at: local(date, 9) }],
    photos: [
      { id: "f", day_id: date, angle: "front", path: "f" },
      { id: "s", day_id: date, angle: "side", path: "s" },
    ],
  };
}
const ids = (b: DayBundle) => dayBadges(b).map((x) => x.id);

describe("day badges", () => {
  const d = C.start_date;
  it("perfect day only when complete", () => {
    expect(ids(day(d))).toEqual(["perfect"]);
    expect(ids(day(d, { complete: false }))).not.toContain("perfect");
  });
  it("early bird needs a 45+ workout before 7 AM", () => {
    expect(ids(day(d, { workouts: [wk(d, 6, 45, true), wk(d, 18, 45, false)] }))).toContain("early");
    expect(ids(day(d, { workouts: [wk(d, 6, 30, true), wk(d, 18, 45, false)] }))).not.toContain("early");
    expect(ids(day(d, { workouts: [wk(d, 7, 45, true), wk(d, 18, 45, false)] }))).not.toContain("early");
  });
  it("fresh air, long haul, hydration, bookworm, game film", () => {
    const b = day(d, { workouts: [wk(d, 8, 95, true), wk(d, 18, 45, true)], water: 160, pages: 25, mealPhotos: true });
    expect(ids(b)).toEqual(["perfect", "fresh-air", "long-haul", "overtime-water", "bookworm", "food-film"]);
    expect(ids(day(d, { water: 159.5, pages: 24 }))).toEqual(["perfect"]);
  });
  it("bookworm requires the reading box", () => {
    expect(ids(day(d, { complete: false, pages: 40 }))).not.toContain("bookworm");
  });
});

describe("milestones", () => {
  it("days 1, 7, 25, 50 and the final day", () => {
    expect(milestones(75).map((m) => m.day)).toEqual([1, 7, 25, 50, 75]);
    expect(milestoneFor(7, 75)?.id).toBe("chains");
    expect(milestoneFor(75, 75)?.final).toBe(true);
    expect(milestoneFor(8, 75)).toBeNull();
  });
  it("adapts to shorter challenges", () => {
    expect(milestones(30).map((m) => m.day)).toEqual([1, 7, 25, 30]);
    expect(milestones(1).map((m) => m.day)).toEqual([1]);
    expect(milestoneFor(1, 1)?.final).toBe(true);
  });
});

describe("trophy case", () => {
  const dn = (n: number) => addDays(C.start_date, n - 1);
  it("earns milestones on won days, streaks from the longest run, and counts badges", () => {
    const bundles = new Map<string, DayBundle>();
    for (let n = 1; n <= 12; n++) if (n !== 4) bundles.set(dn(n), day(dn(n), { pages: n === 2 ? 30 : 10 }));
    bundles.set(dn(4), day(dn(4), { complete: false }));
    const t = trophyCase(C, bundles, dn(12));
    expect(t.milestones.filter((m) => m.earned).map((m) => m.day)).toEqual([1, 7]);
    expect(t.streaks.map((s) => [s.days, s.earned])).toEqual([
      [3, true],
      [10, false],
      [30, false],
    ]);
    expect(t.dayBadges.find((b) => b.id === "perfect")?.count).toBe(11);
    expect(t.dayBadges.find((b) => b.id === "bookworm")?.count).toBe(1);
    expect(t.earnedCount).toBe(2 + 1 + 2);
  });
  it("ignores days outside the challenge or in the future", () => {
    const bundles = new Map([
      [dn(0), day(dn(0))],
      [dn(2), day(dn(2))],
    ]);
    const t = trophyCase(C, bundles, dn(1));
    expect(t.earnedCount).toBe(0);
  });
  it("a missed day 1 doesn't earn Kickoff even if later days are won", () => {
    const bundles = new Map([[dn(2), day(dn(2))]]);
    expect(trophyCase(C, bundles, dn(2)).milestones[0].earned).toBe(false);
  });
});
