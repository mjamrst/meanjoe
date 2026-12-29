"use client";
import { useEffect, useRef, useState } from "react";
import { changeLine, clampCentre, ZOOM, type Pair, type Shot } from "@/lib/compare";
import { composeComparison, saveImage } from "@/lib/compare-image";
import { formatLong } from "@/lib/dates";
import { formatWeight } from "@/lib/stats";
import { ViewerButton, ViewerDialog } from "../photo-viewer";
import { cx, XIcon } from "../ui";

type UrlFn = (path: string | null | undefined) => string | undefined;

/** Room kept under the photos for their labels; matches the 5rem in the layout below. */
const LABELS_PX = 80;

/** Full-screen before/after. Zooming or dragging either photo moves both together. */
export function CompareViewer({ pair, url, onChange, onClose }: { pair: Pair | null; url: UrlFn; onChange: (p: Pair) => void; onClose: () => void }) {
  return (
    <ViewerDialog open={!!pair} onClose={onClose} label="Before and after comparison">
      {pair && <Stage key={`${pair.before.date}|${pair.after.date}|${pair.angle}`} pair={pair} url={url} onChange={onChange} onClose={onClose} />}
    </ViewerDialog>
  );
}

function Stage({ pair, url, onChange, onClose }: { pair: Pair; url: UrlFn; onChange: (p: Pair) => void; onClose: () => void }) {
  const { before, after, angle } = pair;
  const beforeUrl = url(before[angle]);
  const afterUrl = url(after[angle]);
  const other = angle === "front" ? "side" : "front";

  // Centre of the zoomed view, 0–1 across the photo. Null when fitted.
  const [centre, setCentre] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const lastTap = useRef(0);
  const stage = useRef<HTMLDivElement>(null);

  // Turning the phone changes the frame, so start again from the fitted view.
  useEffect(() => {
    const reset = () => setCentre(null);
    window.addEventListener("resize", reset);
    return () => window.removeEventListener("resize", reset);
  }, []);

  /** Clamp to the zoomed frame, which grows to the full height available (minus the labels). */
  function clamp(c: { x: number; y: number }, paneWidth: number) {
    const photoHeight = (paneWidth * ZOOM * 4) / 3;
    const frameHeight = (stage.current?.clientHeight ?? 0) - LABELS_PX;
    return { x: clampCentre(c.x, 1 / ZOOM), y: clampCentre(c.y, Math.min(frameHeight, photoHeight) / photoHeight) };
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary) return;
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
    if (centre) e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || !e.isPrimary) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    drag.current = { x: e.clientX, y: e.clientY, moved: true };
    if (!centre) return;
    const r = e.currentTarget.getBoundingClientRect();
    setCentre((c) => c && clamp({ x: c.x - dx / (r.width * ZOOM), y: c.y - dy / ((r.width * ZOOM * 4) / 3) }, r.width));
  }
  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || !e.isPrimary) return;
    drag.current = null;
    if (d.moved) {
      lastTap.current = 0;
      return;
    }
    const now = Date.now();
    const isDouble = now - lastTap.current < 320;
    lastTap.current = isDouble ? 0 : now;
    if (!isDouble) return;
    const r = e.currentTarget.getBoundingClientRect();
    setCentre(centre ? null : clamp({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }, r.width));
  }

  // Made as soon as the view opens: iPhones only allow the share sheet right after a tap,
  // so the picture has to be ready by then.
  const [made, setMade] = useState<{ file?: File; error?: string }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!beforeUrl || !afterUrl) return;
    let stale = false;
    composeComparison(pair, beforeUrl, afterUrl).then(
      (file) => !stale && setMade({ file }),
      () => !stale && setMade({ error: "Couldn't make the image. Check your connection." }),
    );
    return () => {
      stale = true;
    };
  }, [pair, beforeUrl, afterUrl, attempt]);

  function onSave() {
    if (made.file) {
      const { file } = made;
      void saveImage(file).catch(() => setMade({ file, error: "Couldn't save the image. Try again." }));
    } else if (made.error) {
      setMade({});
      setAttempt((n) => n + 1);
    }
  }

  const pane = (s: Shot, title: string, src: string | undefined) => (
    <figure className="min-w-0 flex-1">
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (drag.current = null)}
        className={cx("relative select-none overflow-hidden bg-white/5", centre ? "h-[calc(100cqh-5rem)] cursor-grab touch-none" : "aspect-[3/4] touch-manipulation")}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- private signed URL
          <img
            src={src}
            alt={`${title}: Day ${s.dayNumber} ${angle}`}
            draggable={false}
            className={cx("object-cover", centre ? "absolute left-1/2 top-1/2 aspect-[3/4] max-w-none" : "size-full")}
            style={centre ? { width: `${ZOOM * 100}%`, transform: `translate(${-centre.x * 100}%, ${-centre.y * 100}%)` } : undefined}
          />
        ) : (
          <p className="grid h-full place-items-center text-sm text-white/70">Loading…</p>
        )}
      </div>
      <figcaption className="px-1 pt-2 text-center">
        <p className="font-display text-xs uppercase tracking-widest text-[#ffb81c]">{title}</p>
        <p className="whitespace-nowrap font-display text-lg uppercase leading-tight landscape:text-base">
          Day {s.dayNumber}
          {s.weight != null && ` · ${formatWeight(s.weight)} lb`}
        </p>
        <p className="truncate text-xs text-white/70">{formatLong(s.date)}</p>
      </figcaption>
    </figure>
  );

  return (
    <div className="flex h-full flex-col pt-safe pb-safe">
      <div className="flex items-center gap-3 px-4 py-2">
        <p className="min-w-0 flex-1 truncate font-display text-2xl uppercase leading-tight text-[#ffb81c]">{changeLine(pair)}</p>
        <button type="button" onClick={onClose} autoFocus className="grid size-12 shrink-0 place-items-center rounded-full bg-white/15 active:bg-white/25" aria-label="Close comparison">
          <XIcon className="size-6" />
        </button>
      </div>

      {/* As wide as the screen allows while the 3:4 photos and their labels still fit the height. */}
      <div ref={stage} className="grid min-h-0 flex-1 place-items-center overflow-hidden [container-type:size]">
        <div className="flex w-[min(100cqw,calc((100cqh-5rem)*1.5))] gap-0.5">
          {pane(before, "Before", beforeUrl)}
          <div aria-hidden className="w-0.5 shrink-0 bg-[#ffb81c]" />
          {pane(after, "After", afterUrl)}
        </div>
      </div>

      <div className="flex flex-col gap-2 px-4 py-3">
        {made.error && <p role="alert" className="text-sm text-red-300">{made.error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-white/60">{centre ? "Drag to look around. Double-tap to fit" : "Double-tap to zoom both"}</p>
          <div className="flex gap-2">
            {before[other] && after[other] && <ViewerButton onClick={() => onChange({ ...pair, angle: other })}>{other === "front" ? "Show front" : "Show side"}</ViewerButton>}
            <ViewerButton onClick={onSave}>{made.file ? "Save image" : made.error ? "Try again" : "Preparing…"}</ViewerButton>
          </div>
        </div>
      </div>
    </div>
  );
}
