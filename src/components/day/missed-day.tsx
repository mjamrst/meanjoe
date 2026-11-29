"use client";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useChallenge } from "../app-shell";
import { celebrationsKey, useCelebrationsSeen, useWrite } from "@/lib/data";
import { startChallenge } from "@/lib/challenge-actions";
import { deviceTimezone, todayIn } from "@/lib/dates";
import { Button } from "../ui";

/** 75 Hard rule: miss a day, start over. We surface it; you make the call. */
export function MissedDayBanner({ date, dayNumber }: { date: string; dayNumber: number }) {
  const challenge = useChallenge();
  const seen = useCelebrationsSeen(challenge.id);
  const write = useWrite();
  const qc = useQueryClient();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = `keep-going:${date}`;
  if (!seen.data || seen.data.some((s) => s.key === key)) return null;

  return (
    <div className="rounded-card border-2 border-danger/40 bg-danger/5 p-4">
      <p className="font-display text-xl uppercase">Flag on the play</p>
      <p className="mt-1 text-sm">
        Day {dayNumber} isn&apos;t complete. If you just forgot to log something,{" "}
        <Link href={`/day/${date}`} className="font-semibold underline">
          finish Day {dayNumber}
        </Link>
        . Strict 75 Hard rules say a missed day means back to Day 1.
      </p>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="primary"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await startChallenge({
                name: challenge.name,
                start_date: todayIn(),
                length_days: challenge.length_days,
                timezone: deviceTimezone(),
                diet_plan: challenge.diet_plan,
              });
              await qc.invalidateQueries({ queryKey: ["challenges"] });
              router.replace("/");
            } catch (e) {
              setError(e instanceof Error ? e.message : "Couldn't restart. Check your connection.");
              setBusy(false);
            }
          }}
        >
          Restart at Day 1
        </Button>
        <Button
          variant="ghost"
          onClick={() =>
            void write([{ op: { kind: "upsert", table: "celebrations_seen", row: { challenge_id: challenge.id, key } }, cacheKey: celebrationsKey(challenge.id) }])
          }
        >
          Keep counting
        </Button>
      </div>
    </div>
  );
}
