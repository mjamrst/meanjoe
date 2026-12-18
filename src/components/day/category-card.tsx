"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { CategoryStatus } from "@/lib/rules";
import { Bar, Card, CheckIcon, ChevronIcon, cx } from "../ui";

export const CATEGORY_META = {
  workouts: { title: "Workouts", color: "var(--c-workouts)" },
  diet: { title: "Diet", color: "var(--c-diet)" },
  water: { title: "Water", color: "var(--c-water)" },
  reading: { title: "Reading", color: "var(--c-reading)" },
  photo: { title: "Progress photo", color: "var(--c-photo)" },
} as const;

export function CategoryCard({
  id,
  icon,
  title,
  color,
  status,
  summary,
  children,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  color: string;
  status: CategoryStatus;
  summary?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(!status.done);
  // Play the "done" burst only when the category flips to done while you watch,
  // never on first render (so reloading a finished day stays calm).
  const [wasDone, setWasDone] = useState(status.done);
  const [burst, setBurst] = useState(0);
  if (status.done !== wasDone) {
    setWasDone(status.done);
    if (status.done) setBurst((n) => n + 1);
  }
  return (
    <Card id={id} className="relative scroll-mt-4 overflow-hidden">
      {burst > 0 && (
        <span key={`g${burst}`} aria-hidden className="animate-glow pointer-events-none absolute inset-0 rounded-card" style={{ boxShadow: `inset 0 0 0 3px ${color}`, background: `color-mix(in srgb, ${color} 8%, transparent)` }} />
      )}
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-3 p-4 text-left">
        <span
          className={cx("relative grid size-11 shrink-0 place-items-center rounded-2xl transition", status.done && "text-white")}
          style={{ background: status.done ? color : `color-mix(in srgb, ${color} 15%, transparent)`, color: status.done ? undefined : color }}
        >
          {status.done ? <CheckIcon key={burst} className={cx("size-6", burst > 0 && "animate-pop")} /> : icon}
          {burst > 0 && <span key={`r${burst}`} aria-hidden className="animate-burst pointer-events-none absolute inset-0 rounded-2xl border-2" style={{ borderColor: color }} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="font-display text-lg uppercase tracking-wide">{title}</span>
            {status.done && (
              <span className="rounded-full px-2 py-0.5 text-[11px] font-bold uppercase text-white" style={{ background: color }}>
                Done
              </span>
            )}
          </span>
          <span className="block truncate text-sm text-muted">{status.done ? summary : (status.missing[0] ?? summary)}</span>
        </span>
        <ChevronIcon className={cx("size-5 shrink-0 text-muted transition-transform", open && "rotate-90")} />
      </button>
      <div className="px-4">
        <Bar value={status.progress} color={color} />
      </div>
      {open && <div className="flex flex-col gap-4 p-4 pt-4 animate-fade-up">{children}</div>}
      {!open && <div className="h-4" />}
    </Card>
  );
}

/**
 * Debounced autosave for free text. Local state wins while typing; pending edits are
 * flushed on blur, unmount, and when the page is hidden, so nothing typed is dropped.
 */
export function useAutosave(initial: string, save: (v: string) => void | Promise<void>, delay = 700) {
  const [value, setValue] = useState(initial);
  const [seen, setSeen] = useState(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);
  const saveRef = useRef(save);
  const lastSave = useRef<void | Promise<void>>(undefined);
  useEffect(() => {
    saveRef.current = save;
  });

  // Adopt server/other-device changes when the user isn't mid-edit.
  if (initial !== seen) {
    setSeen(initial);
    if (pending.current === null) setValue(initial);
  }

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current !== null) {
      const v = pending.current;
      pending.current = null;
      lastSave.current = saveRef.current(v);
    }
    // Resolves when the newest save is queued (even if blur already triggered it).
    return Promise.resolve(lastSave.current);
  }, []);

  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      void flush();
    };
  }, [flush]);

  return {
    value,
    onChange(v: string) {
      setValue(v);
      pending.current = v;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, delay);
    },
    flush,
  };
}
