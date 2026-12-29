"use client";
/**
 * Durable write queue. Every mutation is written to IndexedDB *before* it is sent,
 * then replayed in order until the server confirms it. Survives reloads, app kills,
 * and flaky phone connections. Writes are idempotent (client-generated ids + upsert)
 * so replaying after an ambiguous failure is always safe.
 */
import { createStore, get, set } from "idb-keyval";
import { supabase, PHOTO_BUCKET } from "./supabase/client";

export type Table =
  | "days"
  | "workouts"
  | "meals"
  | "snacks"
  | "food_favorites"
  | "nutrition_settings"
  | "water_entries"
  | "progress_photos"
  | "water_containers"
  | "kb_routines" // no longer written; kept so changes queued by an older version still send
  | "routines"
  | "books"
  | "celebrations_seen"
  | "members"
  | "challenges";

export type Op =
  | { kind: "upsert"; table: Table; row: Record<string, unknown>; onConflict?: string }
  | { kind: "delete"; table: Table; match: Record<string, string> }
  | { kind: "upload"; path: string; blob: Blob; contentType: string }
  | { kind: "remove"; paths: string[] };

export interface QueuedOp {
  qid: string;
  userId: string;
  createdAt: number;
  tries: number;
  lastError?: string;
  /** react-query key whose cached server data should absorb this op on success */
  cacheKey?: readonly unknown[];
  op: Op;
}

export interface OutboxState {
  pending: QueuedOp[];
  failed: QueuedOp[];
  online: boolean;
  syncing: boolean;
}

const KEY = "ops-v1";
const FAILED_KEY = "failed-v1";
let store: ReturnType<typeof createStore> | null = null;
const idb = () => (store ??= createStore("meanjoe", "outbox"));

let state: OutboxState = { pending: [], failed: [], online: true, syncing: false };
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();
const successHandlers = new Set<(q: QueuedOp) => void>();
const blobUrls = new Map<string, string>();
let memoryOnly = false;

function emit() {
  for (const l of listeners) l();
}

function setState(patch: Partial<OutboxState>) {
  state = { ...state, ...patch };
  emit();
}

async function persist() {
  if (memoryOnly) return;
  try {
    await set(KEY, state.pending, idb());
    await set(FAILED_KEY, state.failed, idb());
  } catch {
    memoryOnly = true; // private mode / storage blocked: keep going in memory
  }
}

function trackBlob(q: QueuedOp) {
  if (q.op.kind === "upload" && !blobUrls.has(q.op.path)) {
    blobUrls.set(q.op.path, URL.createObjectURL(q.op.blob));
  }
}

export function loadOutbox(): Promise<void> {
  if (loaded) return loaded;
  loaded = (async () => {
    try {
      const [pending, failed] = await Promise.all([
        get<QueuedOp[]>(KEY, idb()),
        get<QueuedOp[]>(FAILED_KEY, idb()),
      ]);
      // Keep anything enqueued before load finished.
      const merged = [...(pending ?? []), ...state.pending.filter((p) => !(pending ?? []).some((x) => x.qid === p.qid))];
      merged.forEach(trackBlob);
      setState({ pending: merged, failed: failed ?? [] });
    } catch {
      memoryOnly = true;
    }
    if (typeof window !== "undefined") {
      setState({ online: navigator.onLine });
      window.addEventListener("online", () => {
        setState({ online: true });
        void flush();
      });
      window.addEventListener("offline", () => setState({ online: false }));
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") void flush();
      });
      window.addEventListener("pagehide", () => void persist());
      setInterval(() => void flush(), 15_000);
    }
  })();
  // Replay anything left over from a previous visit right away.
  void loaded.then(() => flush());
  return loaded;
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
export const getOutboxState = () => state;

export function onOpSuccess(h: (q: QueuedOp) => void) {
  successHandlers.add(h);
  return () => successHandlers.delete(h);
}

/** Local object URL for a photo that is still waiting to upload. */
export function pendingBlobUrl(path: string | null | undefined): string | undefined {
  return path ? blobUrls.get(path) : undefined;
}

export async function enqueue(userId: string, ops: Array<{ op: Op; cacheKey?: readonly unknown[] }>) {
  await loadOutbox();
  const now = Date.now();
  const queued: QueuedOp[] = ops.map((o, i) => ({
    qid: `${now}-${i}-${crypto.randomUUID()}`,
    userId,
    createdAt: now,
    tries: 0,
    cacheKey: o.cacheKey,
    op: o.op,
  }));
  queued.forEach(trackBlob);
  setState({ pending: [...state.pending, ...queued] });
  await persist();
  void flush();
}

