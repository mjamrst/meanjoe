import { describe, expect, it } from "vitest";
import {
  currentStreak,
  dayStatus,
  dietStatus,
  firstMissedDay,
  longestStreak,
  photoStatus,
  readingStatus,
  waterStatus,
  waterTotal,
  workoutStatus,
} from "./rules";
import { addDays, dayNumberFor, diffDays, todayIn } from "./dates";

const at = (h: number, m = 0) => new Date(Date.UTC(2026, 10, 30, h, m)).toISOString();
const w = (h: number, duration_min: number, outdoor: boolean, m = 0) => ({ started_at: at(h, m), duration_min, outdoor });

describe("workoutStatus", () => {
  it("is incomplete with no workouts", () => {
    const s = workoutStatus([]);
    expect(s.done).toBe(false);
    expect(s.missing).toContain("Two 45-minute workouts");
  });

  it("completes with two 45+ workouts 3h apart and one outdoors", () => {
    const s = workoutStatus([w(6, 45, true), w(12, 50, false)]);
    expect(s.done).toBe(true);
    expect(s.missing).toEqual([]);
    expect(s.progress).toBe(1);
  });

  it("accepts exactly 3 hours apart", () => {
    expect(workoutStatus([w(6, 45, true), w(9, 45, false)]).done).toBe(true);
  });

  it("rejects 2h59m apart", () => {
    const s = workoutStatus([w(6, 45, true), w(8, 45, false, 59)]);
    expect(s.done).toBe(false);
    expect(s.checks.spaced).toBe(false);
    expect(s.missing).toContain("Workouts must start 3+ hours apart");
  });

  it("rejects a workout under 45 minutes", () => {
    const s = workoutStatus([w(6, 44, true), w(12, 60, false)]);
    expect(s.done).toBe(false);
    expect(s.missing).toContain("One more 45-minute workout");
  });

  it("requires one outdoors", () => {
    const s = workoutStatus([w(6, 45, false), w(12, 45, false)]);
    expect(s.done).toBe(false);
    expect(s.checks.outdoor).toBe(false);
    expect(s.missing).toEqual(["One workout must be outdoors"]);
  });

  it("finds a valid pair among several workouts", () => {
    // 6am indoor, 7am outdoor (too close to 6), 11am indoor: 7am+11am is a valid pair
    const s = workoutStatus([w(6, 45, false), w(7, 45, true), w(11, 45, false)]);
    expect(s.done).toBe(true);
  });

  it("does not count an outdoor workout that isn't part of a spaced pair", () => {
    // 6 & 12 indoor are spaced; 7 outdoor is only 5h from 12 -> also valid actually
    const ok = workoutStatus([w(6, 45, false), w(7, 45, true), w(12, 45, false)]);
    expect(ok.done).toBe(true);
    // outdoor one is short -> not eligible
    const bad = workoutStatus([w(6, 45, false), w(7, 30, true), w(12, 45, false)]);
    expect(bad.done).toBe(false);
    expect(bad.missing).toEqual(["One workout must be outdoors"]);
  });

  it("is order independent", () => {
    expect(workoutStatus([w(14, 45, false), w(6, 45, true)]).done).toBe(true);
  });
});

describe("water", () => {
  it("sums entries without float drift", () => {
    expect(waterTotal([{ ounces: 16.9 }, { ounces: 16.9 }, { ounces: 16.9 }])).toBe(50.7);
  });
  it("tracks remaining and completion", () => {
    const s = waterStatus([{ ounces: 20 }, { ounces: 16 }]);
    expect(s.total).toBe(36);
    expect(s.remaining).toBe(92);
    expect(s.done).toBe(false);
    const full = waterStatus(Array.from({ length: 8 }, () => ({ ounces: 16 })));
    expect(full.total).toBe(128);
    expect(full.done).toBe(true);
    expect(full.remaining).toBe(0);
    expect(full.progress).toBe(1);
  });
  it("handles numeric strings from Postgres numeric columns", () => {
    expect(waterTotal([{ ounces: "16.00" as unknown as number }, { ounces: 20 }])).toBe(36);
  });
  it("caps progress at 1 when over goal", () => {
    expect(waterStatus([{ ounces: 200 }]).progress).toBe(1);
  });
});

