"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, Card, Field, Input } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const notice = params.get("notice");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setError(error.message === "Invalid login credentials" ? "That email and password don't match." : error.message);
      setBusy(false);
      return;
    }
    const next = params.get("next");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
    router.refresh();
  }

  return (
    <Card className="p-5">
      <h1 className="font-display text-2xl uppercase">Take the field</h1>
      {notice === "password-updated" && <p className="mt-2 rounded-lg bg-ok/10 p-3 text-sm text-ok">Password updated. Log in with the new one.</p>}
      {notice === "link-expired" && <p className="mt-2 rounded-lg bg-danger/10 p-3 text-sm text-danger">That link expired or was already used. Request a fresh one from &ldquo;Forgot password&rdquo;.</p>}
      <form onSubmit={submit} className="mt-4 flex flex-col gap-4">
        <Field label="Email">
          {(id) => <Input id={id} type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <Field label="Password" error={error}>
          {(id) => <Input id={id} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        <Button type="submit" size="lg" loading={busy}>
          Log in
        </Button>
      </form>
      <div className="mt-4 text-center text-sm">
        <Link href="/forgot-password" className="text-muted underline-offset-4 hover:underline">
          Forgot password?
        </Link>
      </div>
      <div className="mt-5 border-t border-border pt-5 text-center">
        <p className="mb-2 text-sm text-muted">New here? Got an invite code?</p>
        <Link
          href="/signup"
          className="flex min-h-12 items-center justify-center rounded-2xl border-2 border-gold font-semibold text-gold-strong transition active:scale-[0.98]"
        >
          Join the team
        </Link>
      </div>
    </Card>
  );
}
