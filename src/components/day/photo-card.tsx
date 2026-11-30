"use client";
import Link from "next/link";
import type { DayActions } from "@/lib/day-actions";
import type { CategoryStatus } from "@/lib/rules";
import type { ProgressPhoto } from "@/lib/types";
import { CameraIcon, cx, Input } from "../ui";
import { CategoryCard, useAutosave } from "./category-card";
import { PhotoPicker } from "./photo-picker";

const COLOR = "var(--c-photo)";
const MOODS = ["💪", "🔥", "😤", "😊", "😴", "🥵", "🧊", "🦾"];

export function PhotoCard({ photos, mood, status, actions }: { photos: ProgressPhoto[]; mood: string | null; status: CategoryStatus; actions: DayActions }) {
  const moodField = useAutosave(mood ?? "", (v) => void actions.patchDay({ mood: v.trim() || null }));
  return (
    <CategoryCard id="photo" icon={<CameraIcon className="size-6" />} title="Progress photo" color={COLOR} status={status} summary={mood ? `Feeling ${mood}` : "Film day done."}>
      <div className="grid grid-cols-2 gap-3">
        {(["front", "side"] as const).map((angle) => (
          <PhotoPicker
            key={angle}
            path={photos.find((p) => p.angle === angle)?.path}
            label={angle === "front" ? "Front" : "Side"}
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
