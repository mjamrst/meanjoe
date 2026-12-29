"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import type { Badge, Milestone } from "@/lib/badges";
import { Button } from "./ui";

export type CelebrationData =
  | { kind: "day"; dayNumber: number; length: number; badges: Badge[] }
  | { kind: "milestone"; dayNumber: number; length: number; badges: Badge[]; milestone: Milestone }
  | {
      kind: "finale";
      dayNumber: number;
      length: number;
      badges: Badge[];
      milestone: Milestone;
      stats: { won: number; longest: number; gallons: number; pages: number };
    };

const DAY_LINES = [
  "That's a W.",
  "Ball game.",
  "Another one in the books.",
  "Chalk it up.",
  "Clock management: elite.",
  "Defense wins championships.",
  "No flags on that one.",
  "Film doesn't lie.",
  "Coach is nodding.",
  "Hit the showers.",
];

const COLORS = ["var(--gold)", "var(--c-diet)", "var(--c-water)", "var(--c-reading)", "var(--c-photo)", "var(--text)"];
const AUTO_CLOSE_MS = 3200;

/**
 * Full-screen celebration. Always skippable: tap anywhere, press Escape, or wait (day wins
 * close themselves). Confetti is decorative and hidden when reduced motion is on.
 */
export function Celebration({ data, onClose }: { data: CelebrationData; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    const t = data.kind === "day" ? setTimeout(() => onCloseRef.current(), AUTO_CLOSE_MS) : null;
    return () => {
      window.removeEventListener("keydown", onKey);
      if (t) clearTimeout(t);
    };
  }, [data.kind]);

  const pieces = data.kind === "day" ? 36 : 72;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebration-title"
      onClick={onClose}
      className="animate-fade fixed inset-0 z-50 grid place-items-center overflow-hidden bg-bg/85 p-6 backdrop-blur-sm"
    >
      <Confetti pieces={pieces} />

      <div className="relative flex max-w-sm flex-col items-center text-center">
        {data.kind !== "day" && (
          <p className="animate-pop text-7xl" aria-hidden>
            {data.milestone.emoji}
          </p>
        )}
        <p className="mt-2 text-xs font-semibold uppercase tracking-[0.25em] text-muted">
          {data.kind === "day" ? `Day ${data.dayNumber} of ${data.length}` : data.kind === "finale" ? "Final whistle" : `Milestone · Day ${data.dayNumber}`}
        </p>
        <h2 id="celebration-title" className="animate-slam font-display mt-1 text-6xl font-bold uppercase leading-none text-gold-strong">
          {data.kind === "day" ? "Day won." : data.milestone.name}
        </h2>
        <p className="mt-3 text-lg">{data.kind === "day" ? DAY_LINES[data.dayNumber % DAY_LINES.length] : data.milestone.line}</p>

        {data.kind === "finale" && (
          <dl className="mt-5 grid w-full grid-cols-2 gap-2 text-left">
            {[
              [data.stats.won, "days won"],
              [data.stats.longest, "longest streak"],
              [data.stats.gallons.toFixed(1), "gallons of water"],
              [data.stats.pages, "pages read"],
            ].map(([v, l]) => (
              <div key={l} className="rounded-2xl bg-surface p-3">
                <dt className="sr-only">{l}</dt>
                <dd className="font-display text-2xl font-bold leading-none">{v}</dd>
                <dd className="mt-1 text-xs text-muted">{l}</dd>
              </div>
            ))}
          </dl>
        )}

        {data.badges.length > 0 && (
          <ul className="mt-5 flex flex-wrap justify-center gap-2" aria-label="Badges earned">
            {data.badges.map((b, i) => (
              <li key={b.id} className="animate-fade-up flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-sm font-medium shadow-card" style={{ animationDelay: `${250 + i * 90}ms` }}>
                <span aria-hidden>{b.emoji}</span>
                {b.name}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-7 flex w-full flex-col gap-2" onClick={(e) => e.stopPropagation()}>
          {data.kind === "finale" && (
            <Link href="/season" onClick={onClose} className="flex min-h-12 items-center justify-center rounded-2xl bg-gold font-semibold text-on-gold">
              See the whole season
            </Link>
          )}
          <Button ref={closeRef} variant={data.kind === "finale" ? "ghost" : "primary"} size="lg" onClick={onClose}>
            {data.kind === "day" ? "Let's go" : "Keep rolling"}
          </Button>
        </div>
        {data.kind === "day" && (
          <div aria-hidden className="mt-4 h-1 w-24 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full origin-left bg-gold" style={{ animation: `mj-shrink ${AUTO_CLOSE_MS}ms linear both` }} />
          </div>
        )}
        <p className="mt-2 text-xs text-muted">Tap anywhere to skip</p>
      </div>
    </div>
  );
}

/** Falling confetti. Decorative; hidden when reduced motion is on. */
export function Confetti({ pieces }: { pieces: number }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: pieces }, (_, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={
            {
              left: `${(i * 37) % 100}%`,
              background: COLORS[i % COLORS.length],
              "--delay": `${((i * 53) % 20) * 0.03}s`,
              "--dur": `${1.4 + ((i * 17) % 10) * 0.08}s`,
              "--drift": `${((i * 29) % 61) - 30}px`,
              "--spin": `${360 + ((i * 41) % 4) * 180}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
