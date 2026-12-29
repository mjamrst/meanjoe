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

export interface KbExercise {
  id: string;
  name: string;
  reps: number;
  per_side: boolean;
}

export interface KbRoutine {
  user_id: string;
  sets: number;
  exercises: KbExercise[];
}

/** What was actually done in one kettlebell workout. Frozen at log time. */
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
