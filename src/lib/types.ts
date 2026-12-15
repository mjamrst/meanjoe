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
  reading_done: boolean;
  pages_read: number | null;
  book_id: string | null;
  passage: string | null;
  mood: string | null;
  /** daily weigh-in in pounds; optional */
  weight_lb?: number | null;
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
  water: WaterEntry[];
  photos: ProgressPhoto[];
}
