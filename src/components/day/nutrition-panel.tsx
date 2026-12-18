"use client";
import { useState } from "react";
import { favoritesKey, useAuth, useFavorites, useWrite } from "@/lib/data";
import { useEstimatesLeft } from "@/lib/estimates-left";
import { newId } from "@/lib/ids";
import { cleanItems, isStale, isUsersOwn, MAX_ITEMS, sumItems } from "@/lib/nutrition";
import { waitForSync } from "@/lib/outbox";
import type { FoodFavorite, FoodItem, Nutrition } from "@/lib/types";
import { Button, Chip, Field, Input, PlusIcon, Sheet, Spinner, TrashIcon } from "../ui";

export const whole = (n: number) => Math.round(n).toLocaleString();

/** A fresh log built from a favorite. No AI involved. */
export function fromFavorite(f: FoodFavorite): { notes: string; nutrition: Nutrition } {
  const notes = f.notes?.trim() || f.name;
  return { notes, nutrition: { ...f.nutrition, source: "favorite", adjusted: false, basis: { photo_path: null, notes } } };
}

interface EstimateReply {
  items?: FoodItem[];
  unsure?: string | null;
  basis?: Nutrition["basis"];
  message?: string;
  left?: number;
}

/**
 * Calories and macros for one meal or snack: estimate, edit by hand, or re-use a favorite.
 * Never replaces numbers the user made without a yes.
 */
export function NutritionPanel({
  table,
  entryId,
  label,
  photoPath,
  notes,
  nutrition,
  flushNotes,
  onSave,
  onFavorite,
}: {
  table: "meals" | "snacks";
  entryId: string | undefined;
  label: string;
  photoPath: string | null;
  /** notes as currently typed */
  notes: string;
  nutrition: Nutrition | null;
  flushNotes: () => Promise<void>;
  onSave: (n: Nutrition | null) => Promise<void>;
  /** when set, offers re-logging a favorite into this entry */
  onFavorite?: (f: FoodFavorite) => Promise<void>;
}) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, setLeft] = useEstimatesLeft();
  const [confirm, setConfirm] = useState(false);
  const [sheet, setSheet] = useState<"edit" | "save" | "pick" | null>(null);

  const current = nutrition?.items.length ? nutrition : null;
  const basis = { photo_path: photoPath, notes: notes.trim() };
  const hasInput = !!photoPath || !!basis.notes;
  const stale = !!current && hasInput && isStale(current, photoPath, notes);

  async function estimate() {
    setConfirm(false);
    setError(null);
    if (!navigator.onLine) return setError("You're offline. Estimates need a connection, but you can enter numbers by hand.");
    setBusy(true);
    try {
      // The server reads the saved entry, so wait for the photo and notes to land first.
      await flushNotes();
      if (!(await waitForSync(user!.id))) return setError("Your photo or notes haven't finished saving. Try again in a moment.");
      if (!entryId) return setError("That entry hasn't saved yet. Try again in a moment.");
      const res = await fetch("/api/estimate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ table, id: entryId }) });
      const reply = (await res.json().catch(() => null)) as EstimateReply | null;
      if (reply?.left != null) setLeft(reply.left);
      if (!res.ok || !reply?.items?.length || !reply.basis) return setError(reply?.message ?? "The estimate didn't work. Try again, or enter the numbers by hand.");
      await onSave({ items: reply.items, source: "ai", adjusted: false, unsure: reply.unsure ?? null, basis: reply.basis });
    } catch {
      setError("The estimate didn't work. Check your connection, or enter the numbers by hand.");
    } finally {
      setBusy(false);
    }
  }
  const ask = () => (isUsersOwn(current) ? setConfirm(true) : void estimate());

  return (
    <div className="flex flex-col gap-2" aria-busy={busy}>
      {current && <Numbers n={current} />}

      {busy ? (
        <p className="flex min-h-9 items-center gap-2 text-sm text-muted" role="status">
          <Spinner className="size-4" /> Estimating. This can take a few seconds.
        </p>
      ) : confirm ? (
        <div className="rounded-xl bg-surface-2 p-3 text-sm">
          <p>Replace your numbers with a new AI estimate?</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" onClick={() => void estimate()}>Replace them</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>Keep mine</Button>
          </div>
        </div>
      ) : stale ? (
        <div className="rounded-xl bg-surface-2 p-3 text-sm">
          <p>The photo or notes changed since these numbers.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={ask}>Re-estimate</Button>
            <Button size="sm" variant="ghost" onClick={() => void onSave({ ...current!, basis })}>Keep these numbers</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {!current && hasInput && <Button size="sm" onClick={ask}>Estimate calories</Button>}
          <Button size="sm" variant="secondary" onClick={() => setSheet("edit")}>{current ? "Edit" : "Enter by hand"}</Button>
          {current && hasInput && <Button size="sm" variant="ghost" onClick={ask}>Re-estimate</Button>}
          {current && <Button size="sm" variant="ghost" onClick={() => setSheet("save")}>Save favorite</Button>}
          {!current && onFavorite && <Button size="sm" variant="ghost" onClick={() => setSheet("pick")}>Favorites</Button>}
        </div>
      )}

      <div aria-live="polite">
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>

      <Sheet open={sheet === "edit"} onClose={() => setSheet(null)} title={`${label} numbers`}>
        <ItemEditor
          initial={current?.items ?? []}
          onSave={async (items) => {
            setSheet(null);
            setError(null);
            const source = current?.source ?? "manual";
            await flushNotes();
            await onSave(items.length ? { items, source, adjusted: source !== "manual", unsure: current?.unsure ?? null, basis } : null);
          }}
        />
      </Sheet>
      <Sheet open={sheet === "save"} onClose={() => setSheet(null)} title="Save favorite">
        {current && <SaveFavorite notes={basis.notes} nutrition={current} onDone={() => setSheet(null)} />}
      </Sheet>
      {onFavorite && (
        <Sheet open={sheet === "pick"} onClose={() => setSheet(null)} title={`Favorites for ${label.toLowerCase()}`}>
          <FavoritePicker
            replaces={!!basis.notes}
            onPick={async (f) => {
              setSheet(null);
              setError(null);
              await flushNotes();
              await onFavorite(f);
            }}
          />
        </Sheet>
      )}
    </div>
  );
}