export async function retryFailed() {
  setState({ pending: [...state.pending, ...state.failed.map((f) => ({ ...f, tries: 0 }))], failed: [] });
  await persist();
  void flush();
}

export async function discardFailed() {
  setState({ failed: [] });
  await persist();
}

/** Remove queued ops belonging to other accounts (after sign-out / account switch). */
export async function dropOpsNotOwnedBy(userId: string | null) {
  await loadOutbox();
  setState({
    pending: state.pending.filter((p) => p.userId === userId),
    failed: state.failed.filter((p) => p.userId === userId),
  });
  await persist();
}

type Outcome = { ok: true } | { ok: false; retry: boolean; message: string };

function classify(status: number | undefined, message: string): Outcome {
  // status 0/undefined => network failure; 401 => token refresh; 408/429/5xx => transient
  const s = status ?? 0;
  const retry = s === 0 || s === 401 || s === 403 && /jwt/i.test(message) || s === 408 || s === 429 || s >= 500;
  return { ok: false, retry, message };
}

async function run(op: Op): Promise<Outcome> {
  const sb = supabase();
  try {
    switch (op.kind) {
      case "upsert": {
        const { error, status } = await sb
          .from(op.table)
          .upsert(op.row, op.onConflict ? { onConflict: op.onConflict } : undefined);
        return error ? classify(status, error.message) : { ok: true };
      }
      case "delete": {
        let q = sb.from(op.table).delete();
        for (const [k, v] of Object.entries(op.match)) q = q.eq(k, v);
        const { error, status } = await q;
        return error ? classify(status, error.message) : { ok: true };
      }
      case "upload": {
        const { error } = await sb.storage
          .from(PHOTO_BUCKET)
          .upload(op.path, op.blob, { contentType: op.contentType, upsert: true, cacheControl: "3600" });
        if (!error) return { ok: true };
        const status = Number((error as { statusCode?: string | number }).statusCode ?? (error as { status?: number }).status ?? 0);
        return classify(status, error.message);
      }
      case "remove": {
        const { error } = await sb.storage.from(PHOTO_BUCKET).remove(op.paths);
        // Removing old photos is best-effort cleanup; never block the queue on it.
        if (error) console.warn("photo cleanup failed", error.message);
        return { ok: true };
      }
    }
  } catch (e) {
    return { ok: false, retry: true, message: e instanceof Error ? e.message : String(e) };
  }
}

let flushing: Promise<void> | null = null;

export function flush(): Promise<void> {
  if (flushing) return flushing;
  flushing = (async () => {
    await loadOutbox();
    if (!state.pending.length) return;
    setState({ syncing: true });
    try {
      const { data } = await supabase().auth.getSession();
      const uid = data.session?.user.id;
      if (!uid) return;
      // Only send this account's ops; another account's queued ops wait for that account.
      for (;;) {
        const q = state.pending.find((p) => p.userId === uid);
        if (!q) break;
        const res = await run(q.op);
        if (res.ok) {
          for (const h of successHandlers) h(q);
          setState({ pending: state.pending.filter((p) => p.qid !== q.qid) });
          await persist();
        } else if (res.retry) {
          const updated = { ...q, tries: q.tries + 1, lastError: res.message };
          setState({ pending: state.pending.map((p) => (p.qid === q.qid ? updated : p)) });
          await persist();
          if (res.message && /jwt|token/i.test(res.message)) await supabase().auth.refreshSession();
          const delay = Math.min(30_000, 1000 * 2 ** Math.min(q.tries, 5));
          setTimeout(() => void flush(), delay);
          return;
        } else {
          // Permanent rejection (validation/RLS). Park it so the user can see it.
          setState({
            pending: state.pending.filter((p) => p.qid !== q.qid),
            failed: [...state.failed, { ...q, lastError: res.message }],
          });
          await persist();
        }
      }
    } finally {
      setState({ syncing: false });
    }
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Resolves true once everything this user queued has reached the server, false after `ms`. */
export async function waitForSync(userId: string, ms = 20_000): Promise<boolean> {
  const synced = () => !state.pending.some((p) => p.userId === userId);
  await loadOutbox();
  if (synced()) return true;
  return new Promise((resolve) => {
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      off();
      resolve(ok);
    };
    const timer = setTimeout(() => finish(synced()), ms);
    const off = subscribe(() => synced() && finish(true));
    void flush();
  });
}
