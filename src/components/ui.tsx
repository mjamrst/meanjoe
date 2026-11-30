"use client";
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";

export function cx(...c: Array<string | false | null | undefined>) {
  return c.filter(Boolean).join(" ");
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------
type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-gold text-on-gold hover:bg-gold-strong font-semibold",
  secondary: "bg-surface-2 text-text hover:brightness-95 dark:hover:brightness-110 font-medium",
  ghost: "bg-transparent text-text hover:bg-surface-2 font-medium",
  danger: "bg-transparent text-danger hover:bg-danger/10 font-medium",
};

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg"; loading?: boolean; ref?: React.Ref<HTMLButtonElement> }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-2xl transition active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100 select-none",
        size === "sm" && "min-h-9 px-3 text-sm",
        size === "md" && "min-h-12 px-4 text-[15px]",
        size === "lg" && "min-h-14 px-6 text-base",
        variants[variant],
        className,
      )}
    >
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cx("animate-spin", className ?? "size-5")} aria-hidden>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Surfaces
// ---------------------------------------------------------------------------
export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={cx("rounded-card bg-surface shadow-card border border-border/60", className)}>
      {children}
    </div>
  );
}

export function Chip({ children, tone = "muted", className }: { children: ReactNode; tone?: "muted" | "ok" | "gold" | "danger"; className?: string }) {
  const tones = {
    muted: "bg-surface-2 text-muted",
    ok: "bg-ok/15 text-ok",
    gold: "bg-gold/20 text-gold-strong",
    danger: "bg-danger/10 text-danger",
  };
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold", tones[tone], className)}>{children}</span>;
}

// ---------------------------------------------------------------------------
// Form controls
// ---------------------------------------------------------------------------
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children(id)}
      {error ? <p className="text-sm text-danger">{error}</p> : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

const inputBase =
  "w-full rounded-xl border border-border bg-surface px-3.5 py-3 text-text placeholder:text-muted/70 outline-none focus:border-gold focus:ring-2 focus:ring-gold/30";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputBase, "min-h-12", props.className)} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className={cx(inputBase, "resize-y", props.className)} />;
}

export function Toggle({ checked, onChange, label, sub, color }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; sub?: ReactNode; color?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full min-h-12 items-center justify-between gap-3 rounded-xl px-1 text-left"
    >
      <span>
        <span className="block font-medium">{label}</span>
        {sub && <span className="block text-xs text-muted">{sub}</span>}
      </span>
      <span
        className={cx("relative h-8 w-14 shrink-0 rounded-full transition-colors", checked ? "" : "bg-surface-2 border border-border")}
        style={checked ? { background: color ?? "var(--gold)" } : undefined}
      >
        <span className={cx("absolute top-1 size-6 rounded-full bg-white shadow transition-transform", checked ? "translate-x-7" : "translate-x-1")} />
      </span>
    </button>
  );
}

