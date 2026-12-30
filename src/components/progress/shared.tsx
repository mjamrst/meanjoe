"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useChallenge } from "../app-shell";
import { useCallback, useMemo, type ReactNode } from "react";
import { useChallengeData, useChallenges } from "@/lib/data";
import { formatLong, todayIn } from "@/lib/dates";
import { holidayFor } from "@/lib/holidays";
import { bundlesByDate } from "@/lib/overlay";
import { cellFor, formatWeight, summarize, type DayCell, type DayState, type WeighIn } from "@/lib/stats";
import type { Challenge } from "@/lib/types";
import { ChevronIcon, cx } from "../ui";
import { HolidayMark } from "./holiday-mark";

/** Everything the Week / Month / Season views need for one challenge. */
export function useSeason(challenge: Challenge) {
  const cd = useChallengeData(challenge.id);
  // An ended challenge is frozen at the day it ended.
  const now = todayIn();
  const ended = challenge.ended_at ? todayIn(challenge.timezone, new Date(challenge.ended_at)) : null;
  const today = ended && ended < now ? ended : now;
  const bundles = useMemo(() => (cd.data ? bundlesByDate(cd.data) : null), [cd.data]);
  const summary = useMemo(() => (bundles ? summarize(challenge, bundles, today) : null), [bundles, challenge, today]);
  const frozen = !!ended && challenge.status !== "active";
  const cell = useCallback(
    (date: string) => {
      const c = cellFor(challenge, date, today, bundles?.get(date));
      if (!frozen) return c;
      // An old challenge: its last day isn't "today" any more, and later days were never played.
      if (c.state === "today") return { ...c, state: "missed" as const };
      if (c.state === "future") return { ...c, state: "outside" as const };
      return c;
    },
    [bundles, challenge, today, frozen],
  );
  /** Device today, for highlighting and links (differs from `today` on ended challenges). */
  return { cd, today, now, frozen, bundles, summary, cell };
}

export function dayHref(date: string, today: string) {
  return date === today ? "/" : `/day/${date}`;
}

const STATE_LABEL: Record<DayState, string> = {
  complete: "won",
  partial: "in play",
  missed: "missed",
  today: "today",
  future: "upcoming",
  outside: "outside the challenge",
};

export function stateLabel(c: DayCell, today: string) {
  if (c.state === "partial" && c.date < today) return "incomplete";
  return STATE_LABEL[c.state];
}

/**
 * A square day tile. Gold = won, red = missed, partial days show a progress bar.
 * Holidays in the challenge get a small graphic in the top left corner.
 * Links to the day unless it's in the future or outside the challenge.
 */
export function DayTile({
  cell,
  today,
  label,
  sub,
  className,
  linkable = true,
  highlight = true,
}: {
  cell: DayCell;
  today: string;
  label: ReactNode;
  sub?: ReactNode;
  className?: string;
  linkable?: boolean;
  /** ring today's tile */
  highlight?: boolean;
}) {
  const isToday = highlight && cell.date === today;
  const pastIncomplete = cell.state === "partial" && cell.date < today;
  const progress = cell.status?.progress ?? 0;
  const holiday = cell.state === "outside" ? null : holidayFor(cell.date);
  const style = cx(
    "relative flex aspect-square flex-col items-center justify-center overflow-hidden rounded-xl text-sm leading-none transition active:scale-95",
    cell.state === "complete" && "bg-gold font-bold text-on-gold",
    cell.state === "partial" && (pastIncomplete ? "bg-danger/10 text-text" : "bg-surface-2 text-text"),
    cell.state === "missed" && "bg-danger/15 font-semibold text-danger",
    cell.state === "today" && "bg-surface-2 text-text",
    cell.state === "future" && "bg-surface-2/50 text-muted",
    cell.state === "outside" && "text-muted/40",
    isToday && "ring-2 ring-gold ring-offset-2 ring-offset-bg",
    className,
  );
  const inner = (
    <>
      {holiday && <HolidayMark id={holiday.id} className="absolute left-[4%] top-[4%] size-[42%]" />}
      <span className={cx(holiday && "relative translate-x-1/4", holiday && cell.state !== "partial" && "translate-y-1/4")}>{label}</span>
      {sub && <span className="mt-0.5 text-[10px] font-medium opacity-70">{sub}</span>}
      {cell.state === "partial" && (
        <span className="absolute inset-x-1.5 bottom-1.5 h-1 overflow-hidden rounded-full bg-border">
          <span className="block h-full rounded-full bg-gold" style={{ width: `${Math.round(progress * 100)}%` }} />
        </span>
      )}
    </>
  );
  const aria = `${cell.dayNumber ? `Day ${cell.dayNumber}, ` : ""}${formatLong(cell.date)}${holiday ? `, ${holiday.name}` : ""}: ${stateLabel(cell, today)}`;
  if (!linkable || cell.state === "future" || cell.state === "outside") return <div className={style} aria-label={aria}>{inner}</div>;
  return (
    <Link href={dayHref(cell.date, today)} className={style} aria-label={aria}>
      {inner}
    </Link>
  );
}