function sourceLabel(n: Nutrition) {
  if (n.adjusted) return "Adjusted by me";
  return { ai: "AI estimate", manual: "Entered by me", favorite: "From favorites" }[n.source];
}

function Numbers({ n }: { n: Nutrition }) {
  const t = sumItems(n.items);
  return (
    <div className="rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="font-semibold">~{whole(t.calories)} cal</p>
        <Chip tone={n.adjusted ? "gold" : "muted"}>{sourceLabel(n)}</Chip>
      </div>
      <p className="text-xs text-muted">
        {whole(t.protein_g)} g protein · {whole(t.carbs_g)} g carbs · {whole(t.fat_g)} g fat
      </p>
      <ul className="mt-2 divide-y divide-border text-sm">
        {n.items.map((i, k) => (
          <li key={k} className="flex justify-between gap-3 py-1.5">
            <span className="min-w-0 break-words">
              {i.name}
              <span className="block text-xs text-muted">
                {whole(i.protein_g)}P · {whole(i.carbs_g)}C · {whole(i.fat_g)}F
              </span>
            </span>
            <span className="shrink-0 tabular-nums">{whole(i.calories)}</span>
          </li>
        ))}
      </ul>
      {n.unsure && <p className="mt-1 text-xs text-muted">Unsure about: {n.unsure}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Editing
// ---------------------------------------------------------------------------
type Draft = { key: string; name: string } & Record<(typeof NUMS)[number]["f"], string>;
const NUMS = [
  { f: "calories", label: "Calories" },
  { f: "protein_g", label: "Protein g" },
  { f: "carbs_g", label: "Carbs g" },
  { f: "fat_g", label: "Fat g" },
] as const;
const blank = (): Draft => ({ key: newId(), name: "", calories: "", protein_g: "", carbs_g: "", fat_g: "" });
const num = (s: string) => Number(s.replace(",", ".")) || 0;

function ItemEditor({ initial, onSave }: { initial: FoodItem[]; onSave: (items: FoodItem[]) => Promise<void> }) {
  const [rows, setRows] = useState<Draft[]>(() =>
    initial.length
      ? initial.map((i) => ({ key: newId(), name: i.name, calories: String(i.calories), protein_g: String(i.protein_g), carbs_g: String(i.carbs_g), fat_g: String(i.fat_g) }))
      : [blank()],
  );
  const patch = (key: string, p: Partial<Draft>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const used = rows.filter((r) => r.name.trim() || NUMS.some(({ f }) => r[f]));
  const items = cleanItems(used.map((r) => ({ name: r.name.trim() || "Food", calories: num(r.calories), protein_g: num(r.protein_g), carbs_g: num(r.carbs_g), fat_g: num(r.fat_g) })));
  const t = sumItems(items);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void onSave(items);
      }}
    >
      {rows.map((r, i) => (
        <fieldset key={r.key} className="rounded-xl border border-border p-3">
          <legend className="sr-only">Item {i + 1}</legend>
          <div className="flex gap-2">
            <Input value={r.name} maxLength={140} placeholder="Food and portion" onChange={(e) => patch(r.key, { name: e.target.value })} aria-label={`Item ${i + 1} name`} />
            <Button type="button" variant="danger" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} aria-label={`Remove ${r.name || `item ${i + 1}`}`}>
              <TrashIcon className="size-4" />
            </Button>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {NUMS.map(({ f, label }) => (
              <label key={f} className="text-xs text-muted">
                {label}
                <Input inputMode="decimal" maxLength={7} value={r[f]} placeholder="0" onChange={(e) => patch(r.key, { [f]: e.target.value.replace(/[^\d.,]/g, "") })} className="mt-1 px-2 text-center tabular-nums" />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {rows.length < MAX_ITEMS && (
        <Button type="button" variant="secondary" onClick={() => setRows([...rows, blank()])}>
          <PlusIcon /> Add item
        </Button>
      )}
      <p className="text-sm text-muted">
        Total: <b className="text-text">{whole(t.calories)} cal</b> · {whole(t.protein_g)} g protein · {whole(t.carbs_g)} g carbs · {whole(t.fat_g)} g fat
      </p>
      <Button type="submit">Save</Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Favorites
// ---------------------------------------------------------------------------
function SaveFavorite({ notes, nutrition, onDone }: { notes: string; nutrition: Nutrition; onDone: () => void }) {
  const write = useWrite();
  const [name, setName] = useState((notes || nutrition.items.map((i) => i.name).join(", ")).split("\n")[0].slice(0, 80));
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        const row = { id: newId(), name: name.trim(), notes: notes || null, nutrition, created_at: new Date().toISOString() };
        void write([{ op: { kind: "upsert", table: "food_favorites", row }, cacheKey: favoritesKey }]);
        onDone();
      }}
    >
      <Field label="Name" hint="Saves the notes and numbers, not the photo. Remove favorites in Playbook.">
        {(id) => <Input id={id} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Button type="submit" disabled={!name.trim()}>Save favorite</Button>
    </form>
  );
}

function FavoritePicker({ replaces, onPick }: { replaces: boolean; onPick: (f: FoodFavorite) => Promise<void> }) {
  const favorites = useFavorites();
  if (!favorites.data) return <p className="text-sm text-muted">{favorites.error ? "Couldn't load favorites. Check your connection." : "Loading…"}</p>;
  if (!favorites.data.length) return <p className="text-sm text-muted">No favorites yet. Log a meal or snack with numbers, then tap Save favorite.</p>;
  return (
    <div className="flex flex-col gap-2">
      {replaces && <p className="text-sm text-muted">Picking one replaces the notes you have there now.</p>}
      {favorites.data.map((f) => (
        <FavoriteButton key={f.id} f={f} onPick={() => void onPick(f)} />
      ))}
    </div>
  );
}

export function FavoriteButton({ f, onPick }: { f: FoodFavorite; onPick: () => void }) {
  const t = sumItems(f.nutrition.items);
  return (
    <button type="button" onClick={onPick} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl bg-surface-2 px-3 py-2 text-left transition active:scale-[0.99]">
      <span className="min-w-0 truncate font-medium">{f.name}</span>
      <span className="shrink-0 text-xs text-muted">
        {whole(t.calories)} cal · {whole(t.protein_g)} g protein
      </span>
    </button>
  );
}
