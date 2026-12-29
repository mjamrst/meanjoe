export type WorkoutType = "walk" | "run" | "bike" | "weights" | "hybrid";
export type MealKind = "breakfast" | "lunch" | "dinner";
export type PhotoAngle = "front" | "side";
export type ChallengeStatus = "active" | "completed" | "abandoned";
export type Category = "diet" | "workouts" | "water" | "reading" | "photo";

export const CATEGORIES: Category[] = ["workouts", "diet", "water", "reading", "photo"];
export const MEALS: MealKind[] = ["breakfast", "lunch", "dinner"];
export const WORKOUT_TYPES: WorkoutType[] = ["walk", "run", "bike", "weights", "hybrid"];

export interface Challenge {
  id: string;
  user_id: string;
  name: string;
  start_date: string; // YYYY-MM-DD
  length_days: number;
  timezone: string;
  diet_plan: string;
  status: ChallengeStatus;
  created_at: string;
  ended_at: string | null;
}

export interface DayRow {
  id: string;
  user_id?: string;
  challenge_id: string;
  date: string;
  day_number: number;
  no_alcohol: boolean;
  /** quick check-off: "stuck to the plan today"; an alternative to logging every meal */
  diet_followed?: boolean;
  /** intermittent fasting: skipped breakfast on purpose; counts as breakfast in the diet rule */
  breakfast_fasted?: boolean;
  reading_done: boolean;
  pages_read: number | null;
  book_id: string | null;
  passage: string | null;
  mood: string | null;
  /** daily weigh-in in pounds; optional */
  weight_lb?: number | null;
  /** typed in from Apple Health; reference only, never part of the calorie budget */
  active_calories?: number | null;
  updated_at?: string;
}

export type RoutineKind = "straight" | "circuit";

export interface RoutineExercise {
  id: string;
  name: string;
  /** ignored for circuits, where the routine's rounds apply */
  sets: number;
  /** wording only: "3 sets" or "3 rounds" */
  count_as: "sets" | "rounds";
  /** free text, so ranges work: "6–8 per side", "30–45 seconds" */
  target: string;
  /** free text: "35 lb", "two 35s", "bodyweight" */
  weight: string;
  cue: string;
  // Workout Mode timing. All optional: blank means "work it out" (see timingOf in workout-mode.ts).
  /** seconds of rest after each set */
  rest_sec?: number | null;
  /** counted by the clock instead of by reps */
  timed?: boolean | null;
  hold_min?: number | null;
  hold_max?: number | null;
  /** a timed hold runs once per side */
  per_side?: boolean | null;
  /** every minute on the minute: one set at the top of each minute */
  emom?: boolean | null;
  /** exercises sharing a letter are done back to back as rounds */
  group?: string | null;
}

/** A person's own workout plan. Private to them (enforced by the database). */
export interface Routine {
  id: string;
  user_id?: string;
  name: string;
  note: string;
  kind: RoutineKind;
  rounds: number;
  rest: string;
  /** circuits: seconds between rounds; null = default */
  round_rest_sec?: number | null;
  /** usual day, 0 = Sunday; null = no usual day */
  weekday: number | null;
  position: number;
  exercises: RoutineExercise[];
  archived_at: string | null;
  created_at: string;
}

export type CountUnit = "reps" | "sec" | "min";

export interface RoutineLogExercise {
  name: string;
  count_as: "sets" | "rounds";
  target: string;
  target_weight: string;
  cue: string;
  /** what was actually used */
  weight: string;
  /** null when the target has nothing to count */
  unit: CountUnit | null;
  sets: Array<{ done: boolean; count: number | null }>;
}

/** What was actually done in one routine workout. A frozen copy: later routine edits never reach it. */
export interface RoutineLog {
  routine_id: string;
  routine_name: string;
  kind: RoutineKind;
  rest: string;
  note: string;
  exercises: RoutineLogExercise[];
}

/** The original kettlebell log format. Kept so older workouts stay viewable; new ones use RoutineLog. */
export interface KbSnapshot {
  sets: number;
  exercises: Array<{
    name: string;
    per_side: boolean;
    weight_lb: number | null;
    reps: number[]; // one entry per set
  }>;
}

export interface Workout {
  id: string;
  user_id?: string;
  day_id: string;
  type: WorkoutType;
  started_at: string; // ISO
  duration_min: number;
  outdoor: boolean;
  notes: string | null;
  kb_snapshot: KbSnapshot | null;
  routine_log?: RoutineLog | null;
  created_at?: string;
}

export interface Meal {
  id: string;
  user_id?: string;
  day_id: string;
  meal: MealKind;
  photo_path: string | null;
  notes: string | null;
  nutrition?: Nutrition | null;
}

export interface FoodItem {
  name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

/** Calorie and macro numbers on a meal, snack or favorite. Informational only: no rule reads this. */
export interface Nutrition {
  items: FoodItem[];
  source: "ai" | "manual" | "favorite";
  /** true once the user has changed AI or favorite numbers by hand */
  adjusted: boolean;
  /** one line on what the estimate was unsure about */
  unsure: string | null;
  /** the photo and notes these numbers were based on, to spot later changes */
  basis: { photo_path: string | null; notes: string };
}

/** Snacks live apart from meals on purpose: nothing in rules.ts or badges.ts looks at them. */
export interface Snack {
  id: string;
  user_id?: string;
  day_id: string;
  eaten_at: string; // ISO
  photo_path: string | null;
  notes: string | null;
  nutrition: Nutrition | null;
}

export interface FoodFavorite {
  id: string;
  user_id?: string;
  name: string;
  notes: string | null;
  nutrition: Nutrition;
  created_at: string;
}

export interface NutritionSettings {
  user_id: string;
  calorie_target: number | null;
  protein_target_g: number | null;
}

export interface WaterContainer {
  id: string;
  user_id?: string;
  name: string;
  ounces: number;
  position: number;
}

export interface WaterEntry {
  id: string;
  user_id?: string;
  day_id: string;
  ounces: number;
  label: string | null;
  logged_at: string;
}

export interface ProgressPhoto {
  id: string;
  user_id?: string;
  day_id: string;
  angle: PhotoAngle;
  path: string;
}

export interface Book {
  id: string;
  user_id?: string;
  title: string;
  author: string;
}

/** Everything needed to render and score one calendar day. */
export interface DayBundle {
  date: string;
  day: DayRow | null;
  workouts: Workout[];
  meals: Meal[];
  snacks: Snack[];
  water: WaterEntry[];
  photos: ProgressPhoto[];
}
