import { describe, expect, it } from "vitest";
import { changeLine, clampCentre, makePair, pairForDay, type Shot } from "./compare";

const shot = (date: string, o: Partial<Shot> = {}): Shot => ({ date, dayNumber: 1, mood: null, weight: null, front: "f", side: "s", ...o });
const a = shot("2026-12-01", { weight: 190.6 });
const b = shot("2026-12-10");
const c = shot("2027-01-12", { weight: 182.2 });

describe("pairForDay", () => {
  it("puts the earliest day against the chosen day", () => {
    expect(pairForDay([c, b, a], b.date)).toEqual({ before: a, after: b, angle: "front" });
  });
  it("compares the earliest day with the newest", () => {
    expect(pairForDay([c, b, a], a.date)).toEqual({ before: a, after: c, angle: "front" });
  });
  it("uses side photos when the fronts don't match up", () => {
    expect(pairForDay([shot(b.date, { front: null }), a], b.date)?.angle).toBe("side");
    expect(pairForDay([b, shot(a.date, { front: null })], b.date)?.angle).toBe("side");
  });
  it("is null with nothing to compare against", () => {
    expect(pairForDay([a], a.date)).toBeNull();
    expect(pairForDay([a, b], "2026-01-01")).toBeNull();
  });
});

describe("changeLine", () => {
  it("shows days and weight change", () => {
    expect(changeLine({ before: a, after: c })).toBe("42 days · −8.4 lb");
    expect(changeLine({ before: shot("2026-12-01", { weight: 180 }), after: shot("2026-12-02", { weight: 181.5 }) })).toBe("1 day · +1.5 lb");
    expect(changeLine({ before: shot("2026-12-01", { weight: 180 }), after: shot("2026-12-03", { weight: 180 }) })).toBe("2 days · Same weight");
  });
  it("leaves weight out unless both days have one", () => expect(changeLine({ before: a, after: b })).toBe("9 days"));
  it("handles the same day twice", () => expect(changeLine({ before: a, after: a })).toBe("Same day"));
});

it("makePair puts the earlier day first", () => expect(makePair(c, a, "side")).toEqual({ before: a, after: c, angle: "side" }));

it("clampCentre stops at the photo's edges", () => {
  expect(clampCentre(0, 0.4)).toBeCloseTo(0.2);
  expect(clampCentre(0.5, 0.4)).toBe(0.5);
  expect(clampCentre(1, 0.4)).toBeCloseTo(0.8);
  expect(clampCentre(0.1, 1.3)).toBe(0.5);
});
