"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, Field, Input, Textarea } from "@/components/ui";
import { startChallenge } from "@/lib/challenge-actions";
import { useActiveChallenge, useMember } from "@/lib/data";
import { deviceTimezone, todayIn } from "@/lib/dates";

export default function OnboardingPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const member = useMember();
  const active = useActiveChallenge();
  const [form, setForm] = useState(() => ({
    name: "75 Hard",
    start_date: todayIn(),
    length_days: "75",
    diet_plan: "",
  }));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tz = deviceTimezone();
  const first = member.data?.display_name;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const length = Number(form.length_days);
    if (!Number.isInteger(length) || length < 1 || length > 1000) return setError("Pick a length between 1 and 1000 days.");
    setBusy(true);
    setError(null);
    try {
      await startChallenge({ name: form.name.trim() || "75 Hard", start_date: form.start_date, length_days: length, timezone: tz, diet_plan: form.diet_plan.trim() });
      await qc.invalidateQueries({ queryKey: ["challenges"] });
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the challenge. Check your connection.");
      setBusy(false);
    }
  }

  return (
    <div className="pt-8">
      <div className="mb-6 text-center">
        <p className="font-display text-6xl font-bold text-gold">75</p>
        <h1 className="font-display text-3xl uppercase">{first ? `Welcome to camp, ${first}` : "Welcome to camp"}</h1>
        <p className="mt-1 text-sm text-muted">Set the schedule. Then we go to work.</p>
      </div>
      {active.data && (
        <p className="mb-4 rounded-xl bg-gold/15 p-3 text-sm">
          Starting a new challenge ends <b>{active.data.name}</b>. Its history stays viewable.
        </p>
      )}
      <Card className="p-5">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label="Challenge name">{(id) => <Input id={id} maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}</Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Day 1">{(id) => <Input id={id} type="date" required value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />}</Field>
            <Field label="Days">{(id) => <Input id={id} type="number" inputMode="numeric" min={1} max={1000} required value={form.length_days} onChange={(e) => setForm({ ...form, length_days: e.target.value })} />}</Field>
          </div>
          <Field label="Your diet plan" hint="Shown on the diet card as a reminder. e.g. “High protein, no added sugar, 2,200 kcal.”">
            {(id) => <Textarea id={id} maxLength={2000} value={form.diet_plan} onChange={(e) => setForm({ ...form, diet_plan: e.target.value })} />}
          </Field>
          <p className="text-xs text-muted">Home time zone: {tz}. Each day follows your phone&apos;s calendar date, wherever you are.</p>
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button type="submit" size="lg" loading={busy}>
            Kick off
          </Button>
        </form>
      </Card>
    </div>
  );
}
