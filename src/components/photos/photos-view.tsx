"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useChallengeData } from "@/lib/data";
import { dayNumberFor, formatLong } from "@/lib/dates";
import { usePhotoUrls } from "@/lib/photos";
import type { Challenge, PhotoAngle } from "@/lib/types";
import { CameraIcon, cx, EmptyState, ErrorState, LoadingScreen, Segmented } from "../ui";
import { PageHeader, usePickedChallenge } from "../progress/shared";

interface Shot {
  date: string;
  dayNumber: number;
  mood: string | null;
  front: string | null;
  side: string | null;
}

export function PhotosView() {
  const { picked, picker } = usePickedChallenge();
  return (
    <div className="flex flex-col gap-4">
      {picker}
      <Film key={picked.id} challenge={picked} />
    </div>
  );
}

function Film({ challenge }: { challenge: Challenge }) {
  const cd = useChallengeData(challenge.id);
  const [tab, setTab] = useState<"timeline" | "compare">("timeline");
  const [focus, setFocus] = useState<string | null>(null);

  const shots = useMemo<Shot[]>(() => {
    if (!cd.data) return [];
    const byDay = new Map(cd.data.days.map((d) => [d.id, d]));
    const map = new Map<string, Shot>();
    for (const p of cd.data.progress_photos) {
      const d = byDay.get(p.day_id);
      if (!d) continue;
      const s = map.get(d.date) ?? { date: d.date, dayNumber: dayNumberFor(challenge.start_date, d.date), mood: d.mood, front: null, side: null };
      s[p.angle] = p.path;
      map.set(d.date, s);
    }
    return [...map.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [cd.data, challenge.start_date]);

  const photos = usePhotoUrls(shots.flatMap((s) => [s.front, s.side].filter((p): p is string => !!p)));

  if (cd.isLoading) return <LoadingScreen label="Cueing up the film…" />;
  if (cd.error) return <ErrorState message={cd.error.message} onRetry={() => void cd.refetch()} />;

  return (
    <>
      <PageHeader eyebrow={`${challenge.name} · ${shots.length} photo day${shots.length === 1 ? "" : "s"}`} title="Film room" sub="Private to you. Never shared, never public." />
      {shots.length === 0 ? (
        <EmptyState
          title="No film yet"
          message="Front and side photos from each day land here, so you can watch the change."
          action={
            <Link href="/#photo" className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gold px-5 font-semibold text-on-gold">
              <CameraIcon className="size-5" /> Take today&apos;s photos
            </Link>
          }
        />
      ) : (
        <>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "timeline", label: "Timeline" },
              { value: "compare", label: "Compare" },
            ]}
          />
          {photos.error && <ErrorState title="Photos didn't load." message={photos.error.message} onRetry={() => void photos.refetch()} />}
          {tab === "timeline" ? (
            <Timeline
              shots={shots}
              url={photos.url}
              onCompare={(date) => {
                setFocus(date);
                setTab("compare");
              }}
            />
          ) : (
            <Compare shots={shots} url={photos.url} initialAfter={focus} />
          )}
        </>
      )}
    </>
  );
}

type UrlFn = (path: string | null | undefined) => string | undefined;

function Photo({ url, path, alt, fill }: { url: UrlFn; path: string | null; alt: string; fill?: boolean }) {
  const src = url(path);
  return (
    <div className={cx("overflow-hidden bg-surface-2", fill ? "absolute inset-0" : "relative aspect-[3/4] rounded-xl")}>
      {path && src ? (
        // eslint-disable-next-line @next/next/no-img-element -- private signed URLs; Next image optimization would proxy them
        <img src={src} alt={alt} loading="lazy" decoding="async" className="size-full object-cover" />
      ) : path ? (
        <div className="size-full animate-pulse" aria-label={`${alt} loading`} />
      ) : (
        <div className="grid size-full place-items-center text-xs text-muted">No photo</div>
      )}
    </div>
  );
}

