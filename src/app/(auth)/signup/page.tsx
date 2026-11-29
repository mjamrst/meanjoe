"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, Field, Input } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", password: "", code: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (form.password.length < 8) return setError("Use at least 8 characters.");
    setBusy(true);
    const sb = supabase();
    const { data, error } = await sb.auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: { emailRedirectTo: `${location.origin}/auth/callback` },
    });
    if (error) {
      setBusy(false);
      return setError(error.message);
    }
    if (!data.session) {
      // Email confirmation is on for this project: they'll finish at /join after confirming.
      setBusy(false);
      return setError("Check your email to confirm, then log in and enter your invite code.");
    }
    const { data: ok, error: rpcErr } = await sb.rpc("redeem_invite", { code: form.code, name: form.name });
    if (rpcErr || !ok) {
      router.replace(`/join?bad=1`);
      return;
    }
    router.replace("/onboarding");
  }

  return (
    <Card className="p-5">
      <h1 className="font-display text-2xl uppercase">Join the team</h1>
      <p className="mt-1 text-sm text-muted">Mean Joe is invite-only. Grab a code from whoever recruited you.</p>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-4">
        <Field label="Your name">{(id) => <Input id={id} autoComplete="given-name" required maxLength={60} value={form.name} onChange={set("name")} />}</Field>
        <Field label="Email">{(id) => <Input id={id} type="email" autoComplete="email" inputMode="email" required value={form.email} onChange={set("email")} />}</Field>
        <Field label="Password" hint="8+ characters">
          {(id) => <Input id={id} type="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={set("password")} />}
        </Field>
        <Field label="Invite code" error={error}>
          {(id) => <Input id={id} required autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder="MEAN75-XXXXXX" value={form.code} onChange={set("code")} />}
        </Field>
        <Button type="submit" size="lg" loading={busy}>
          Sign me up
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        Already on the roster?{" "}
        <Link href="/login" className="font-semibold text-gold-strong">
          Log in
        </Link>
      </p>
    </Card>
  );
}