describe("diet", () => {
  const meal = (m: "breakfast" | "lunch" | "dinner", photo: string | null, notes: string | null = null) => ({
    meal: m,
    photo_path: photo,
    notes,
  });
  it("needs three meals and no-alcohol", () => {
    const all = [meal("breakfast", "p"), meal("lunch", null, "salad"), meal("dinner", "p")];
    expect(dietStatus(all, true).done).toBe(true);
    expect(dietStatus(all, false).missing).toEqual(["Confirm no alcohol"]);
  });
  it("whitespace-only notes don't count", () => {
    const s = dietStatus([meal("breakfast", null, "   "), meal("lunch", "p")], true);
    expect(s.missing).toEqual(["Log breakfast", "Log dinner"]);
  });
  it("quick check-off plus no-alcohol completes without meals", () => {
    expect(dietStatus([], true, true)).toEqual({ done: true, progress: 1, missing: [] });
    expect(dietStatus([], false, true).missing).toEqual(["Confirm no alcohol"]);
  });
  it("asks for the quick check-off when nothing is logged", () => {
    expect(dietStatus([], true).missing).toEqual(["Check off your diet"]);
    expect(dietStatus([], false).progress).toBe(0);
  });
  it("fasting through breakfast counts as breakfast", () => {
    const rest = [meal("lunch", "p"), meal("dinner", null, "steak")];
    expect(dietStatus(rest, true, false, true)).toEqual({ done: true, progress: 1, missing: [] });
    expect(dietStatus(rest, true).missing).toEqual(["Log breakfast"]);
    expect(dietStatus([meal("lunch", "p")], true, false, true).missing).toEqual(["Log dinner"]);
  });
  it("a fast alone is progress, not a finished diet", () => {
    const s = dietStatus([], false, false, true);
    expect(s.done).toBe(false);
    expect(s.progress).toBe(0.25);
    expect(s.missing).toEqual(["Check off your diet", "Confirm no alcohol"]);
  });
  it("a fast plus a logged breakfast counts once", () => {
    expect(dietStatus([meal("breakfast", "p")], true, false, true).missing).toEqual(["Log lunch", "Log dinner"]);
  });
});

describe("reading", () => {
  it("checkbox alone completes", () => expect(readingStatus(true, null).done).toBe(true));
  it("fewer than 10 pages blocks completion", () => {
    const s = readingStatus(true, 7);
    expect(s.done).toBe(false);
    expect(s.missing).toEqual(["3 more pages"]);
  });
  it("unchecked is incomplete", () => expect(readingStatus(false, 20).done).toBe(false));
});

describe("photo", () => {
  it("needs front and side", () => {
    expect(photoStatus([{ angle: "front" }]).done).toBe(false);
    expect(photoStatus([{ angle: "front" }, { angle: "side" }]).done).toBe(true);
  });
});

