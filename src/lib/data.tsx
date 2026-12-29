"use client";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { createContext, use, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { supabase } from "./supabase/client";
import {
  enqueue,
  getOutboxState,
  loadOutbox,
  flush,
  onOpSuccess,
  subscribe,
  type Op,
  type OutboxState,
  type QueuedOp,
} from "./outbox";
import { applyToChallengeData, applyToList, emptyChallengeData, type ChallengeData } from "./overlay";
import type { Book, Challenge, FoodFavorite, NutritionSettings, Routine, WaterContainer } from "./types";
import type { HistoryRow } from "./routines";

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
interface AuthState {
  user: User | null;
  loading: boolean;
}
const AuthContext = createContext<AuthState>({ user: null, loading: true });
export const useAuth = () => use(AuthContext);

function applyCached(old: unknown, q: QueuedOp): unknown {
  if (!old || !q.cacheKey) return old;
  if (q.op.kind !== "upsert" && q.op.kind !== "delete") return old;
  if (q.cacheKey[0] === "cd") return applyToChallengeData(old as ChallengeData, q.op);
  return applyToList(old as Record<string, unknown>[], q.op, q.op.table);
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [qc] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, retry: 2, refetchOnWindowFocus: true },
        },
      }),
  );
  const [auth, setAuth] = useState<AuthState>({ user: null, loading: true });

  useEffect(() => {
    void loadOutbox();
    // When the server confirms a write, fold it into the cached server data so the
    // UI never flickers between "pending overlay" and "refetched".
    const off = onOpSuccess((q) => {
      if (q.cacheKey) qc.setQueryData(q.cacheKey, (old: unknown) => applyCached(old, q));
    });
    // Once everything queued has landed, reconcile with the server in the background.
    let hadPending = getOutboxState().pending.length > 0;
    const offSub = subscribe(() => {
      const n = getOutboxState().pending.length;
      if (hadPending && n === 0) void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === "cd" || q.queryKey[0] === "list" });
      hadPending = n > 0;
    });
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => {
      setAuth({ user: data.session?.user ?? null, loading: false });
    });
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      setAuth({ user: session?.user ?? null, loading: false });
      if (event === "SIGNED_OUT") qc.clear();
      // A queue left by this account (e.g. before re-login) can go out now.
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") void flush();
    });
    return () => {
      off();
      offSub();
      sub.subscription.unsubscribe();
    };
  }, [qc]);

  return (
    <AuthContext value={auth}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </AuthContext>
  );
}

// ---------------------------------------------------------------------------
// Outbox access
// ---------------------------------------------------------------------------
const serverOutbox: OutboxState = { pending: [], failed: [], online: true, syncing: false };
export function useOutbox(): OutboxState {
  const { user } = useAuth();
  const s = useSyncExternalStore(subscribe, getOutboxState, () => serverOutbox);
  return useMemo(
    () => ({ ...s, pending: s.pending.filter((p) => p.userId === user?.id), failed: s.failed.filter((p) => p.userId === user?.id) }),
    [s, user?.id],
  );
}

/** Server data with not-yet-confirmed local writes applied on top. */
function useOverlay<T>(key: readonly unknown[], server: T | undefined, table: string | null): T | undefined {
  const { pending } = useOutbox();
  const keyStr = key.join("|");
  return useMemo(() => {
    if (server === undefined) return undefined;
    const mine = pending.filter((p) => p.cacheKey?.join("|") === keyStr);
    return mine.reduce<T>(
      (d, p) => (table ? (applyToList(d as Record<string, unknown>[], p.op, table) as T) : (applyToChallengeData(d as ChallengeData, p.op) as T)),
      server,
    );
  }, [pending, server, keyStr, table]);
}

export function useWrite() {
  const { user } = useAuth();
  const uid = user?.id;
  return useCallback(
    async (ops: Array<{ op: Op; cacheKey?: readonly unknown[] }>) => {
      if (!uid) throw new Error("Not signed in");
      if (ops.length) await enqueue(uid, ops);
    },
    [uid],
  );
}

async function unwrap<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------
export function useMember() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["member", user?.id],
    enabled: !!user,
    queryFn: () =>
      unwrap(supabase().from("members").select("user_id, display_name").eq("user_id", user!.id).maybeSingle()) as Promise<{
        user_id: string;
        display_name: string | null;
      } | null>,
  });
}

export function useChallenges() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["challenges", user?.id],
    enabled: !!user,
    queryFn: () =>
      unwrap(supabase().from("challenges").select("*").order("created_at", { ascending: false })) as Promise<Challenge[]>,
  });
}

export function useActiveChallenge() {
  const q = useChallenges();
  return { ...q, data: q.data ? (q.data.find((c) => c.status === "active") ?? null) : undefined };
}

export const cdKey = (challengeId: string) => ["cd", challengeId] as const;

