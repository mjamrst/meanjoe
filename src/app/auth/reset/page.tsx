"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, Field, Input } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";

export default function ResetPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters.");
    setBusy(true);
    const sb = supabase();
    const { error } = await sb.auth.updateUser({ password });
    if (error) {
      setBusy(false);
      return setError(error.message.includes("session") ? "This reset link expired. Request a new one." : error.message);
    }
    await sb.auth.signOut();
    router.replace("/login?notice=password-updated");
  }

  return (
    <main className="mx-auto max-w-md px-5 pt-16">
      <Card className="p-5">
        <h1 className="font-display text-2xl uppercase">New password</h1>
        <form onSubmit={submit} className="mt-4 flex flex-col gap-4">
          <Field label="New password" hint="8+ characters" error={error}>
            {(id) => <Input id={id} type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          <Button type="submit" size="lg" loading={busy}>
            Save password
          </Button>
        </form>
      </Card>
    </main>
  );
}
