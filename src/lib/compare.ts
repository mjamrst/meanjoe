/** Picking and describing a before/after pair of progress photos. Pure and unit-tested. */
import { diffDays } from "./dates";
import { formatWeight } from "./stats";
import type { PhotoAngle } from "./types";

export interface Shot {
  date: string;
  dayNumber: number;
  mood: string | null;
  weight: number | null;
  front: string | null;
  side: string | null;
}

export interface Pair {
  before: Shot;
  after: Shot;
  angle: PhotoAngle;
}

/** The earlier day is always "before", whichever order they were picked in. */
export function makePair(a: Shot, b: Shot, angle: PhotoAngle): Pair {
  return a.date <= b.date ? { before: a, after: b, angle } : { before: b, after: a, angle };
}

/**
 * The pair for a Timeline day: that day against the earliest day with the same angle, or
 * against the newest when it is itself the earliest. Front first, then side. Null when no
 * other day has a matching photo.
 */
export function pairForDay(shots: Shot[], date: string): Pair | null {
  const day = shots.find((s) => s.date === date);
  if (!day) return null;
  for (const angle of ["front", "side"] as const) {
    if (!day[angle]) continue;
    const others = shots.filter((s) => s[angle] && s.date !== date).sort((a, b) => a.date.localeCompare(b.date));
    if (!others.length) continue;
    const other = others[0].date < date ? others[0] : others[others.length - 1];
    return makePair(day, other, angle);
  }
  return null;
}

/** "42 days · −8.4 lb"; the weight part only when both days have a weigh-in. */
export function changeLine({ before, after }: Pick<Pair, "before" | "after">): string {
  const days = diffDays(after.date, before.date);
  const parts = [days === 0 ? "Same day" : `${days} day${days === 1 ? "" : "s"}`];
  if (days !== 0 && before.weight != null && after.weight != null) {
    const d = Math.round((after.weight - before.weight) * 10) / 10;
    parts.push(d === 0 ? "Same weight" : `${d < 0 ? "−" : "+"}${formatWeight(Math.abs(d))} lb`);
  }
  return parts.join(" · ");
}

export const ZOOM = 2.5;

/**
 * Keep the zoom centre (0–1 across the photo) where the photo still fills its frame.
 * `visible` is how much of the photo the frame shows at once (0–1).
 */
export function clampCentre(n: number, visible: number): number {
  const edge = Math.min(1, visible) / 2;
  return Math.min(1 - edge, Math.max(edge, n));
}
