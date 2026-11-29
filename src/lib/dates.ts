/** Calendar-date helpers. Dates are plain "YYYY-MM-DD" strings, never UTC instants. */

export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Today's calendar date in the given IANA zone (defaults to the device's zone). */
export function todayIn(tz?: string, now: Date = new Date()): string {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(now); // en-CA formats as YYYY-MM-DD
}

function toUTC(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(date: string, n: number): string {
  const t = new Date(toUTC(date) + n * 86_400_000);
  return t.toISOString().slice(0, 10);
}

export function diffDays(a: string, b: string): number {
  return Math.round((toUTC(a) - toUTC(b)) / 86_400_000);
}

export function isValidDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && addDays(s, 0) === s;
}

/** 1-based challenge day number for a date (may be <1 or >length if outside). */
export function dayNumberFor(startDate: string, date: string): number {
  return diffDays(date, startDate) + 1;
}

export function dateForDayNumber(startDate: string, n: number): string {
  return addDays(startDate, n - 1);
}

export function weekdayShort(date: string): string {
  return new Date(toUTC(date)).toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" });
}

export function formatLong(date: string): string {
  return new Date(toUTC(date)).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Combine a calendar date and an "HH:MM" local time into an ISO instant using the device zone. */
export function localDateTimeToISO(date: string, hhmm: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm).toISOString();
}

export function isoToLocalHHMM(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