/** Big one-tap checkbox row. */
export function CheckRow({ checked, onChange, label, sub, color }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; sub?: ReactNode; color: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cx(
        "flex w-full min-h-14 items-center gap-3 rounded-2xl border px-4 text-left transition active:scale-[0.99]",
        checked ? "border-transparent" : "border-border bg-surface",
      )}
      style={checked ? { background: `color-mix(in srgb, ${color} 14%, transparent)` } : undefined}
    >
      <span
        className={cx("grid size-7 shrink-0 place-items-center rounded-lg border-2 transition", checked ? "border-transparent text-white" : "border-border")}
        style={checked ? { background: color } : undefined}
      >
        {checked && <CheckIcon className="size-4 animate-pop" />}
      </span>
      <span>
        <span className="block font-semibold">{label}</span>
        {sub && <span className="block text-xs text-muted">{sub}</span>}
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void }) {
  return (
    <div className="grid gap-1 rounded-xl bg-surface-2 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx("min-h-10 rounded-lg text-sm font-medium transition", value === o.value ? "bg-surface shadow-sm" : "text-muted")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------
export function ProgressRing({ value, size = 120, stroke = 10, color = "var(--gold)", children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: "stroke-dashoffset 500ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export function Bar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.round(Math.min(1, value) * 100)}%`, background: color }} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// States
// ---------------------------------------------------------------------------
export function LoadingScreen({ label = "Lacing up…" }: { label?: string }) {
  return (
    <div className="grid min-h-[60dvh] place-items-center text-muted">
      <div className="flex flex-col items-center gap-3">
        <Spinner className="size-7 text-gold" />
        <p className="text-sm">{label}</p>
      </div>
    </div>
  );
}

export function ErrorState({ title = "Fumble.", message, onRetry }: { title?: string; message?: string; onRetry?: () => void }) {
  return (
    <Card className="p-6 text-center">
      <p className="font-display text-2xl uppercase">{title}</p>
      {message && <p className="mt-1 text-sm text-muted">{message}</p>}
      {onRetry && (
        <Button variant="secondary" className="mt-4" onClick={onRetry}>
          Run it back
        </Button>
      )}
    </Card>
  );
}

export function EmptyState({ title, message, action }: { title: string; message?: string; action?: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-border p-6 text-center">
      <p className="font-semibold">{title}</p>
      {message && <p className="mt-1 text-sm text-muted">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bottom sheet (native <dialog> for focus trapping + Esc)
// ---------------------------------------------------------------------------
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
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
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-0 mt-auto w-full max-w-none bg-transparent p-0 backdrop:bg-black/50 sm:m-auto sm:max-w-lg"
    >
      <div className="max-h-[88dvh] overflow-y-auto rounded-t-3xl bg-surface p-5 pb-8 text-text animate-fade-up sm:rounded-3xl pb-safe">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl uppercase tracking-wide">{title}</h2>
          <button onClick={onClose} className="grid size-10 place-items-center rounded-full hover:bg-surface-2" aria-label="Close">
            <XIcon className="size-5" />
          </button>
        </div>
        {open && children}
      </div>
    </dialog>
  );
}

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------
type IP = { className?: string };
const svg = (d: ReactNode) =>
  function Icon({ className }: IP) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ?? "size-5"} aria-hidden>
        {d}
      </svg>
    );
  };
export const CheckIcon = svg(<path d="M5 12.5l4.5 4.5L19 7.5" strokeWidth={3} />);
export const XIcon = svg(<path d="M6 6l12 12M18 6L6 18" />);
export const PlusIcon = svg(<path d="M12 5v14M5 12h14" />);
export const TrashIcon = svg(<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />);
export const CameraIcon = svg(<><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>);
export const UndoIcon = svg(<path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" />);
export const ChevronIcon = svg(<path d="M9 6l6 6-6 6" />);
export const DumbbellIcon = svg(<path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" />);
export const PlateIcon = svg(<><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /></>);
export const DropIcon = svg(<path d="M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z" />);
export const BookIcon = svg(<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 5v16M8 7h7" />);
export const UserIcon = svg(<><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6" /></>);
export const GearIcon = svg(<><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" /></>);
export const CalendarIcon = svg(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>);
export const GridIcon = svg(<><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>);
export const WeekIcon = svg(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7.5 10v9M12 10v9M16.5 10v9" /></>);
export const HomeIcon = svg(<path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" />);
export const CloudOffIcon = svg(<path d="M3 3l18 18M8 8a5 5 0 00-1 9.9h10M17.5 17.5A4 4 0 0018 10h-1.3A7 7 0 0010 5.3" />);
export const SunIcon = svg(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" /></>);
export const GripIcon = svg(<path d="M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01" strokeWidth={3} />);
export const ArrowUpIcon = svg(<path d="M12 19V5M6 11l6-6 6 6" />);
export const ArrowDownIcon = svg(<path d="M12 5v14M6 13l6 6 6-6" />);
