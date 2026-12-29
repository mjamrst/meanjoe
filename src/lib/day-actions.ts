"use client";
import { useAuth, useWrite, cdKey, booksKey } from "./data";
import { dayNumberFor } from "./dates";
import { newId, stableId } from "./ids";
import type { Op } from "./outbox";
import { photoPath } from "./photos";
import type { Book, Challenge, DayBundle, DayRow, MealKind, Nutrition, PhotoAngle, Snack, Workout } from "./types";

type Patch = Partial<Pick<DayRow, "no_alcohol" | "diet_followed" | "breakfast_fasted" | "reading_done" | "pages_read" | "book_id" | "passage" | "mood" | "weight_lb" | "active_calories">>;
type EntryPatch = { notes?: string; nutrition?: Nutrition | null };

export function useDayActions(challenge: Challenge, date: string, bundle: DayBundle) {
  const write = useWrite();
  const { user } = useAuth();
  const key = cdKey(challenge.id);
  // Prefer the id of the row that already exists; derive a stable one for new days so
  // two devices creating the same day offline converge on one row.
  const dayId = async () => bundle.day?.id ?? stableId(challenge.id, date);
  const mealId = async (d: string, meal: MealKind) => bundle.meals.find((m) => m.meal === meal)?.id ?? stableId(d, meal);

  const base = async () => ({ id: await dayId(), challenge_id: challenge.id, date, day_number: dayNumberFor(challenge.start_date, date) });

  /** Parent day row must exist before any child row (FK). Idempotent. */
  async function withDay(ops: Op[]) {
    const all: Op[] = bundle.day ? ops : [{ kind: "upsert", table: "days", row: await base() }, ...ops];
    await write(all.map((op) => ({ op, cacheKey: op.kind === "upload" || op.kind === "remove" ? undefined : key })));
  }

  return {
    /** The day this screen is about, for Workout Mode to save to later. */
    dayRef: base,
    async patchDay(patch: Patch) {
      await write([{ op: { kind: "upsert", table: "days", row: { ...(await base()), ...patch } }, cacheKey: key }]);
    },

    async addWater(ounces: number, label: string | null) {
      const id = newId();
      await withDay([{ kind: "upsert", table: "water_entries", row: { id, day_id: await dayId(), ounces, label, logged_at: new Date().toISOString() } }]);
      return id;
    },
    async deleteWater(id: string) {
      await write([{ op: { kind: "delete", table: "water_entries", match: { id } }, cacheKey: key }]);
    },

    async saveWorkout(w: Omit<Workout, "day_id" | "user_id" | "created_at">) {
      await withDay([{ kind: "upsert", table: "workouts", row: { ...w, day_id: await dayId() } }]);
    },
    async deleteWorkout(id: string) {
      await write([{ op: { kind: "delete", table: "workouts", match: { id } }, cacheKey: key }]);
    },

    /** Only the fields passed are written, so saving numbers never touches the photo. */
    async patchMeal(meal: MealKind, patch: EntryPatch) {
      const d = await dayId();
      await withDay([{ kind: "upsert", table: "meals", row: { id: await mealId(d, meal), day_id: d, meal, ...patch } }]);
    },
    async saveMealNotes(meal: MealKind, notes: string) {
      const d = await dayId();
      await withDay([{ kind: "upsert", table: "meals", row: { id: await mealId(d, meal), day_id: d, meal, notes } }]);
    },
    async setMealPhoto(meal: MealKind, blob: Blob | null) {
      const d = await dayId();
      const old = bundle.meals.find((m) => m.meal === meal)?.photo_path;
      const ops: Op[] = [];
      let path: string | null = null;
      if (blob) {
        path = photoPath(user!.id, challenge.id, date, `meal-${meal}`);
        ops.push({ kind: "upload", path, blob, contentType: "image/jpeg" });
      }
      ops.push({ kind: "upsert", table: "meals", row: { id: await mealId(d, meal), day_id: d, meal, photo_path: path } });
      if (old) ops.push({ kind: "remove", paths: [old] });
      await withDay(ops);
    },

    async addSnack(init: EntryPatch & { eaten_at: string }) {
      const row = { id: newId(), day_id: await dayId(), photo_path: null, notes: null, nutrition: null, ...init };
      await withDay([{ kind: "upsert", table: "snacks", row }]);
    },
    async patchSnack(s: Snack, patch: EntryPatch & { eaten_at?: string }) {
      await withDay([{ kind: "upsert", table: "snacks", row: { id: s.id, day_id: s.day_id, ...patch } }]);
    },
    async setSnackPhoto(s: Snack, blob: Blob | null) {
      const ops: Op[] = [];
      let path: string | null = null;
      if (blob) {
        path = photoPath(user!.id, challenge.id, date, "snack");
        ops.push({ kind: "upload", path, blob, contentType: "image/jpeg" });
      }
      ops.push({ kind: "upsert", table: "snacks", row: { id: s.id, day_id: s.day_id, photo_path: path } });
      if (s.photo_path) ops.push({ kind: "remove", paths: [s.photo_path] });
      await withDay(ops);
    },
    async deleteSnack(s: Snack) {
      const ops: Op[] = [{ kind: "delete", table: "snacks", match: { id: s.id } }];
      if (s.photo_path) ops.push({ kind: "remove", paths: [s.photo_path] });
      await withDay(ops);
    },

    async setProgressPhoto(angle: PhotoAngle, blob: Blob | null) {
      const d = await dayId();
      const existing = bundle.photos.find((p) => p.angle === angle);
      const id = existing?.id ?? (await stableId(d, angle));
      const ops: Op[] = [];
      if (blob) {
        const path = photoPath(user!.id, challenge.id, date, angle);
        ops.push({ kind: "upload", path, blob, contentType: "image/jpeg" });
        ops.push({ kind: "upsert", table: "progress_photos", row: { id, day_id: d, angle, path } });
      } else {
        ops.push({ kind: "delete", table: "progress_photos", match: { id } });
      }
      if (existing) ops.push({ kind: "remove", paths: [existing.path] });
      await withDay(ops);
    },

    async addBook(title: string, author: string, existing: Book[]): Promise<string> {
      const match = existing.find((b) => b.title.trim().toLowerCase() === title.trim().toLowerCase() && b.author.trim().toLowerCase() === author.trim().toLowerCase());
      if (match) return match.id;
      const id = newId();
      await write([{ op: { kind: "upsert", table: "books", row: { id, title: title.trim(), author: author.trim(), created_at: new Date().toISOString() } }, cacheKey: booksKey }]);
      return id;
    },
  };
}

export type DayActions = ReturnType<typeof useDayActions>;
