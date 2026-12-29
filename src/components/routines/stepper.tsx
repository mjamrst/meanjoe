"use client";

export function Stepper({ value, label, onChange, min = 1, max = 20 }: { value: number; label: string; onChange: (n: number) => void; min?: number; max?: number }) {
  const btn = "grid size-11 place-items-center rounded-xl bg-surface-2 text-lg transition active:scale-95 disabled:opacity-40";
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" className={btn} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer ${label}`}>−</button>
      <span className="min-w-16 text-center text-sm font-semibold tabular-nums">{value} {value === 1 ? label.replace(/s$/, "") : label}</span>
      <button type="button" className={btn} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More ${label}`}>+</button>
    </div>
  );
}
