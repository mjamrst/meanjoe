/** Holidays that get a little graphic on the Month and Season tiles. Decoration only: no effect on rules or badges. */

export type HolidayId =
  | "new-years-day"
  | "mlk-day"
  | "valentines-day"
  | "presidents-day"
  | "st-patricks-day"
  | "easter"
  | "mothers-day"
  | "memorial-day"
  | "juneteenth"
  | "fathers-day"
  | "independence-day"
  | "labor-day"
  | "october-holiday"
  | "halloween"
  | "veterans-day"
  | "thanksgiving"
  | "christmas-eve"
  | "christmas"
  | "new-years-eve";

export interface Holiday {
  id: HolidayId;
  name: string;
}

const SUN = 0;
const MON = 1;
const THU = 4;

const pad = (n: number) => String(n).padStart(2, "0");
const weekday = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day)).getUTCDay();

/** Same date every year. */
const on = (month: number, day: number) => () => `${pad(month)}-${pad(day)}`;

/** The nth given weekday of a month, e.g. the 4th Thursday of November. */
const nth = (n: number, dow: number, month: number) => (year: number) =>
  `${pad(month)}-${pad(1 + ((dow - weekday(year, month, 1) + 7) % 7) + (n - 1) * 7)}`;

/** The last Monday of May (May has 31 days). */
const lastMondayOfMay = (year: number) => `05-${pad(31 - ((weekday(year, 5, 31) - MON + 7) % 7))}`;

/** Western Easter Sunday (the standard Gregorian calculation). */
function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const l = (32 + 2 * e + 2 * i - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${pad(Math.floor(n / 31))}-${pad((n % 31) + 1)}`;
}

/** Each holiday and its "MM-DD" in a given year. If two share a day, the earlier entry wins. */
export const HOLIDAYS: Array<Holiday & { when: (year: number) => string }> = [
  { id: "new-years-day", name: "New Year's Day", when: on(1, 1) },
  { id: "mlk-day", name: "MLK Day", when: nth(3, MON, 1) },
  { id: "valentines-day", name: "Valentine's Day", when: on(2, 14) },
  { id: "presidents-day", name: "Presidents' Day", when: nth(3, MON, 2) },
  { id: "st-patricks-day", name: "St. Patrick's Day", when: on(3, 17) },
  { id: "easter", name: "Easter", when: easter },
  { id: "mothers-day", name: "Mother's Day", when: nth(2, SUN, 5) },
  { id: "memorial-day", name: "Memorial Day", when: lastMondayOfMay },
  { id: "juneteenth", name: "Juneteenth", when: on(6, 19) }, // some years this is also Father's Day
  { id: "fathers-day", name: "Father's Day", when: nth(3, SUN, 6) },
  { id: "independence-day", name: "Independence Day", when: on(7, 4) },
  { id: "labor-day", name: "Labor Day", when: nth(1, MON, 9) },
  { id: "october-holiday", name: "Columbus Day / Indigenous Peoples' Day", when: nth(2, MON, 10) },
  { id: "halloween", name: "Halloween", when: on(10, 31) },
  { id: "veterans-day", name: "Veterans Day", when: on(11, 11) },
  { id: "thanksgiving", name: "Thanksgiving", when: nth(4, THU, 11) },
  { id: "christmas-eve", name: "Christmas Eve", when: on(12, 24) },
  { id: "christmas", name: "Christmas", when: on(12, 25) },
  { id: "new-years-eve", name: "New Year's Eve", when: on(12, 31) },
];

/** The holiday on a "YYYY-MM-DD" date, in any year. */
export function holidayFor(date: string): Holiday | null {
  const year = Number(date.slice(0, 4));
  const monthDay = date.slice(5);
  const found = HOLIDAYS.find((h) => h.when(year) === monthDay);
  return found ? { id: found.id, name: found.name } : null;
}