function Timeline({ shots, url, onCompare }: { shots: Shot[]; url: UrlFn; onCompare: (date: string) => void }) {
  return (
    <ol className="flex flex-col gap-3">
      {shots.map((s) => (
        <li key={s.date} className="rounded-card bg-surface p-3 shadow-card">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <p className="font-display text-lg uppercase leading-tight">Day {s.dayNumber}</p>
              <p className="text-xs text-muted">
                {formatLong(s.date)}
                {s.mood ? ` · ${s.mood}` : ""}
              </p>
            </div>
            <button type="button" onClick={() => onCompare(s.date)} className="min-h-10 rounded-xl bg-surface-2 px-3 text-sm font-medium">
              Compare
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Photo url={url} path={s.front} alt={`Day ${s.dayNumber} front`} />
            <Photo url={url} path={s.side} alt={`Day ${s.dayNumber} side`} />
          </div>
        </li>
      ))}
    </ol>
  );
}

function Compare({ shots, url, initialAfter }: { shots: Shot[]; url: UrlFn; initialAfter: string | null }) {
  const [angle, setAngle] = useState<PhotoAngle>("front");
  const withAngle = shots.filter((s) => s[angle]);
  const oldest = withAngle[withAngle.length - 1]?.date ?? null;
  const newest = withAngle[0]?.date ?? null;
  const [beforeSel, setBefore] = useState<string | null>(null);
  const [afterSel, setAfter] = useState<string | null>(initialAfter);
  const [mode, setMode] = useState<"side" | "slider">("side");
  const [split, setSplit] = useState(50);

  const pick = (d: string | null, fallback: string | null) => (d && withAngle.some((s) => s.date === d) ? d : fallback);
  const before = withAngle.find((s) => s.date === pick(beforeSel, oldest));
  const after = withAngle.find((s) => s.date === pick(afterSel, newest));

  if (!withAngle.length) return <EmptyState title={`No ${angle} photos yet`} message="Switch angles or add one from Today." />;

  const options = withAngle.map((s) => (
    <option key={s.date} value={s.date}>
      Day {s.dayNumber} · {formatLong(s.date)}
    </option>
  ));

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Segmented value={angle} onChange={setAngle} options={[{ value: "front", label: "Front" }, { value: "side", label: "Side" }]} />
        <Segmented value={mode} onChange={setMode} options={[{ value: "side", label: "Side by side" }, { value: "slider", label: "Slider" }]} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-muted">
          Before
          <select value={before?.date ?? ""} onChange={(e) => setBefore(e.target.value)} className="min-h-11 rounded-xl border border-border bg-surface px-2 text-sm font-normal normal-case tracking-normal text-text">
            {options}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-muted">
          After
          <select value={after?.date ?? ""} onChange={(e) => setAfter(e.target.value)} className="min-h-11 rounded-xl border border-border bg-surface px-2 text-sm font-normal normal-case tracking-normal text-text">
            {options}
          </select>
        </label>
      </div>

      {before && after && mode === "side" && (
        <div className="grid grid-cols-2 gap-2">
          {[before, after].map((s, i) => (
            <figure key={i}>
              <Photo url={url} path={s[angle]} alt={`Day ${s.dayNumber} ${angle}`} />
              <figcaption className="mt-1 text-center text-sm font-semibold">Day {s.dayNumber}</figcaption>
            </figure>
          ))}
        </div>
      )}

      {before && after && mode === "slider" && (
        <div>
          <div className="relative mx-auto aspect-[3/4] w-full max-w-[calc(62dvh*0.75)] overflow-hidden rounded-xl bg-surface-2">
            <Photo url={url} path={after[angle]} alt={`Day ${after.dayNumber} ${angle}`} fill />
            <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
              <Photo url={url} path={before[angle]} alt={`Day ${before.dayNumber} ${angle}`} fill />
            </div>
            <div aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 bg-gold shadow" style={{ left: `${split}%` }} />
            <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">Day {before.dayNumber}</span>
            <span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">Day {after.dayNumber}</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
            aria-label="Slide between before and after"
            className="mx-auto mt-3 block min-h-11 w-full max-w-[calc(62dvh*0.75)] accent-[var(--gold)]"
          />
        </div>
      )}
    </div>
  );
}
