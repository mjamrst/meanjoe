"use client";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { updateChallenge } from "@/lib/challenge-actions";
import { booksKey, containersKey, favoritesKey, routineKey, useActiveChallenge, useAuth, useBooks, useContainers, useFavorites, useNutritionSettings, useOutbox, useRoutine, useWrite } from "@/lib/data";
import { newId } from "@/lib/ids";
import { supabase } from "@/lib/supabase/client";
import type { Challenge, KbExercise } from "@/lib/types";
import { TargetsForm } from "@/components/day/diet-summary";
import { AddBook } from "@/components/day/reading-card";
import { ArrowDownIcon, ArrowUpIcon, Button, Card, Field, Input, PlusIcon, Segmented, Textarea, TrashIcon } from "@/components/ui";

export function SettingsScreen() {
  return (
    <div className="flex flex-col gap-5 pt-6">
      <h1 className="font-display text-3xl uppercase">Playbook</h1>
      <ChallengeSection />
      <NutritionSection />
      <ContainersSection />
      <RoutineSection />
      <BooksSection />
      <InstallSection />
      <AppearanceSection />
      <AccountSection />
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4">
      <h2 className="mb-2 font-display text-lg uppercase tracking-wide text-muted">{title}</h2>
      <Card className="flex flex-col gap-4 p-4">{children}</Card>
    </section>
  );
}

function ChallengeSection() {
  const active = useActiveChallenge();
  if (!active.data) return null;
  return <ChallengeForm key={active.data.id} challenge={active.data} />;
}

