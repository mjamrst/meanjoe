"use client";
import { useRef, useState } from "react";
import { prepareImage, usePhotoUrl } from "@/lib/photos";
import { CameraIcon, cx, Spinner, TrashIcon } from "../ui";

/**
 * Tap to add a photo. No `capture` attribute, so iOS offers Take Photo,
 * Photo Library, and Choose File.
 */
export function PhotoPicker({
  path,
  label,
  onPick,
  onRemove,
  aspect = "aspect-[3/4]",
  color,
}: {
  path: string | null | undefined;
  label: string;
  onPick: (blob: Blob) => Promise<void> | void;
  onRemove?: () => void;
  aspect?: string;
  color: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { url, loading } = usePhotoUrl(path);

  async function handle(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await prepareImage(file);
      await onPick(blob);
    } catch (e) {
      setError(e instanceof Error && e.message ? "Couldn't read that photo. Try another." : "Couldn't read that photo.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className={cx("relative overflow-hidden rounded-2xl border border-border bg-surface-2", aspect)}>
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="absolute inset-0 grid place-items-center"
          aria-label={path ? `Replace ${label} photo` : `Add ${label} photo`}
        >
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={`${label} photo`} className="size-full object-cover" />
          ) : busy || loading ? (
            <Spinner className="size-6 text-muted" />
          ) : (
            <span className="flex flex-col items-center gap-1 text-muted">
              <span className="grid size-11 place-items-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}>
                <CameraIcon className="size-6" />
              </span>
              <span className="text-xs font-medium">{label}</span>
            </span>
          )}
        </button>
        {busy && url && (
          <div className="absolute inset-0 grid place-items-center bg-black/40">
            <Spinner className="size-6 text-white" />
          </div>
        )}
        {url && onRemove && !busy && (
          <button
            type="button"
            onClick={onRemove}
            className="absolute right-1.5 top-1.5 grid size-9 place-items-center rounded-full bg-black/55 text-white"
            aria-label={`Remove ${label} photo`}
          >
            <TrashIcon className="size-4" />
          </button>
        )}
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
      <input ref={input} type="file" accept="image/*,.heic,.heif" className="hidden" onChange={(e) => void handle(e.target.files?.[0])} />
    </div>
  );
}
