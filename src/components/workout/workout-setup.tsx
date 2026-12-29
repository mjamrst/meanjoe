"use client";
import { useState } from "react";
import type { Routine } from "@/lib/types";
import { loadSoundPrefs, playSignal, saveSoundPrefs, unlockAudio, type SoundPrefs } from "@/lib/workout-audio";
import { buildSteps, DEFAULT_ROUND_REST, timingOf } from "@/lib/workout-mode";
import { timingSummary } from "../routines/timing-fields";
import { Button, Toggle, XIcon } from "../ui";

/** The screen before the first set: what's coming, sound, and the optional warm-up. */
export function WorkoutSetup({ routine, replacing, loading, onStart, onClose }: { routine: Routine; replacing: string | null; loading: boolean; onStart: (warmup: boolean) => void; onClose: () => void }) {
  const [sound, setSound] = useState(loadSoundPrefs);
  const empty = buildSteps(routine, false).length === 0;
  const change = (p: SoundPrefs) => {
    setSound(p);
    saveSoundPrefs(p);
  };
  return (
    <div role="dialog" aria-modal="true" aria-label={`Start ${routine.name}`} className="mj-night fixed inset-0 z-[60] overflow-y-auto">
      <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 px-5 pt-safe" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 2.5rem)" }}>
        <div className="flex items-start justify-between gap-3 pt-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-muted">Workout Mode</p>
            <h1 className="font-display text-5xl font-bold uppercase leading-none text-gold">{routine.name}</h1>
          </div>
          <button type="button" onClick={onClose} className="grid size-12 shrink-0 place-items-center rounded-full bg-surface-2" aria-label="Close"><XIcon className="size-6" /></button>
        </div>
        {replacing && <p className="rounded-2xl bg-danger/15 p-3 text-sm">You have an unsaved workout ({replacing}). Starting this one replaces it.</p>}
        <ol className="flex flex-col gap-2">
          {routine.exercises.map((e, i) => (
            <li key={e.id} className="rounded-2xl bg-surface p-3">
              <span className="block font-semibold">{i + 1}. {e.name}</span>
              <span className="block text-sm text-muted">
                {[routine.kind === "circuit" ? null : `${e.sets} ${e.count_as}`, e.target, e.weight].filter(Boolean).join(" · ")}
              </span>
              <span className="block text-xs text-muted">{timingSummary(timingOf(e, routine.kind), routine.kind)}</span>
            </li>
          ))}
        </ol>
        {routine.kind === "circuit" && <p className="text-sm text-muted">{routine.rounds} rounds, {routine.round_rest_sec ?? DEFAULT_ROUND_REST} sec rest between them.</p>}
        {routine.note && <p className="whitespace-pre-line text-sm text-muted">{routine.note}</p>}
        <div className="flex flex-col gap-2 rounded-2xl bg-surface p-3">
          <Toggle checked={sound.on} onChange={(on) => change({ ...sound, on })} label="Sound" sub="Every sound also flashes the whole screen" />
          {sound.on && (
            <>
              <Toggle checked={sound.overSilent} onChange={(overSilent) => change({ ...sound, overSilent })} label="Play even on silent" sub="May pause music from other apps" />
              <Button variant="secondary" onClick={() => { unlockAudio(); setTimeout(() => playSignal("rest_over"), 150); }}>Test the sound</Button>
            </>
          )}
        </div>
        <div className="mt-auto flex flex-col gap-3">
          {empty && <p className="text-sm text-danger">This routine has no exercises yet. Add some in Playbook first.</p>}
          <Button size="lg" className="min-h-20 text-xl" disabled={empty || loading} onClick={() => onStart(true)}>Start with 3-min warm-up</Button>
          <Button size="lg" variant="secondary" className="min-h-16" disabled={empty || loading} onClick={() => onStart(false)}>Skip the warm-up</Button>
        </div>
      </div>
    </div>
  );
}
