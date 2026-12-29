"use client";
/**
 * Holds Workout Mode above the rest of the app, so a flaky connection or a screen refresh
 * underneath can't close it mid-set.
 */
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cdKey, useAuth, useExerciseLogs, useWrite } from "@/lib/data";
import { newId } from "@/lib/ids";
import { finalizeLog } from "@/lib/routines";
import type { Routine } from "@/lib/types";
import { closeAudio, unlockAudio } from "@/lib/workout-audio";
import { clearDraft, loadDraft } from "@/lib/workout-draft";
import { reopen, startSession, type WorkoutSession } from "@/lib/workout-mode";
import { dropSession, lastSeen, loadSession, storeSession } from "@/lib/workout-store";
import { Button } from "../ui";
import { WorkoutRunner } from "./workout-runner";
import { WorkoutSetup } from "./workout-setup";

type Setup = Pick<WorkoutSession, "day" | "routine" | "outdoor">;
interface WorkoutHost {
  session: WorkoutSession | null;
  setUp: (s: Setup) => void;
  resumeWorkout: () => void;
  discard: () => void;
}
const HostContext = createContext<WorkoutHost | null>(null);
export function useWorkoutHost() {
  const h = use(HostContext);
  if (!h) throw new Error("No workout host");
  return h;
}

export function WorkoutHostProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const uid = user?.id;
  const write = useWrite();
  const logs = useExerciseLogs();
  const [loadedFor, setLoadedFor] = useState<string | undefined>(undefined);
  const [session, setSession] = useState<WorkoutSession | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [running, setRunning] = useState(false);
  // A workout belongs to the account that started it.
  if (uid !== loadedFor) {
    setLoadedFor(uid);
    setSession(uid ? loadSession(uid) : null);
    setSetup(null);
    setRunning(false);
  }

  const open = running || !!setup;
  useEffect(() => {
    if (!open) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      closeAudio();
    };
  }, [open]);

  const host = useMemo<WorkoutHost>(
    () => ({
      session,
      setUp: setSetup,
      resumeWorkout() {
        if (!uid || !session) return;
        unlockAudio();
        setSession(reopen(session, lastSeen(uid), Date.now()));
        setRunning(true);
      },
      discard() {
        if (uid) dropSession(uid);
        setSession(null);
        setRunning(false);
      },
    }),
    [session, uid],
  );

  function start(warmup: boolean, routine: Routine) {
    if (!uid || !setup) return;
    unlockAudio();
    const s = startSession({ ...setup, routine, id: newId(), warmup }, logs.data ?? [], Date.now());
    storeSession(uid, s);
    setSession(s);
    setSetup(null);
    setRunning(true);
  }

  return (
    <HostContext value={host}>
      {children}
      {uid && setup && createPortal(<WorkoutSetup routine={setup.routine} replacing={session?.routine.name ?? null} loading={logs.isLoading} onStart={(w) => start(w, setup.routine)} onClose={() => setSetup(null)} />, document.body)}
      {uid &&
        running &&
        session &&
        createPortal(
          <WorkoutRunner
            key={session.id}
            initial={session}
            userId={uid}
            onChange={(s) => storeSession(uid, s)}
            onExit={(s) => {
              setSession(s);
              setRunning(false);
            }}
            onDiscard={host.discard}
            onSave={async (s, extra) => {
              // The day row has to exist first. Same ids every time, so a repeat save changes nothing.
              await write([
                { op: { kind: "upsert", table: "days", row: { ...s.day } }, cacheKey: cdKey(s.day.challenge_id) },
                {
                  op: {
                    kind: "upsert",
                    table: "workouts",
                    row: { id: s.id, day_id: s.day.id, type: "weights", started_at: new Date(s.startedAt).toISOString(), kb_snapshot: null, routine_log: finalizeLog(s.log), ...extra },
                  },
                  cacheKey: cdKey(s.day.challenge_id),
                },
              ]);
              if (loadDraft(uid, s.day.date)?.routineId === s.routine.id) clearDraft(uid, s.day.date);
              host.discard();
            }}
          />,
          document.body,
        )}
    </HostContext>
  );
}

/** Shown on every screen while a workout is waiting. */
export function ResumeWorkoutBanner() {
  const { session, resumeWorkout, discard } = useWorkoutHost();
  const [confirm, setConfirm] = useState(false);
  if (!session) return null;
  return (
    <div className="mx-4 mt-3 rounded-2xl border border-gold/50 bg-gold/15 p-3">
      <p className="font-semibold">{session.finishedAt ? `${session.routine.name} is ready to save` : `${session.routine.name} is still going`}</p>
      <p className="text-xs text-muted">{confirm ? "This throws away the sets from this workout." : "Pick up right where you left off."}</p>
      <div className="mt-2 flex gap-2">
        {confirm ? (
          <>
            <Button variant="danger" onClick={() => { setConfirm(false); discard(); }}>Yes, discard it</Button>
            <Button variant="secondary" onClick={() => setConfirm(false)}>Keep it</Button>
          </>
        ) : (
          <>
            <Button className="flex-1" onClick={resumeWorkout}>{session.finishedAt ? "Finish up" : "Resume workout"}</Button>
            <Button variant="ghost" onClick={() => setConfirm(true)}>Discard</Button>
          </>
        )}
      </div>
    </div>
  );
}