export function useChallengeData(challengeId: string | undefined) {
  const key = cdKey(challengeId ?? "none");
  const q = useQuery({
    queryKey: key,
    enabled: !!challengeId,
    queryFn: async (): Promise<ChallengeData> => {
      const rows = await unwrap(
        supabase()
          .from("days")
          .select("*, workouts(*), meals(*), snacks(*), water_entries(*), progress_photos(*)")
          .eq("challenge_id", challengeId!)
          .order("date"),
      );
      const out = emptyChallengeData();
      for (const r of rows as Array<Record<string, unknown>>) {
        const { workouts, meals, snacks, water_entries, progress_photos, ...day } = r;
        const d = day as unknown as ChallengeData["days"][number];
        // Postgres numerics arrive as strings.
        out.days.push({ ...d, weight_lb: d.weight_lb == null ? null : Number(d.weight_lb) });
        out.workouts.push(...(workouts as ChallengeData["workouts"]));
        out.meals.push(...(meals as ChallengeData["meals"]));
        out.snacks.push(...(snacks as ChallengeData["snacks"]));
        out.water_entries.push(
          ...(water_entries as ChallengeData["water_entries"]).map((w) => ({ ...w, ounces: Number(w.ounces) })),
        );
        out.progress_photos.push(...(progress_photos as ChallengeData["progress_photos"]));
      }
      return out;
    },
  });
  const data = useOverlay(key, q.data, null);
  return { ...q, data };
}

function useTable<T extends Record<string, unknown>>(
  table: string,
  key: readonly unknown[],
  build: () => PromiseLike<{ data: unknown; error: { message: string } | null }>,
  enabled = true,
) {
  const q = useQuery({ queryKey: key, enabled, queryFn: () => unwrap(build()) as Promise<T[]> });
  const data = useOverlay<T[]>(key, q.data, table);
  return { ...q, data };
}

export const containersKey = ["list", "water_containers"] as const;
export function useContainers() {
  const { user } = useAuth();
  const r = useTable<WaterContainer & Record<string, unknown>>(
    "water_containers",
    containersKey,
    () => supabase().from("water_containers").select("*").order("position"),
    !!user,
  );
  const data = useMemo(
    () => r.data?.map((c) => ({ ...c, ounces: Number(c.ounces) })).sort((a, b) => a.position - b.position),
    [r.data],
  );
  return { ...r, data };
}

export const booksKey = ["list", "books"] as const;
export function useBooks() {
  const { user } = useAuth();
  return useTable<Book & Record<string, unknown>>(
    "books",
    booksKey,
    () => supabase().from("books").select("*").order("created_at", { ascending: false }),
    !!user,
  );
}

export const routinesKey = ["list", "routines"] as const;
/** This person's routines, archived ones included, in their chosen order. */
export function useRoutines() {
  const { user } = useAuth();
  const r = useTable<Routine & Record<string, unknown>>(
    "routines",
    routinesKey,
    () => supabase().from("routines").select("*"),
    !!user,
  );
  const data = useMemo(
    () => r.data?.slice().sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at)) as Routine[] | undefined,
    [r.data],
  );
  return { ...r, data };
}

/** Every workout with exercise detail, across all challenges, newest first. */
export function useExerciseLogs() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["list", "exercise_logs"],
    enabled: !!user,
    queryFn: () =>
      unwrap(
        supabase()
          .from("workouts")
          .select("id, started_at, kb_snapshot, routine_log")
          .or("kb_snapshot.not.is.null,routine_log.not.is.null")
          .order("started_at", { ascending: false }),
      ) as Promise<HistoryRow[]>,
  });
}

export const favoritesKey = ["list", "food_favorites"] as const;
export function useFavorites() {
  const { user } = useAuth();
  const r = useTable<FoodFavorite & Record<string, unknown>>(
    "food_favorites",
    favoritesKey,
    () => supabase().from("food_favorites").select("*").order("created_at", { ascending: false }),
    !!user,
  );
  const data = useMemo(() => r.data?.slice().sort((a, b) => a.name.localeCompare(b.name)), [r.data]);
  return { ...r, data };
}

export const nutritionSettingsKey = ["list", "nutrition_settings"] as const;
/** undefined = still loading, null = never asked, row with nulls = chose no target. */
export function useNutritionSettings() {
  const { user } = useAuth();
  const r = useTable<NutritionSettings & Record<string, unknown>>(
    "nutrition_settings",
    nutritionSettingsKey,
    () => supabase().from("nutrition_settings").select("*"),
    !!user,
  );
  return { ...r, data: r.data ? (r.data[0] ?? null) : undefined };
}

export const celebrationsKey = (challengeId: string) => ["list", "celebrations_seen", challengeId] as const;
export function useCelebrationsSeen(challengeId: string | undefined) {
  return useTable<{ key: string; challenge_id: string } & Record<string, unknown>>(
    "celebrations_seen",
    celebrationsKey(challengeId ?? "none"),
    () => supabase().from("celebrations_seen").select("key, challenge_id").eq("challenge_id", challengeId!),
    !!challengeId,
  );
}

export function useInvalidate() {
  const qc = useQueryClient();
  return (key: readonly unknown[]) => qc.invalidateQueries({ queryKey: key });
}
