"use client";
import { useState } from "react";
import type { DayActions } from "@/lib/day-actions";
import { useFavorites } from "@/lib/data";
import { isoToLocalHHMM, localDateTimeToISO, todayIn } from "@/lib/dates";
import type { Snack } from "@/lib/types";
import { Button, Input, PlusIcon, Textarea, TrashIcon } from "../ui";
import { useAutosave } from "./category-card";
import { FavoriteButton, fromFavorite, NutritionPanel } from "./nutrition-panel";
import { PhotoPicker } from "./photo-picker";

const COLOR = "var(--c-diet)";

/** Any number of snacks, including none. Never required and never part of the diet rule. */
export function Snacks({ date, snacks, actions }: { date: string; snacks: Snack[]; actions: DayActions }) {
  const favorites = useFavorites();
  const [showFavorites, setShowFavorites] = useState(false);
  // Now for today; mid-afternoon when filling in a past day.
  const defaultTime = () => (date === todayIn() ? new Date().toISOString() : localDateTimeToISO(date, "15:00"));
  return (
    <section aria-label="Snacks" className="flex flex-col gap-4 border-t border-border pt-4">
      <div>
        <p className="font-semibold">Snacks <span className="font-normal text-muted">(optional)</span></p>
        <p className="text-xs text-muted">Drinks with calories go here too, like a latte or a shake.</p>
      </div>
      {snacks.map((s, i) => (
        <SnackRow key={s.id} n={i + 1} date={date} snack={s} actions={actions} />
      ))}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => void actions.addSnack({ eaten_at: defaultTime() })}>
          <PlusIcon className="size-4" /> Add snack
        </Button>
        {!!favorites.data?.length && (
          <Button size="sm" variant="ghost" aria-expanded={showFavorites} onClick={() => setShowFavorites(!showFavorites)}>
            {showFavorites ? "Hide favorites" : "Add from favorites"}
          </Button>
        )}
      </div>
      {showFavorites && favorites.data?.map((f) => <FavoriteButton key={f.id} f={f} onPick={() => void actions.addSnack({ ...fromFavorite(f), eaten_at: defaultTime() })} />)}
    </section>
  );
}

function SnackRow({ n, date, snack, actions }: { n: number; date: string; snack: Snack; actions: DayActions }) {
  const notes = useAutosave(snack.notes ?? "", (v) => actions.patchSnack(snack, { notes: v }));
  const [confirm, setConfirm] = useState(false);
  const label = `Snack ${n}`;
  const empty = !snack.photo_path && !notes.value.trim() && !snack.nutrition;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-3">
        <div className="w-24 shrink-0">
          <PhotoPicker
            path={snack.photo_path}
            label={label}
            sub={snack.notes?.trim() || undefined}
            aspect="aspect-square"
            color={COLOR}
            onPick={(blob) => actions.setSnackPhoto(snack, blob)}
            onRemove={() => void actions.setSnackPhoto(snack, null)}
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">{label}</p>
            <Button size="sm" variant="danger" aria-label={`Delete ${label}`} onClick={() => (empty ? void actions.deleteSnack(snack) : setConfirm(true))}>
              <TrashIcon className="size-4" />
            </Button>
          </div>
          <Input
            type="time"
            value={isoToLocalHHMM(snack.eaten_at)}
            onChange={(e) => e.target.value && void actions.patchSnack(snack, { eaten_at: localDateTimeToISO(date, e.target.value) })}
            className="py-2 text-sm"
            aria-label={`${label} time`}
          />
          <Textarea
            rows={2}
            maxLength={2000}
            placeholder="Handful of almonds and a banana"
            value={notes.value}
            onChange={(e) => notes.onChange(e.target.value)}
            onBlur={() => void notes.flush()}
            className="py-2 text-sm"
            aria-label={`${label} notes`}
          />
        </div>
      </div>
      {confirm && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-danger/10 p-3 text-sm">
          <span className="mr-auto">Delete this snack and its photo?</span>
          <Button size="sm" variant="danger" onClick={() => void actions.deleteSnack(snack)}>Delete</Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>Keep</Button>
        </div>
      )}
      <NutritionPanel
        table="snacks"
        entryId={snack.id}
        label={label}
        photoPath={snack.photo_path}
        notes={notes.value}
        nutrition={snack.nutrition}
        flushNotes={notes.flush}
        onSave={(nutrition) => actions.patchSnack(snack, { nutrition })}
      />
    </div>
  );
}