export function Legend() {
  const items = [
    { cls: "bg-gold", label: "Won" },
    { cls: "bg-surface-2", label: "In progress", bar: true },
    { cls: "bg-danger/30", label: "Missed" },
    { cls: "bg-surface-2/50 border border-border", label: "Upcoming" },
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className={cx("relative inline-block size-3 overflow-hidden rounded", i.cls)}>
            {i.bar && <span className="absolute inset-x-0 bottom-0 h-1 w-1/2 bg-gold" />}
          </span>
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/** Page header with optional prev/next pager. */
export function PageHeader({
  eyebrow,
  title,
  sub,
  onPrev,
  onNext,
  prevLabel,
  nextLabel,
}: {
  eyebrow: string;
  title: ReactNode;
  sub?: ReactNode;
  onPrev?: (() => void) | null;
  onNext?: (() => void) | null;
  prevLabel?: string;
  nextLabel?: string;
}) {
  const pager = onPrev !== undefined || onNext !== undefined;
  return (
    <header className="yardlines -mx-4 flex items-center justify-between gap-2 px-4 pb-1 pt-4">
      {pager && <Pager onClick={onPrev ?? null} label={prevLabel ?? "Previous"} dir="prev" />}
      <div className={cx("min-w-0 flex-1", pager && "text-center")}>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">{eyebrow}</p>
        <h1 className="font-display text-3xl font-bold uppercase leading-tight">{title}</h1>
        {sub && <p className="text-sm text-muted">{sub}</p>}
      </div>
      {pager && <Pager onClick={onNext ?? null} label={nextLabel ?? "Next"} dir="next" />}
    </header>
  );
}

function Pager({ onClick, label, dir }: { onClick: (() => void) | null; label: string; dir: "prev" | "next" }) {
  return (
    <button
      type="button"
      onClick={onClick ?? undefined}
      disabled={!onClick}
      aria-label={label}
      className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 disabled:bg-transparent disabled:opacity-20"
    >
      <ChevronIcon className={cx("size-5", dir === "prev" && "rotate-180")} />
    </button>
  );
}

export function Stat({ value, label, accent, sub, className }: { value: ReactNode; label: string; accent?: string; sub?: ReactNode; className?: string }) {
  return (
    <div className={cx("rounded-2xl bg-surface p-3 shadow-[var(--shadow)]", className)}>
      <p className="font-display text-2xl font-bold leading-none" style={accent ? { color: accent } : undefined}>
        {value}
      </p>
      <p className="mt-1 text-xs text-muted">{label}</p>
      {sub && <p className="mt-0.5 text-[11px] font-medium text-muted">{sub}</p>}
    </div>
  );
}

/** Latest weigh-in in a period, with the change from the previous period's latest. */
export function WeightStat({ current, previous, vs, className }: { current: WeighIn | null; previous: WeighIn | null; vs: string; className?: string }) {
  let sub: string | undefined;
  if (current && previous) {
    const diff = Math.round((current.weight - previous.weight) * 10) / 10;
    sub = diff === 0 ? `Even vs ${vs}` : `${diff < 0 ? "▼" : "▲"} ${formatWeight(Math.abs(diff))} vs ${vs}`;
  } else if (current) {
    sub = `as of ${shortDate(current.date)}`;
  }
  return <Stat value={current ? formatWeight(current.weight) : "—"} label="Weight (lb)" sub={sub} className={className} />;
}

export function shortDate(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}

/** Active challenge by default; `?c=<id>` picks a past one. Renders chips when there's a choice. */
export function usePickedChallenge() {
  const active = useChallenge();
  const all = useChallenges();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const list = all.data ?? [active];
  const picked = list.find((c) => c.id === params.get("c")) ?? active;
  const picker =
    list.length > 1 ? (
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pt-4 [scrollbar-width:none]" role="tablist" aria-label="Seasons">
        {list.map((c) => (
          <button
            key={c.id}
            role="tab"
            aria-selected={c.id === picked.id}
            onClick={() => router.replace(c.id === active.id ? path : `${path}?c=${c.id}`, { scroll: false })}
            className={cx("shrink-0 rounded-full px-4 py-2 text-sm font-medium", c.id === picked.id ? "bg-gold text-on-gold" : "bg-surface-2 text-muted")}
          >
            {c.name} · {c.status === "active" ? "now" : shortDate(c.start_date)}
          </button>
        ))}
      </div>
    ) : null;
  return { picked, picker };
}