function ChallengeForm({ challenge: c }: { challenge: Challenge }) {
  const qc = useQueryClient();
  const [name, setName] = useState(c.name);
  const [plan, setPlan] = useState(c.diet_plan);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "error">("idle");
  return (
    <Section id="challenge" title="Challenge">
      <Field label="Name">{(id) => <Input id={id} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      <Field label="Diet plan">{(id) => <Textarea id={id} maxLength={2000} value={plan} onChange={(e) => setPlan(e.target.value)} />}</Field>
      <p className="text-xs text-muted">
        Started {c.start_date} · {c.length_days} days · home zone {c.timezone}
      </p>
      <div className="flex items-center gap-3">
        <Button
          loading={saved === "saving"}
          onClick={async () => {
            setSaved("saving");
            try {
              await updateChallenge(c.id, { name: name.trim() || c.name, diet_plan: plan.trim() });
              await qc.invalidateQueries({ queryKey: ["challenges"] });
              setSaved("saved");
            } catch {
              setSaved("error");
            }
          }}
        >
          Save
        </Button>
        {saved === "saved" && <span className="text-sm text-ok">Saved</span>}
        {saved === "error" && <span className="text-sm text-danger">Couldn&apos;t save. Check your connection.</span>}
        <Link href="/onboarding" className="ml-auto text-sm text-muted underline-offset-4 hover:underline">
          Start a new challenge
        </Link>
      </div>
    </Section>
  );
}

function NutritionSection() {
  const settings = useNutritionSettings();
  const favorites = useFavorites();
  const write = useWrite();
  return (
    <Section id="nutrition" title="Food targets">
      <p className="text-xs text-muted">Private to you. Targets never affect whether a day is won.</p>
      {settings.data !== undefined && <TargetsForm key={settings.data ? "set" : "new"} settings={settings.data} />}
      {!!favorites.data?.length && (
        <div>
          <p className="mb-1 text-sm font-medium">Favorites</p>
          <ul className="divide-y divide-border">
            {favorites.data.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0 truncate">{f.name}</span>
                <Button size="sm" variant="danger" aria-label={`Remove ${f.name}`} onClick={() => void write([{ op: { kind: "delete", table: "food_favorites", match: { id: f.id } }, cacheKey: favoritesKey }])}>
                  <TrashIcon className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}

function ContainersSection() {
  const containers = useContainers();
  const write = useWrite();
  const [name, setName] = useState("");
  const [oz, setOz] = useState("");
  const save = (row: Record<string, unknown>) => write([{ op: { kind: "upsert", table: "water_containers", row }, cacheKey: containersKey }]);
  const list = containers.data ?? [];
  return (
    <Section id="containers" title="Water containers">
      {containers.isLoading && <div className="h-12 animate-pulse rounded-xl bg-surface-2" />}
      {list.map((c) => (
        <ContainerRow
          key={c.id}
          name={c.name}
          ounces={c.ounces}
          onSave={(n, o) => void save({ id: c.id, name: n, ounces: o, position: c.position })}
          onDelete={() => void write([{ op: { kind: "delete", table: "water_containers", match: { id: c.id } }, cacheKey: containersKey }])}
        />
      ))}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const o = Number(oz);
          if (!name.trim() || !(o > 0 && o <= 256)) return;
          void save({ id: newId(), name: name.trim(), ounces: o, position: (list.at(-1)?.position ?? 0) + 1 });
          setName("");
          setOz("");
        }}
      >
        <Input placeholder="e.g. Big jug" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} aria-label="Container name" />
        <Input className="w-24" type="number" inputMode="decimal" step="any" placeholder="oz" value={oz} onChange={(e) => setOz(e.target.value)} aria-label="Ounces" />
        <Button type="submit" variant="secondary" aria-label="Add container">
          <PlusIcon />
        </Button>
      </form>
    </Section>
  );
}

function ContainerRow({ name, ounces, onSave, onDelete }: { name: string; ounces: number; onSave: (n: string, o: number) => void; onDelete: () => void }) {
  const [n, setN] = useState(name);
  const [o, setO] = useState(String(ounces));
  const commit = () => {
    const num = Number(o);
    if (n.trim() && num > 0 && num <= 256 && (n !== name || num !== ounces)) onSave(n.trim(), num);
  };
  return (
    <div className="flex gap-2">
      <Input value={n} maxLength={40} onChange={(e) => setN(e.target.value)} onBlur={commit} aria-label="Container name" />
      <Input className="w-24" type="number" inputMode="decimal" step="any" value={o} onChange={(e) => setO(e.target.value)} onBlur={commit} aria-label="Ounces" />
      <Button variant="danger" onClick={onDelete} aria-label={`Delete ${name}`}>
        <TrashIcon className="size-4" />
      </Button>
    </div>
  );
}

function RoutineSection() {
  const routine = useRoutine();
  if (routine.isLoading) return <Section id="routine" title="Kettlebell routine"><div className="h-24 animate-pulse rounded-xl bg-surface-2" /></Section>;
  return <RoutineEditor initial={routine.data ? { sets: routine.data.sets, exercises: routine.data.exercises } : { sets: 3, exercises: [] }} />;
}

function RoutineEditor({ initial }: { initial: { sets: number; exercises: KbExercise[] } }) {
  const { user } = useAuth();
  const write = useWrite();
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(false);

  const patch = (i: number, p: Partial<KbExercise>) => setDraft({ ...draft, exercises: draft.exercises.map((e, j) => (j === i ? { ...e, ...p } : e)) });
  const move = (i: number, d: -1 | 1) => {
    const ex = draft.exercises.slice();
    const j = i + d;
    if (j < 0 || j >= ex.length) return;
    [ex[i], ex[j]] = [ex[j], ex[i]];
    setDraft({ ...draft, exercises: ex });
  };

  return (
    <Section id="routine" title="Kettlebell routine">
      <p className="text-xs text-muted">Changes apply to future workouts. Logged workouts keep exactly what you did.</p>
      <div className="flex items-center justify-between">
        <span className="font-medium">Sets</span>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setDraft({ ...draft, sets: Math.max(1, draft.sets - 1) })} aria-label="Fewer sets">−</Button>
          <span className="w-8 text-center font-display text-xl">{draft.sets}</span>
          <Button size="sm" variant="secondary" onClick={() => setDraft({ ...draft, sets: Math.min(20, draft.sets + 1) })} aria-label="More sets">+</Button>
        </div>
      </div>
      <ol className="flex flex-col gap-3">
        {draft.exercises.map((e, i) => (
          <li key={e.id} className="flex flex-col gap-2 rounded-xl border border-border p-3">
            <div className="flex gap-2">
              <Input value={e.name} maxLength={80} onChange={(ev) => patch(i, { name: ev.target.value })} aria-label="Exercise name" />
              <Input className="w-20" type="number" inputMode="numeric" min={1} value={e.reps} onChange={(ev) => patch(i, { reps: Math.max(1, Number(ev.target.value) || 1) })} aria-label="Reps" />
            </div>
            <div className="flex items-center gap-1">
              <div className="w-44">
                <Segmented
                  value={e.per_side ? "side" : "total"}
                  onChange={(v) => patch(i, { per_side: v === "side" })}
                  options={[{ value: "total", label: "Reps" }, { value: "side", label: "Per arm" }]}
                />
              </div>
              <span className="flex-1" />
              <Button size="sm" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowUpIcon className="size-4" /></Button>
              <Button size="sm" variant="ghost" onClick={() => move(i, 1)} disabled={i === draft.exercises.length - 1} aria-label="Move down"><ArrowDownIcon className="size-4" /></Button>
              <Button size="sm" variant="danger" onClick={() => setDraft({ ...draft, exercises: draft.exercises.filter((_, j) => j !== i) })} aria-label="Remove exercise"><TrashIcon className="size-4" /></Button>
            </div>
          </li>
        ))}
      </ol>
      <Button variant="secondary" onClick={() => setDraft({ ...draft, exercises: [...draft.exercises, { id: newId(), name: "New exercise", reps: 10, per_side: false }] })}>
        <PlusIcon /> Add exercise
      </Button>
      <div className="flex items-center gap-3">
        <Button
          onClick={() => {
            const exercises = draft.exercises.filter((e) => e.name.trim()).map((e) => ({ ...e, name: e.name.trim() }));
            void write([{ op: { kind: "upsert", table: "kb_routines", row: { user_id: user!.id, sets: draft.sets, exercises } }, cacheKey: routineKey }]);
            setSaved(true);
            setTimeout(() => setSaved(false), 2000);
          }}
        >
          Save routine
        </Button>
        {saved && <span className="text-sm text-ok">Saved</span>}
      </div>
    </Section>
  );
}

function BooksSection() {
  const books = useBooks();
  const write = useWrite();
  const [adding, setAdding] = useState(false);
  return (
    <Section id="books" title="Bookshelf">
      {books.data?.length === 0 && <p className="text-sm text-muted">No books yet. Add the one you&apos;re reading.</p>}
      <ul className="divide-y divide-border">
        {books.data?.map((b) => (
          <li key={b.id} className="flex items-center justify-between gap-2 py-2">
            <span className="min-w-0">
              <span className="block truncate font-medium">{b.title}</span>
              {b.author && <span className="block truncate text-xs text-muted">{b.author}</span>}
            </span>
            <Button size="sm" variant="danger" aria-label={`Remove ${b.title}`} onClick={() => void write([{ op: { kind: "delete", table: "books", match: { id: b.id } }, cacheKey: booksKey }])}>
              <TrashIcon className="size-4" />
            </Button>
          </li>
        ))}
      </ul>
      <Button variant="secondary" onClick={() => setAdding(true)}>
        <PlusIcon /> Add book
      </Button>
      <AddBook
        open={adding}
        onClose={() => setAdding(false)}
        onAdd={async (title, author) => {
          const dup = books.data?.some((b) => b.title.toLowerCase() === title.trim().toLowerCase() && b.author.toLowerCase() === author.trim().toLowerCase());
          if (!dup) await write([{ op: { kind: "upsert", table: "books", row: { id: newId(), title: title.trim(), author: author.trim(), created_at: new Date().toISOString() } }, cacheKey: booksKey }]);
          setAdding(false);
        }}
      />
    </Section>
  );
}

function AppearanceSection() {
  const [theme, setTheme] = useState<"system" | "light" | "dark">(() => {
    try {
      const t = localStorage.getItem("mj-theme");
      return t === "light" || t === "dark" ? t : "system";
    } catch {
      return "system";
    }
  });
  return (
    <Section id="appearance" title="Appearance">
      <Segmented
        value={theme}
        onChange={(t) => {
          setTheme(t);
          try {
            if (t === "system") localStorage.removeItem("mj-theme");
            else localStorage.setItem("mj-theme", t);
          } catch {}
          if (t === "system") delete document.documentElement.dataset.theme;
          else document.documentElement.dataset.theme = t;
        }}
        options={[{ value: "system", label: "Auto" }, { value: "light", label: "Day game" }, { value: "dark", label: "Night game" }]}
      />
    </Section>
  );
}

const standaloneQuery = "(display-mode: standalone)";
function subscribeDisplayMode(cb: () => void) {
  const mq = window.matchMedia(standaloneQuery);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
/** True when running as an installed app (server render assumes installed, so nothing flashes). */
function useInstalled() {
  return useSyncExternalStore(
    subscribeDisplayMode,
    () => window.matchMedia(standaloneQuery).matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    () => true,
  );
}

function InstallSection() {
  const installed = useInstalled();
  if (installed) return null;
  return (
    <Section id="install" title="Put it on your phone">
      <Card className="p-4 text-sm">
        <p className="font-semibold">Install Mean Joe like an app</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
          <li>
            <b className="text-text">iPhone:</b> open this site in Safari, tap Share, then <b className="text-text">Add to Home Screen</b>.
          </li>
          <li>
            <b className="text-text">Android / Chrome:</b> open the browser menu and tap <b className="text-text">Install app</b>.
          </li>
        </ol>
        <p className="mt-2 text-xs text-muted">It opens full screen, works offline, and anything you log without signal syncs later.</p>
      </Card>
    </Section>
  );
}

function AccountSection() {
  const { user } = useAuth();
  const router = useRouter();
  const { pending } = useOutbox();
  const [confirm, setConfirm] = useState(false);
  return (
    <Section id="account" title="Account">
      <p className="text-sm text-muted">Signed in as {user?.email}</p>
      {confirm && pending.length > 0 && (
        <p className="rounded-xl bg-danger/10 p-3 text-sm text-danger">
          {pending.length} change{pending.length > 1 ? "s" : ""} haven&apos;t synced yet. They stay on this phone and upload next time you log in here.
        </p>
      )}
      <Button
        variant="secondary"
        onClick={async () => {
          if (pending.length && !confirm) return setConfirm(true);
          await supabase().auth.signOut();
          router.replace("/login");
        }}
      >
        {confirm && pending.length ? "Log out anyway" : "Log out"}
      </Button>
    </Section>
  );
}