describe("dayStatus", () => {
  it("is complete only when all five are", () => {
    const bundle = {
      day: {
        id: "d",
        challenge_id: "c",
        date: "2026-11-30",
        day_number: 1,
        no_alcohol: true,
        reading_done: true,
        pages_read: 12,
        book_id: null,
        passage: null,
        mood: null,
      },
      workouts: [
        { ...w(6, 45, true), id: "1", day_id: "d", type: "walk" as const, notes: null, kb_snapshot: null },
        { ...w(12, 45, false), id: "2", day_id: "d", type: "weights" as const, notes: null, kb_snapshot: null },
      ],
      meals: (["breakfast", "lunch", "dinner"] as const).map((m) => ({ id: m, day_id: "d", meal: m, photo_path: "x", notes: null })),
      water: [{ id: "w", day_id: "d", ounces: 128, label: null, logged_at: at(8) }],
      photos: [
        { id: "f", day_id: "d", angle: "front" as const, path: "x" },
        { id: "s", day_id: "d", angle: "side" as const, path: "y" },
      ],
    };
    const s = dayStatus(bundle);
    expect(s.done).toBe(true);
    expect(s.completedCount).toBe(5);
    const s2 = dayStatus({ ...bundle, water: [] });
    expect(s2.done).toBe(false);
    expect(s2.completedCount).toBe(4);
    expect(s2.categories.water.done).toBe(false);
    const s3 = dayStatus({
      ...bundle,
      workouts: [
        { ...w(6, 45, true), id: "1", day_id: "d", type: "bike" as const, notes: null, kb_snapshot: null },
        { ...w(12, 60, false), id: "2", day_id: "d", type: "hybrid" as const, notes: null, kb_snapshot: null },
      ],
    });
    expect(s3.categories.workouts.done).toBe(true);
  });
  it("handles an empty day", () => {
    const s = dayStatus({ day: null, workouts: [], meals: [], water: [], photos: [] });
    expect(s.completedCount).toBe(0);
    expect(s.progress).toBe(0);
  });
});

describe("streaks", () => {
  const start = "2026-11-30";
  const days = (n: number, from = start) => Array.from({ length: n }, (_, i) => addDays(from, i));

  it("counts consecutive days ending today", () => {
    expect(currentStreak(new Set(days(5)), addDays(start, 4), start)).toBe(5);
  });
  it("an unfinished today doesn't break the streak", () => {
    expect(currentStreak(new Set(days(5)), addDays(start, 5), start)).toBe(5);
  });
  it("a missed yesterday resets to 0", () => {
    expect(currentStreak(new Set(days(3)), addDays(start, 5), start)).toBe(0);
  });
  it("a gap resets the run", () => {
    const set = new Set([...days(3), ...days(2, addDays(start, 4))]);
    expect(currentStreak(set, addDays(start, 5), start)).toBe(2);
    expect(longestStreak(set, start, addDays(start, 5))).toBe(3);
  });
  it("doesn't count before the start date", () => {
    const set = new Set(days(3, addDays(start, -2)));
    expect(currentStreak(set, start, start)).toBe(1);
  });
  it("finds the first missed day", () => {
    const set = new Set([start, addDays(start, 2)]);
    expect(firstMissedDay(set, start, addDays(start, 3))).toBe(addDays(start, 1));
    expect(firstMissedDay(new Set(days(3)), start, addDays(start, 3))).toBeNull();
    expect(firstMissedDay(new Set(), start, start)).toBeNull();
  });
  it("skips days the user chose to keep counting past, but still flags later misses", () => {
    const complete = new Set([start, addDays(start, 2), addDays(start, 3)]);
    const today = addDays(start, 6);
    expect(firstMissedDay(complete, start, today)).toBe(addDays(start, 1));
    expect(firstMissedDay(complete, start, today, new Set([addDays(start, 1)]))).toBe(addDays(start, 4));
  });
});

describe("dates", () => {
  it("day numbers", () => {
    expect(dayNumberFor("2026-11-30", "2026-11-30")).toBe(1);
    expect(dayNumberFor("2026-11-30", "2027-02-12")).toBe(75);
  });
  it("crosses DST and month boundaries", () => {
    expect(addDays("2027-03-13", 1)).toBe("2027-03-14");
    expect(diffDays("2027-03-15", "2027-03-13")).toBe(2);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("today respects timezone", () => {
    const instant = new Date("2026-12-01T03:00:00Z"); // Nov 30 evening in the US
    expect(todayIn("America/New_York", instant)).toBe("2026-11-30");
    expect(todayIn("Europe/London", instant)).toBe("2026-12-01");
  });
});
