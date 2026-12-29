"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cx, XIcon } from "./ui";

const ZOOM = 2.5;

/**
 * Full-screen photo. Native <dialog> for focus trapping, Esc and the back gesture.
 * Double-tap (or double-click) zooms in around that point; drag to pan; double-tap again to fit.
 * Tapping the dark area around the photo closes it.
 */
export function PhotoViewer({
  open,
  onClose,
  src,
  alt,
  caption,
  sub,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  src: string | null | undefined;
  alt: string;
  caption?: ReactNode;
  sub?: ReactNode;
  /** buttons along the bottom (Replace, Delete…) */
  actions?: ReactNode;
}) {
  return (
    <ViewerDialog open={open} onClose={onClose} label={alt}>
      {open && <Stage src={src} alt={alt} caption={caption} sub={sub} actions={actions} onClose={onClose} />}
    </ViewerDialog>
  );
}

/** The full-screen black <dialog> shared by the photo and comparison viewers. */
export function ViewerDialog({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={label}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-black p-0 text-white backdrop:bg-black"
    >
      {children}
    </dialog>
  );
}

function Stage({ src, alt, caption, sub, actions, onClose }: { src: string | null | undefined; alt: string; caption?: ReactNode; sub?: ReactNode; actions?: ReactNode; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [zoomed, setZoomed] = useState(false);
  const focus = useRef({ x: 0.5, y: 0.5 });
  const lastTap = useRef(0);

  // Keep the tapped spot under the finger when zooming in.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !zoomed) return;
    el.scrollLeft = focus.current.x * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = focus.current.y * el.scrollHeight - el.clientHeight / 2;
  }, [zoomed]);

  function onImageClick(e: React.MouseEvent<HTMLImageElement>) {
    const r = shownRect(e.currentTarget, zoomed);
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    // When fitted, the <img> box fills the stage; a tap in the letterbox around the photo closes.
    if (!zoomed && (x < 0 || x > 1 || y < 0 || y > 1)) {
      lastTap.current = 0;
      return onClose();
    }
    const now = Date.now();
    const isDouble = now - lastTap.current < 320 || e.detail >= 2;
    lastTap.current = isDouble ? 0 : now;
    if (!isDouble) return;
    focus.current = { x, y };
    setZoomed((z) => !z);
  }

  return (
    <div className="flex h-full flex-col pt-safe pb-safe">
      <div className="flex items-center gap-3 px-4 py-2">
        <div className="min-w-0 flex-1">
          {caption && <p className="truncate font-display text-lg uppercase leading-tight">{caption}</p>}
          {sub && <p className="line-clamp-2 text-sm text-white/70">{sub}</p>}
        </div>
        <button type="button" onClick={onClose} autoFocus className="grid size-12 shrink-0 place-items-center rounded-full bg-white/15 active:bg-white/25" aria-label="Close photo">
          <XIcon className="size-6" />
        </button>
      </div>

      <div
        ref={box}
        onClick={(e) => e.target === e.currentTarget && !zoomed && onClose()}
        className={cx("relative min-h-0 flex-1", zoomed ? "overflow-auto" : "overflow-hidden")}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- private signed URL
          <img
            src={src}
            alt={alt}
            onClick={onImageClick}
            draggable={false}
            className={cx("select-none", zoomed ? "max-w-none" : "absolute inset-0 size-full object-contain p-2")}
            style={zoomed ? { width: `${ZOOM * 100}%` } : undefined}
          />
        ) : (
          <p className="grid h-full place-items-center text-sm text-white/70">Loading…</p>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <p className="text-xs text-white/60">{zoomed ? "Double-tap to fit" : "Double-tap to zoom"}</p>
        {actions && <div className="flex gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** Pill button styled for the dark viewer. */
export function ViewerButton({ onClick, children, tone = "plain" }: { onClick: () => void; children: ReactNode; tone?: "plain" | "danger" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx("inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold", tone === "danger" ? "bg-red-500/85 text-white" : "bg-white/15 text-white active:bg-white/25")}
    >
      {children}
    </button>
  );
}

/** Where the picture itself sits inside an <img> (object-contain letterboxes it when fitted). */
function shownRect(img: HTMLImageElement, zoomed: boolean) {
  const box = img.getBoundingClientRect();
  if (zoomed || !img.naturalWidth || !img.naturalHeight) return box;
  const pad = 8; // p-2
  const w = box.width - pad * 2;
  const h = box.height - pad * 2;
  const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight);
  const width = img.naturalWidth * scale;
  const height = img.naturalHeight * scale;
  return { left: box.left + pad + (w - width) / 2, top: box.top + pad + (h - height) / 2, width, height };
}
