/** Gamification rules: per-day badges, milestones, streak trophies. Pure and unit-tested. */
import { dateForDayNumber } from "./dates";
import { dayStatus, longestStreak, waterTotal, WORKOUT_MIN_MINUTES, type DayStatus } from "./rules";
import { MEALS, type Challenge, type DayBundle } from "./types";

// ---------------------------------------------------------------------------
// Per-day badges
// ---------------------------------------------------------------------------
export interface Badge {
  id: string;
  emoji: string;
  name: string;
  desc: string;
}

type DayBadgeRule = Badge & { test: (b: DayBundle, s: DayStatus) => boolean };

const longOnes = (b: DayBundle) => b.workouts.filter((w) => w.duration_min >= WORKOUT_MIN_MINUTES);

export const DAY_BADGES: DayBadgeRule[] = [
  { id: "perfect", emoji: "🏈", name: "Perfect Day", desc: "All five done", test: (_b, s) => s.done },
  {
    id: "early",
    emoji: "🌅",
    name: "Early Bird",
    desc: "A 45-minute workout started before 7 AM",
    test: (b) => longOnes(b).some((w) => new Date(w.started_at).getHours() < 7),
  },
  {
    id: "fresh-air",
    emoji: "🌲",
    name: "Fresh Air",
    desc: "Both workouts outdoors",
    test: (b) => longOnes(b).filter((w) => w.outdoor).length >= 2,
  },
  { id: "long-haul", emoji: "⏱️", name: "Long Haul", desc: "A 90-minute session", test: (b) => b.workouts.some((w) => w.duration_min >= 90) },
  { id: "overtime-water", emoji: "🌊", name: "Overtime Hydration", desc: "160+ oz of water", test: (b) => waterTotal(b.water) >= 160 },
  { id: "bookworm", emoji: "📚", name: "Bookworm", desc: "25+ pages read", test: (b) => !!b.day?.reading_done && (b.day.pages_read ?? 0) >= 25 },
  {
    id: "food-film",
    emoji: "📸",
    name: "Game Film",
    desc: "Photos of all three meals",
    test: (b) => MEALS.every((m) => !!b.meals.find((x) => x.meal === m)?.photo_path),
  },
];

export function dayBadges(b: DayBundle, s: DayStatus = dayStatus(b)): Badge[] {
  return DAY_BADGES.filter((r) => r.test(b, s)).map(({ id, emoji, name, desc }) => ({ id, emoji, name, desc }));
}

// ---------------------------------------------------------------------------
// Milestones (won on that day number)
// ---------------------------------------------------------------------------
export interface Milestone extends Badge {
  day: number;
  final: boolean;
  line: string;
}

const MILESTONE_DEFS: Array<Omit<Milestone, "day" | "final"> & { day: number }> = [
  { day: 1, id: "kickoff", emoji: "🏈", name: "Kickoff", desc: "Win Day 1", line: "The hardest snap is the first one. You took it." },
  { day: 7, id: "chains", emoji: "⛓️", name: "Moving the Chains", desc: "Win Day 7", line: "A full week. Keep the drive alive." },
  { day: 25, id: "ground-game", emoji: "🪨", name: "Ground Game", desc: "Win Day 25", line: "Twenty-five days of three yards and a cloud of dust." },
  { day: 50, id: "fourth-quarter", emoji: "⏳", name: "Fourth Quarter", desc: "Win Day 50", line: "Fifty down. This is where it's won." },
];

export function milestones(lengthDays: number): Milestone[] {
  const mid = MILESTONE_DEFS.filter((m) => m.day < lengthDays).map((m) => ({ ...m, final: false }));
  return [
    ...mid,
    {
      day: lengthDays,
      id: "gold-jacket",
      emoji: "🧥",
      name: "Gold Jacket",
      desc: `Win Day ${lengthDays}`,
      line: `${lengthDays} days. No days off. Hall of Fame stuff.`,
      final: true,
    },
  ];
}

export function milestoneFor(dayNumber: number, lengthDays: number): Milestone | null {
  return milestones(lengthDays).find((m) => m.day === dayNumber) ?? null;
}

// ---------------------------------------------------------------------------
// Streak trophies (longest run of won days)
// ---------------------------------------------------------------------------
export const STREAK_TROPHIES: Array<Badge & { days: number }> = [
  { days: 3, id: "streak-3", emoji: "🔥", name: "Heating Up", desc: "3 days won in a row" },
  { days: 10, id: "streak-10", emoji: "🧱", name: "Brick Wall", desc: "10 days won in a row" },
  { days: 30, id: "streak-30", emoji: "🦾", name: "Iron Thirty", desc: "30 days won in a row" },
];

// ---------------------------------------------------------------------------
// The shelf
// ---------------------------------------------------------------------------
export interface TrophyCase {
  milestones: Array<Milestone & { earned: boolean; date: string }>;
  streaks: Array<Badge & { days: number; earned: boolean }>;
  dayBadges: Array<Badge & { count: number }>;
  earnedCount: number;
}

export function trophyCase(c: Pick<Challenge, "start_date" | "length_days">, bundles: Map<string, DayBundle>, today: string): TrophyCase {
  const counts = new Map<string, number>();
  const won = new Set<string>();
  const last = dateForDayNumber(c.start_date, c.length_days);
  for (const [date, b] of bundles) {
    if (date < c.start_date || date > last || date > today) continue;
    const s = dayStatus(b);
    if (s.done) won.add(date);
    for (const badge of dayBadges(b, s)) counts.set(badge.id, (counts.get(badge.id) ?? 0) + 1);
  }
  const end = today < last ? today : last;
  const best = end >= c.start_date ? longestStreak(won, c.start_date, end) : 0;

  const ms = milestones(c.length_days).map((m) => {
    const date = dateForDayNumber(c.start_date, m.day);
    return { ...m, date, earned: won.has(date) };
  });
  const streaks = STREAK_TROPHIES.filter((t) => t.days <= c.length_days).map((t) => ({ ...t, earned: best >= t.days }));
  const dayBadgeList = DAY_BADGES.map(({ id, emoji, name, desc }) => ({ id, emoji, name, desc, count: counts.get(id) ?? 0 }));
  return {
    milestones: ms,
    streaks,
    dayBadges: dayBadgeList,
    earnedCount: ms.filter((m) => m.earned).length + streaks.filter((s) => s.earned).length + dayBadgeList.filter((d) => d.count > 0).length,
  };
}
