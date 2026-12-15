"use client";
import { useRef, useState, type ReactNode } from "react";
import { prepareImage, usePhotoUrl } from "@/lib/photos";
import { PhotoViewer, ViewerButton } from "../photo-viewer";
import { CameraIcon, cx, Spinner, TrashIcon } from "../ui";

/**
 * Empty: tap to add a photo. Filled: tap to view it full screen; the small camera
 * button replaces it. No `capture` attribute, so iOS offers Take Photo,
 * Photo Library, and Choose File.
 */
export function PhotoPicker({
  path,
  label,
  onPick,
  onRemove,
  aspect = "aspect-[3/4]",
  color,
  caption,
  sub,
}: {
  path: string | null | undefined;
  label: string;
  onPick: (blob: Blob) => Promise<void> | void;
  onRemove?: () => void;
  aspect?: string;
  color: string;
  /** title shown in the full-screen viewer (defaults to the label) */
  caption?: ReactNode;
  /** smaller line under the caption in the viewer */
  sub?: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState(false);
  const { url, loading } = usePhotoUrl(path);
  const choose = () => input.current?.click();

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

  const corner = "absolute top-1.5 grid size-9 place-items-center rounded-full bg-black/55 text-white";

  return (
    <div className="flex flex-col gap-1">
      <div className={cx("relative overflow-hidden rounded-2xl border border-border bg-surface-2", aspect)}>
        <button
          type="button"
          onClick={() => (url ? setViewing(true) : choose())}
          className="absolute inset-0 grid place-items-center"
          aria-label={url ? `View ${label} photo` : `Add ${label} photo`}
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
        {url && !busy && (
          <button type="button" onClick={choose} className={cx(corner, "left-1.5")} aria-label={`Replace ${label} photo`}>
            <CameraIcon className="size-4" />
          </button>
        )}
        {url && onRemove && !busy && (
          <button type="button" onClick={onRemove} className={cx(corner, "right-1.5")} aria-label={`Remove ${label} photo`}>
            <TrashIcon className="size-4" />
          </button>
        )}
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
      <input ref={input} type="file" accept="image/*,.heic,.heif" className="hidden" onChange={(e) => void handle(e.target.files?.[0])} />
      <PhotoViewer
        open={viewing && !!url}
        onClose={() => setViewing(false)}
        src={url}
        alt={`${label} photo`}
        caption={caption ?? label}
        sub={sub}
        actions={
          <>
            <ViewerButton
              onClick={() => {
                setViewing(false);
                choose();
              }}
            >
              <CameraIcon className="size-4" /> Replace
            </ViewerButton>
            {onRemove && (
              <ViewerButton
                tone="danger"
                onClick={() => {
                  setViewing(false);
                  onRemove();
                }}
              >
                <TrashIcon className="size-4" /> Delete
              </ViewerButton>
            )}
          </>
        }
      />
    </div>
  );
}
