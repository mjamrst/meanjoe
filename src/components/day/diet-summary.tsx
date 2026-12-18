"use client";
import { useState } from "react";
import type { DayActions } from "@/lib/day-actions";
import { nutritionSettingsKey, useAuth, useNutritionSettings, useWrite } from "@/lib/data";
import { useEstimatesLeft } from "@/lib/estimates-left";
import { remainingCalories, type DayTotals } from "@/lib/nutrition";
import type { NutritionSettings } from "@/lib/types";
import { Bar, Button, Field, Input } from "../ui";
import { useAutosave } from "./category-card";
import { whole } from "./nutrition-panel";

const COLOR = "var(--c-diet)";

/** Today's numbers against the user's own targets. Informational: never affects the day. */
export function DietSummary({ totals, active, actions }: { totals: DayTotals; active: number | null; actions: DayActions }) {
  const settings = useNutritionSettings();
  const s = settings.data;
  const left = remainingCalories(s?.calorie_target, totals.calories);
  const protein = s?.protein_target_g;
  const [estimatesLeft] = useEstimatesLeft();
  return (
    <section aria-label="Estimated calories" className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-4">
      {s === null && (
        <div className="rounded-xl bg-surface p-3">
          <p className="font-semibold">Set your daily targets</p>
          <p className="mb-3 text-sm text-muted">Only you can see these. Leave one blank to skip it.</p>
          <TargetsForm settings={null} skippable />
        </div>
      )}
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="font-display text-4xl font-bold leading-none">~{whole(totals.calories)}</p>
          <p className="mt-1 text-xs text-muted">calories eaten (estimate)</p>
        </div>
        {left != null && (
          <div className="text-right">
            <p className="font-display text-2xl font-bold leading-none">{whole(Math.abs(left))}</p>
            <p className="mt-1 text-xs text-muted">{left >= 0 ? "left" : "over"}, of {whole(s!.calorie_target!)}</p>
          </div>
        )}
      </div>
      <div>
        <p className="mb-1.5 flex justify-between text-sm">
          <span>Protein (estimate)</span>
          <span className="tabular-nums">
            {whole(totals.protein_g)}{protein ? ` / ${whole(protein)}` : ""} g
          </span>
        </p>
        {protein && (
          <div role="progressbar" aria-label="Protein" aria-valuemin={0} aria-valuemax={protein} aria-valuenow={Math.min(protein, Math.round(totals.protein_g))} className="rounded-full bg-surface p-0.5">
            <Bar value={totals.protein_g / protein} color={COLOR} />
          </div>
        )}
      </div>
      <p className="text-xs text-muted">
        {whole(totals.carbs_g)} g carbs · {whole(totals.fat_g)} g fat. Meals plus snacks.
        {totals.uncounted > 0 && ` ${totals.uncounted} logged without numbers, so not counted.`}
        {estimatesLeft != null && ` ${estimatesLeft} AI estimate${estimatesLeft === 1 ? "" : "s"} left today.`}
      </p>
      <ActiveCalories value={active} actions={actions} />
    </section>
  );
}

function ActiveCalories({ value, actions }: { value: number | null; actions: DayActions }) {
  const field = useAutosave(value == null ? "" : String(value), (v) => {
    const n = v.trim() ? Math.min(20_000, Number(v)) : null;
    return actions.patchDay({ active_calories: n });
  });
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
      <label htmlFor="active-calories" className="text-sm">
        Active calories <span className="text-muted">(optional)</span>
        <span className="block text-xs text-muted">From Apple Health. For reference, not added to your budget.</span>
      </label>
      <div className="w-24 shrink-0">
        <Input
          id="active-calories"
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          maxLength={5}
          placeholder="0"
          value={field.value}
          onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ""))}
          onBlur={() => void field.flush()}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="text-center tabular-nums"
        />
      </div>
    </div>
  );
}

/** "" → null (no target); in range → number; anything else → undefined. */
function parseTarget(v: string, min: number, max: number): number | null | undefined {
  if (!v.trim()) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
}

export function TargetsForm({ settings, skippable }: { settings: NutritionSettings | null; skippable?: boolean }) {
  const { user } = useAuth();
  const write = useWrite();
  const [cal, setCal] = useState(settings?.calorie_target?.toString() ?? "");
  const [pro, setPro] = useState(settings?.protein_target_g?.toString() ?? "");
  const [saved, setSaved] = useState(false);
  const c = parseTarget(cal, 500, 10_000);
  const p = parseTarget(pro, 1, 500);
  const save = (calorie_target: number | null, protein_target_g: number | null) => {
    void write([{ op: { kind: "upsert", table: "nutrition_settings", row: { user_id: user!.id, calorie_target, protein_target_g } }, cacheKey: nutritionSettingsKey }]);
    setSaved(true);
  };
  const digits = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    set(e.target.value.replace(/\D/g, ""));
    setSaved(false);
  };
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (c !== undefined && p !== undefined) save(c, p);
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Calories a day" error={c === undefined ? "Use 500 to 10,000." : null}>
          {(id) => <Input id={id} inputMode="numeric" maxLength={5} placeholder="No target" value={cal} onChange={digits(setCal)} />}
        </Field>
        <Field label="Protein a day (g)" error={p === undefined ? "Use 1 to 500." : null}>
          {(id) => <Input id={id} inputMode="numeric" maxLength={3} placeholder="No target" value={pro} onChange={digits(setPro)} />}
        </Field>
      </div>
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={c === undefined || p === undefined || (skippable && c === null && p === null)}>Save targets</Button>
        {skippable && <Button type="button" size="sm" variant="ghost" onClick={() => save(null, null)}>No targets for me</Button>}
        {saved && !skippable && <span className="text-sm text-ok">Saved</span>}
      </div>
    </form>
  );
}
