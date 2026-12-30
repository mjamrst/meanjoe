import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { holidayFor } from "./holidays";

const between = (start: string, days: number) =>
  Array.from({ length: days }, (_, i) => addDays(start, i)).flatMap((d) => {
    const h = holidayFor(d);
    return h ? [`${d} ${h.id}`] : [];
  });

describe("holidayFor", () => {
  it("finds exactly five holidays in a Dec 1 – Feb 13 season", () => {
    expect(between("2026-12-01", 75)).toEqual(["2026-12-24 christmas-eve", "2026-12-25 christmas", "2026-12-31 new-years-eve", "2027-01-01 new-years-day", "2027-01-18 mlk-day"]);
  });

  it("puts every holiday on the right day in 2027", () => {
    expect(between("2027-01-01", 365)).toEqual([
      "2027-01-01 new-years-day",
      "2027-01-18 mlk-day",
      "2027-02-14 valentines-day",
      "2027-02-15 presidents-day",
      "2027-03-17 st-patricks-day",
      "2027-03-28 easter",
      "2027-05-09 mothers-day",
      "2027-05-31 memorial-day",
      "2027-06-19 juneteenth",
      "2027-06-20 fathers-day",
      "2027-07-04 independence-day",
      "2027-09-06 labor-day",
      "2027-10-11 october-holiday",
      "2027-10-31 halloween",
      "2027-11-11 veterans-day",
      "2027-11-25 thanksgiving",
      "2027-12-24 christmas-eve",
      "2027-12-25 christmas",
      "2027-12-31 new-years-eve",
    ]);
  });

  it("moves the floating holidays with the calendar", () => {
    for (const d of ["2024-03-31", "2025-04-20", "2026-04-05", "2028-04-16", "2030-04-21", "2038-04-25"]) expect(holidayFor(d)?.id).toBe("easter");
    for (const d of ["2024-01-15", "2030-01-21"]) expect(holidayFor(d)?.id).toBe("mlk-day");
    for (const d of ["2026-05-25", "2028-05-29"]) expect(holidayFor(d)?.id).toBe("memorial-day");
    for (const d of ["2026-11-26", "2028-11-23"]) expect(holidayFor(d)?.id).toBe("thanksgiving");
  });

  it("shows Juneteenth when it lands on Father's Day", () => {
    expect(holidayFor("2033-06-19")?.id).toBe("juneteenth");
  });
});
