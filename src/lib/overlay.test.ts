import { describe, expect, it } from "vitest";
import { applyToChallengeData, applyToList, bundlesByDate, emptyChallengeData } from "./overlay";

describe("optimistic overlay", () => {
  it("upsert appends then merges by id", () => {
    let list: Record<string, unknown>[] = [];
    list = applyToList(list, { kind: "upsert", table: "books", row: { id: "1", title: "A" } }, "books");
    list = applyToList(list, { kind: "upsert", table: "books", row: { id: "1", author: "Z" } }, "books");
    expect(list).toEqual([{ id: "1", title: "A", author: "Z" }]);
  });
  it("delete removes matching rows only", () => {
    const list = [{ id: "1" }, { id: "2" }];
    expect(applyToList(list, { kind: "delete", table: "books", match: { id: "1" } }, "books")).toEqual([{ id: "2" }]);
  });
  it("ignores ops for other tables", () => {
    const list = [{ id: "1" }];
    expect(applyToList(list, { kind: "delete", table: "workouts", match: { id: "1" } }, "books")).toBe(list);
  });
  it("routine is keyed by user_id", () => {
    const list = applyToList([{ user_id: "u", sets: 3 }], { kind: "upsert", table: "kb_routines", row: { user_id: "u", sets: 4 } }, "kb_routines");
    expect(list).toEqual([{ user_id: "u", sets: 4 }]);
  });
  it("a pending day + water entry shows up in the day's bundle with defaults", () => {
    let d = emptyChallengeData();
    d = applyToChallengeData(d, { kind: "upsert", table: "days", row: { id: "d1", challenge_id: "c", date: "2026-11-30", day_number: 1 } });
    d = applyToChallengeData(d, { kind: "upsert", table: "water_entries", row: { id: "w1", day_id: "d1", ounces: 16, label: null, logged_at: "2026-11-30T12:00:00Z" } });
    const b = bundlesByDate(d).get("2026-11-30")!;
    expect(b.water).toHaveLength(1);
    expect(b.day?.no_alcohol).toBe(false);
    expect(b.day?.mood).toBeNull();
  });
  it("partial day patches merge without clobbering other fields", () => {
    let d = emptyChallengeData();
    d = applyToChallengeData(d, { kind: "upsert", table: "days", row: { id: "d1", challenge_id: "c", date: "2026-11-30", day_number: 1, no_alcohol: true } });
    d = applyToChallengeData(d, { kind: "upsert", table: "days", row: { id: "d1", challenge_id: "c", date: "2026-11-30", day_number: 1, mood: "🔥" } });
    expect(d.days[0]).toMatchObject({ no_alcohol: true, mood: "🔥" });
  });
});
