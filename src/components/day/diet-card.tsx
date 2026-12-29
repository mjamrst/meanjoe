"use client";
import type { DayActions } from "@/lib/day-actions";
import { dayTotals } from "@/lib/nutrition";
import type { CategoryStatus } from "@/lib/rules";
import { mealLogged } from "@/lib/rules";
import { MEALS, type Meal, type MealKind, type Snack } from "@/lib/types";
import { useSyncExternalStore } from "react";
import { CheckIcon, CheckRow, PlateIcon, Segmented, Textarea } from "../ui";
import { CategoryCard, useAutosave } from "./category-card";
import { DietSummary } from "./diet-summary";
import { fromFavorite, NutritionPanel } from "./nutrition-panel";
import { PhotoPicker } from "./photo-picker";
import { Snacks } from "./snacks";

const COLOR = "var(--c-diet)";
const LABEL: Record<MealKind, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" };

export function DietCard({ date, plan, meals, snacks, activeCalories, noAlcohol, followed, fasted, status, actions }: { date: string; plan: string; meals: Meal[]; snacks: Snack[]; activeCalories: number | null; noAlcohol: boolean; followed: boolean; fasted: boolean; status: CategoryStatus; actions: DayActions }) {
  const [mode, setMode] = useDietMode();
  const followedRow = (
    <CheckRow checked={followed} onChange={(v) => void actions.patchDay({ diet_followed: v })} label="Stuck to the plan today" sub="Every bite on plan. Zero cheats." color={COLOR} />
  );
  // Fasting and eating breakfast are either/or: a breakfast with anything in it hides the
  // fast, and a fast hides the empty breakfast. If both were saved, show both to fix.
  const breakfast = meals.find((m) => m.meal === "breakfast");
  const ateBreakfast = mealLogged(breakfast) || !!breakfast?.nutrition?.items.length;
  const fastRow = (fasted || !ateBreakfast) && (
    <CheckRow checked={fasted} onChange={(v) => void actions.patchDay({ breakfast_fasted: v })} label="Fasted through breakfast" sub="Intermittent fasting. Counts as breakfast." color={COLOR} />
  );
  return (
    <CategoryCard id="diet" icon={<PlateIcon className="size-6" />} title="Diet" color={COLOR} status={status} summary="Clean plate club. Zero cheats.">
      <Segmented value={mode} onChange={setMode} options={[{ value: "quick", label: "Quick" }, { value: "detailed", label: "Detailed" }]} />
      {plan && (
        <p className="rounded-xl border-l-4 bg-surface-2 p-3 text-sm" style={{ borderColor: COLOR }}>
          <span className="block text-xs font-semibold uppercase tracking-wide text-muted">The plan</span>
          {plan}
        </p>
      )}
      {mode === "quick" ? (
        <>
          {fastRow}
          {followedRow}
        </>
      ) : (
        <>
          <DietSummary totals={dayTotals({ meals, snacks })} active={activeCalories} actions={actions} />
          {fastRow}
          {MEALS.filter((kind) => kind !== "breakfast" || !fasted || ateBreakfast).map((kind) => (
            <MealRow key={kind} kind={kind} meal={meals.find((m) => m.meal === kind)} actions={actions} />
          ))}
          <Snacks date={date} snacks={snacks} actions={actions} />
          {/* Checked off the quick way? Show it here too, so it can be unchecked. */}
          {followed && followedRow}
        </>
      )}
      <CheckRow checked={noAlcohol} onChange={(v) => void actions.patchDay({ no_alcohol: v })} label="No alcohol today" sub="Not a drop. Not a sip." color={COLOR} />
      <p className="text-xs text-muted">
        {mode === "quick" ? "Want calories and meal photos? Switch to Detailed. Nothing you logged is lost." : "Log all three meals (a breakfast fast counts as one), or switch to Quick and just check it off."}
      </p>
    </CategoryCard>
  );
}

// Which Diet view this phone shows. Saved on the device; Quick unless chosen otherwise.
type DietMode = "quick" | "detailed";
const MODE_KEY = "mj-diet-mode";
const modeListeners = new Set<() => void>();
function readMode(): DietMode {
  try {
    return localStorage.getItem(MODE_KEY) === "detailed" ? "detailed" : "quick";
  } catch {
    return "quick";
  }
}
function useDietMode(): [DietMode, (m: DietMode) => void] {
  const mode = useSyncExternalStore(
    (cb) => {
      modeListeners.add(cb);
      return () => void modeListeners.delete(cb);
    },
    readMode,
    () => "quick" as const,
  );
  const set = (m: DietMode) => {
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {}
    modeListeners.forEach((l) => l());
  };
  return [mode, set];
}

function MealRow({ kind, meal, actions }: { kind: MealKind; meal: Meal | undefined; actions: DayActions }) {
  const notes = useAutosave(meal?.notes ?? "", (v) => actions.saveMealNotes(kind, v));
  const logged = mealLogged(meal);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-3">
        <div className="w-24 shrink-0">
          <PhotoPicker
            path={meal?.photo_path}
            label={LABEL[kind]}
            sub={meal?.notes?.trim() || undefined}
            aspect="aspect-square"
            color={COLOR}
            onPick={(blob) => actions.setMealPhoto(kind, blob)}
            onRemove={() => void actions.setMealPhoto(kind, null)}
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="flex items-center gap-1.5 font-semibold">
            {LABEL[kind]}
            {logged && (
              <span className="grid size-4 place-items-center rounded-full text-white" style={{ background: COLOR }}>
                <CheckIcon className="size-2.5" />
              </span>
            )}
          </p>
          <Textarea
            rows={2}
            maxLength={2000}
            placeholder="What'd you eat?"
            value={notes.value}
            onChange={(e) => notes.onChange(e.target.value)}
            onBlur={() => void notes.flush()}
            className="py-2 text-sm"
            aria-label={`${LABEL[kind]} notes`}
          />
        </div>
      </div>
      <NutritionPanel
        table="meals"
        entryId={meal?.id}
        label={LABEL[kind]}
        photoPath={meal?.photo_path ?? null}
        notes={notes.value}
        nutrition={meal?.nutrition ?? null}
        flushNotes={notes.flush}
        onSave={(nutrition) => actions.patchMeal(kind, { nutrition })}
        onFavorite={(f) => {
          const fav = fromFavorite(f);
          // Keep a photo already on this meal, and don't flag the numbers as out of date for it.
          return actions.patchMeal(kind, { ...fav, nutrition: { ...fav.nutrition, basis: { ...fav.nutrition.basis, photo_path: meal?.photo_path ?? null } } });
        }}
      />
    </div>
  );
}
