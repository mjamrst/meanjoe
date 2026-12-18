"use client";
import type { DayActions } from "@/lib/day-actions";
import { dayTotals } from "@/lib/nutrition";
import type { CategoryStatus } from "@/lib/rules";
import { mealLogged } from "@/lib/rules";
import { MEALS, type Meal, type MealKind, type Snack } from "@/lib/types";
import { CheckIcon, CheckRow, PlateIcon, Textarea } from "../ui";
import { CategoryCard, useAutosave } from "./category-card";
import { DietSummary } from "./diet-summary";
import { fromFavorite, NutritionPanel } from "./nutrition-panel";
import { PhotoPicker } from "./photo-picker";
import { Snacks } from "./snacks";

const COLOR = "var(--c-diet)";
const LABEL: Record<MealKind, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" };

export function DietCard({ date, plan, meals, snacks, activeCalories, noAlcohol, status, actions }: { date: string; plan: string; meals: Meal[]; snacks: Snack[]; activeCalories: number | null; noAlcohol: boolean; status: CategoryStatus; actions: DayActions }) {
  return (
    <CategoryCard id="diet" icon={<PlateIcon className="size-6" />} title="Diet" color={COLOR} status={status} summary="Clean plate club. Zero cheats.">
      {plan && (
        <p className="rounded-xl border-l-4 bg-surface-2 p-3 text-sm" style={{ borderColor: COLOR }}>
          <span className="block text-xs font-semibold uppercase tracking-wide text-muted">The plan</span>
          {plan}
        </p>
      )}
      <DietSummary totals={dayTotals({ meals, snacks })} active={activeCalories} actions={actions} />
      {MEALS.map((kind) => (
        <MealRow key={kind} kind={kind} meal={meals.find((m) => m.meal === kind)} actions={actions} />
      ))}
      <Snacks date={date} snacks={snacks} actions={actions} />
      <CheckRow checked={noAlcohol} onChange={(v) => void actions.patchDay({ no_alcohol: v })} label="No alcohol today" sub="Not a drop. Not a sip." color={COLOR} />
    </CategoryCard>
  );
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
