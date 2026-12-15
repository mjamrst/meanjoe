"use client";
import Link from "next/link";
import { useState } from "react";
import type { DayActions } from "@/lib/day-actions";
import type { CategoryStatus } from "@/lib/rules";
import { formatWeight, type WeighIn } from "@/lib/stats";
import type { ProgressPhoto } from "@/lib/types";
import { CameraIcon, cx, Input } from "../ui";
import { CategoryCard, useAutosave } from "./category-card";
import { PhotoPicker } from "./photo-picker";

const COLOR = "var(--c-photo)";
const MOODS = ["💪", "🔥", "😤", "😊", "😴", "🥵", "🧊", "🦾"];

/** "" → null (cleared); a sane number → rounded to 0.1; anything else → undefined (don't save). */
function parseWeight(v: string): number | null | undefined {
  const t = v.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 50 || n > 800) return undefined;
  return Math.round(n * 10) / 10;
}

export function PhotoCard({
  photos,
  mood,
  weight,
  previous,
  dayNumber,
  status,
  actions,
}: {
  photos: ProgressPhoto[];
  mood: string | null;
  weight: number | null;
  /** the most recent weigh-in before this day, with its challenge day number */
  previous: (WeighIn & { dayNumber: number }) | null;
  dayNumber: number;
  status: CategoryStatus;
  actions: DayActions;
}) {
  const moodField = useAutosave(mood ?? "", (v) => void actions.patchDay({ mood: v.trim() || null }));
  const weightField = useAutosave(weight == null ? "" : formatWeight(weight), (v) => {
    const w = parseWeight(v);
    if (w !== undefined) void actions.patchDay({ weight_lb: w });
  });
  const [editing, setEditing] = useState(false);
  const typed = parseWeight(weightField.value);
  const invalid = typed === undefined && !editing;
  const dayLabel = dayNumber >= 1 ? `Day ${dayNumber}` : null;
  const captionFor = (angle: string) => [dayLabel, angle, weight != null ? `${formatWeight(weight)} lb` : null].filter(Boolean).join(" · ");
  return (
    <CategoryCard id="photo" icon={<CameraIcon className="size-6" />} title="Progress photo" color={COLOR} status={status} summary={mood ? `Feeling ${mood}` : "Film day done."}>
      <div className="grid grid-cols-2 gap-3">
        {(["front", "side"] as const).map((angle) => (
          <PhotoPicker
            key={angle}
            path={photos.find((p) => p.angle === angle)?.path}
            label={angle === "front" ? "Front" : "Side"}
            caption={captionFor(angle === "front" ? "Front" : "Side")}
            sub={mood ? `Feeling ${mood}` : undefined}
            color={COLOR}
            onPick={(blob) => actions.setProgressPhoto(angle, blob)}
            onRemove={() => void actions.setProgressPhoto(angle, null)}
          />
        ))}
      </div>
      <div className="-mt-2 flex items-center justify-between gap-2 text-xs text-muted">
        <p>Private to you. Never shared, never public.</p>
        <Link href="/photos" className="min-h-9 shrink-0 content-center underline-offset-4 hover:underline">
          Film room →
        </Link>
      </div>
      <div>
        <label htmlFor="weigh-in" className="mb-1.5 block text-sm font-medium">
          Weigh-in <span className="font-normal text-muted">(optional)</span>
        </label>
        <div className="relative w-40">
          <Input
            id="weigh-in"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            maxLength={6}
            placeholder="0.0"
            value={weightField.value}
            onChange={(e) => weightField.onChange(e.target.value.replace(/[^\d.,]/g, ""))}
            onFocus={() => setEditing(true)}
            onBlur={() => {
              setEditing(false);
              weightField.flush();
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="pr-10 text-lg font-semibold tabular-nums"
          />
          <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-sm text-muted">lb</span>
        </div>
        <p className={cx("mt-1 text-xs", invalid ? "text-danger" : "text-muted")} aria-live="polite">
          {typed === undefined ? (invalid ? "Enter a weight between 50 and 800 lb." : "\u00a0") : typed == null ? (previous ? `Last weigh-in: ${formatWeight(previous.weight)} lb on Day ${previous.dayNumber}.` : "Step on the scale. Same time each day keeps it honest.") : weightDelta(typed, previous)}
        </p>
      </div>
      <div>
        <p className="mb-1.5 text-sm font-medium">Mood</p>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {MOODS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                moodField.onChange(m);
                moodField.flush();
              }}
              className={cx("grid size-11 place-items-center rounded-xl text-xl transition active:scale-90", moodField.value === m ? "ring-2" : "bg-surface-2")}
              style={moodField.value === m ? { background: `color-mix(in srgb, ${COLOR} 18%, transparent)`, ["--tw-ring-color" as string]: COLOR } : undefined}
              aria-label={`Mood ${m}`}
            >
              {m}
            </button>
          ))}
        </div>
        <Input maxLength={40} placeholder="Or one word: locked-in, sore, unstoppable…" value={moodField.value} onChange={(e) => moodField.onChange(e.target.value)} onBlur={moodField.flush} aria-label="Mood" />
      </div>
    </CategoryCard>
  );
}

function weightDelta(now: number, previous: (WeighIn & { dayNumber: number }) | null) {
  if (!previous) return "First weigh-in. That's your baseline.";
  const diff = Math.round((now - previous.weight) * 10) / 10;
  if (diff === 0) return `Even with Day ${previous.dayNumber}.`;
  return `${diff < 0 ? "▼" : "▲"} ${formatWeight(Math.abs(diff))} lb since Day ${previous.dayNumber}`;
}
