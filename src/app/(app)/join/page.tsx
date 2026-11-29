"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button, Card, Field, Input } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";

function Join() {
  const params = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(params.get("bad") ? "That invite code didn't work. Double-check it." : null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error } = await supabase().rpc("redeem_invite", { code, name });
    setBusy(false);
    if (error) return setError(error.message);
    if (!data) return setError("That invite code didn't work. Double-check it.");
    await qc.invalidateQueries({ queryKey: ["member"] });
    router.replace("/onboarding");
  }

  return (
    <div className="pt-16">
      <Card className="p-5">
        <h1 className="font-display text-2xl uppercase">Show your ticket</h1>
        <p className="mt-1 text-sm text-muted">Mean Joe is invite-only. Enter your code to join the roster.</p>
        <form onSubmit={submit} className="mt-4 flex flex-col gap-4">
          <Field label="Your name">{(id) => <Input id={id} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label="Invite code" error={error}>
            {(id) => <Input id={id} required autoCapitalize="characters" autoCorrect="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />}
          </Field>
          <Button type="submit" size="lg" loading={busy}>
            Join
          </Button>
          <Button type="button" variant="ghost" onClick={() => void supabase().auth.signOut().then(() => router.replace("/login"))}>
            Log out
          </Button>
        </form>
      </Card>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Join />
    </Suspense>
  );
}
