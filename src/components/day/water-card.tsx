"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useContainers } from "@/lib/data";
import type { DayActions } from "@/lib/day-actions";
import { formatTime } from "@/lib/dates";
import { WATER_GOAL_OZ, type waterStatus } from "@/lib/rules";
import type { WaterEntry } from "@/lib/types";
import { Button, DropIcon, Input, PlusIcon, Sheet, TrashIcon, UndoIcon } from "../ui";
import { CategoryCard } from "./category-card";

const COLOR = "var(--c-water)";

export function WaterCard({ entries, status, actions }: { entries: WaterEntry[]; status: ReturnType<typeof waterStatus>; actions: DayActions }) {
  const containers = useContainers();
  const [undo, setUndo] = useState<{ id: string; oz: number } | null>(null);
  const [custom, setCustom] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
  }, []);

  async function add(oz: number, label: string | null) {
    const id = await actions.addWater(oz, label);
    setUndo({ id, oz });
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndo(null), 6000);
    navigator.vibrate?.(10);
  }

  return (
    <CategoryCard id="water" icon={<DropIcon className="size-6" />} title="Water" color={COLOR} status={status} summary={`${status.total} oz. Gallon down.`}>
      <div className="flex items-center gap-4">
        <Jug progress={status.progress} />
        <div className="flex-1">
          <p className="font-display text-5xl font-bold leading-none">
            {status.total}
            <span className="text-xl text-muted"> / {WATER_GOAL_OZ} oz</span>
          </p>
          <p className="mt-1 text-sm text-muted">
            {status.done ? "Gallon complete. Hydrated and dangerous." : `${status.remaining} oz to go (${(status.remaining / 8).toFixed(1)} cups)`}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {containers.isLoading && <div className="col-span-2 h-16 animate-pulse rounded-2xl bg-surface-2" />}
        {containers.error && <p className="col-span-2 text-sm text-danger">Couldn&apos;t load your containers.</p>}
        {containers.data?.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => void add(c.ounces, c.name)}
            className="flex min-h-16 flex-col items-center justify-center rounded-2xl text-white transition active:scale-95"
            style={{ background: COLOR }}
          >
            <span className="font-display text-2xl font-bold leading-none">+{c.ounces}</span>
            <span className="text-xs opacity-90">{c.name}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setCustom(true)}
          className="flex min-h-16 flex-col items-center justify-center rounded-2xl border-2 border-dashed transition active:scale-95"
          style={{ borderColor: COLOR, color: COLOR }}
        >
          <PlusIcon className="size-6" />
          <span className="text-xs font-medium">Custom</span>
        </button>
      </div>

      {undo && (
        <div className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2 text-sm animate-fade-up">
          <span>Added {undo.oz} oz</span>
          <button
            type="button"
            className="flex min-h-10 items-center gap-1 font-semibold"
            style={{ color: COLOR }}
            onClick={() => {
              void actions.deleteWater(undo.id);
              setUndo(null);
            }}
          >
            <UndoIcon className="size-4" /> Undo
          </button>
        </div>
      )}

      <div className="flex items-center justify-between text-sm">
        <button type="button" className="min-h-10 font-medium text-muted" onClick={() => setShowLog(!showLog)}>
          {showLog ? "Hide" : "Show"} log ({entries.length})
        </button>
        <Link href="/settings#containers" className="min-h-10 content-center text-muted underline-offset-4 hover:underline">
          Edit containers
        </Link>
      </div>
      {showLog && (
        <ul className="-mt-2 divide-y divide-border rounded-xl border border-border">
          {entries.length === 0 && <li className="p-3 text-sm text-muted">Nothing yet. First sip is the hardest.</li>}
          {[...entries].reverse().map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
              <span>
                <b>{Number(e.ounces)} oz</b> <span className="text-muted">{e.label ?? "Custom"} · {formatTime(e.logged_at)}</span>
              </span>
              <button type="button" onClick={() => void actions.deleteWater(e.id)} className="grid size-10 place-items-center rounded-full text-muted hover:text-danger" aria-label={`Delete ${e.ounces} oz entry`}>
                <TrashIcon className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <CustomWater open={custom} onClose={() => setCustom(false)} onAdd={(oz) => void add(oz, null)} />
    </CategoryCard>
  );
}

function CustomWater({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (oz: number) => void }) {
  const [value, setValue] = useState("");
  const [unit, setUnit] = useState<"oz" | "ml">("oz");
  const n = Number(value);
  const oz = unit === "oz" ? n : Math.round((n / 29.5735) * 10) / 10;
  const valid = n > 0 && oz <= 256;
  return (
    <Sheet open={open} onClose={onClose} title="Custom amount">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          onAdd(oz);
          setValue("");
          onClose();
        }}
        className="flex flex-col gap-4"
      >
        <div className="flex gap-2">
          <Input autoFocus type="number" inputMode="decimal" step="any" min={0} placeholder="Amount" value={value} onChange={(e) => setValue(e.target.value)} />
          <div className="flex rounded-xl bg-surface-2 p-1">
            {(["oz", "ml"] as const).map((u) => (
              <button key={u} type="button" onClick={() => setUnit(u)} className={`min-w-12 rounded-lg text-sm font-medium ${unit === u ? "bg-surface shadow-sm" : "text-muted"}`}>
                {u}
              </button>
            ))}
          </div>
        </div>
        {unit === "ml" && n > 0 && <p className="text-sm text-muted">= {oz} oz</p>}
        <Button type="submit" size="lg" disabled={!valid}>
          Add water
        </Button>
      </form>
    </Sheet>
  );
}

function Jug({ progress }: { progress: number }) {
  const h = 76 * Math.min(1, progress);
  return (
    <svg viewBox="0 0 60 90" className="h-24 w-16 shrink-0" aria-hidden>
      <defs>
        <clipPath id="jug">
          <path d="M18 4h24v8l8 10v60a6 6 0 01-6 6H16a6 6 0 01-6-6V22l8-10z" />
        </clipPath>
      </defs>
      <path d="M18 4h24v8l8 10v60a6 6 0 01-6 6H16a6 6 0 01-6-6V22l8-10z" fill="var(--surface-2)" stroke="var(--border)" strokeWidth="2" />
      <g clipPath="url(#jug)">
        <rect x="0" y={88 - h} width="60" height={h + 2} fill={COLOR} style={{ transition: "y 500ms ease, height 500ms ease" }} />
      </g>
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1="12" x2="20" y1={88 - 76 * f} y2={88 - 76 * f} stroke="var(--muted)" strokeOpacity=".5" strokeWidth="1.5" />
      ))}
    </svg>
  );
}
