"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useChallenge } from "../app-shell";
import { useAuth, useBooks, useChallenges } from "@/lib/data";
import { formatLong } from "@/lib/dates";
import { supabase } from "@/lib/supabase/client";
import { BookIcon, cx, EmptyState, ErrorState, Input, LoadingScreen } from "../ui";
import { PageHeader } from "../progress/shared";

interface PassageRow {
  id: string;
  date: string;
  day_number: number;
  passage: string;
  pages_read: number | null;
  book_id: string | null;
  challenge_id: string;
}

/** Every saved takeaway across all challenges. Refreshes after queued writes land ("list" key). */
function usePassages() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["list", "passages", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase()
        .from("days")
        .select("id, date, day_number, passage, pages_read, book_id, challenge_id")
        .not("passage", "is", null)
        .order("date", { ascending: false });
      if (error) throw new Error(error.message);
      return (data as PassageRow[]).filter((r) => r.passage.trim());
    },
  });
}

export function PassagesView() {
  const active = useChallenge();
  const q = usePassages();
  const books = useBooks();
  const challenges = useChallenges();
  const [filter, setFilter] = useState("");

  const groups = useMemo(() => {
    const rows = q.data ?? [];
    const needle = filter.trim().toLowerCase();
    const bookById = new Map((books.data ?? []).map((b) => [b.id, b]));
    const map = new Map<string, { key: string; title: string; author: string | null; rows: PassageRow[] }>();
    for (const r of rows) {
      const b = r.book_id ? bookById.get(r.book_id) : undefined;
      if (needle && !`${r.passage} ${b?.title ?? ""} ${b?.author ?? ""}`.toLowerCase().includes(needle)) continue;
      const key = b?.id ?? "none";
      const g = map.get(key) ?? { key, title: b?.title ?? "No book picked", author: b?.author ?? null, rows: [] };
      g.rows.push(r);
      map.set(key, g);
    }
    // Most recently read book first; "no book" last.
    return [...map.values()].sort((a, b) => (a.key === "none" ? 1 : b.key === "none" ? -1 : b.rows[0].date.localeCompare(a.rows[0].date)));
  }, [q.data, books.data, filter]);

  if (q.isLoading) return <LoadingScreen label="Opening the playbook…" />;
  if (q.error) return <div className="pt-6"><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></div>;

  const total = q.data?.length ?? 0;
  const bookCount = new Set((q.data ?? []).map((r) => r.book_id).filter(Boolean)).size;
  const challengeName = (id: string) => (challenges.data && challenges.data.length > 1 ? challenges.data.find((c) => c.id === id)?.name : null);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow={`${total} takeaway${total === 1 ? "" : "s"} · ${bookCount} book${bookCount === 1 ? "" : "s"}`} title="Passages" sub="The best of what you read." />

      {total === 0 ? (
        <EmptyState
          title="Nothing saved yet"
          message="Add a takeaway on the Reading card each day and it lands here, grouped by book."
          action={
            <Link href="/#reading" className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gold px-5 font-semibold text-on-gold">
              <BookIcon className="size-5" /> Go to today&apos;s reading
            </Link>
          }
        />
      ) : (
        <>
          <Input type="search" placeholder="Search passages or books" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Search passages" />
          {groups.length === 0 && <p className="text-center text-sm text-muted">No passages match “{filter}”.</p>}
          {groups.map((g) => (
            <section key={g.key} className="rounded-card bg-surface p-4 shadow-card" aria-label={g.title}>
              <header className="mb-3 flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: "color-mix(in srgb, var(--c-reading) 15%, transparent)", color: "var(--c-reading)" }}>
                  <BookIcon className="size-5" />
                </span>
                <div className="min-w-0">
                  <h2 className={cx("font-display text-lg uppercase leading-tight", g.key === "none" && "text-muted")}>{g.title}</h2>
                  <p className="text-xs text-muted">
                    {g.author ? `${g.author} · ` : ""}
                    {g.rows.length} passage{g.rows.length === 1 ? "" : "s"}
                  </p>
                </div>
              </header>
              <ol className="flex flex-col gap-3">
                {g.rows.map((r) => (
                  <li key={r.id} className="border-l-2 pl-3" style={{ borderColor: "var(--c-reading)" }}>
                    <blockquote className="whitespace-pre-wrap text-[15px] leading-relaxed">{r.passage}</blockquote>
                    <p className="mt-1 text-xs text-muted">
                      {r.challenge_id === active.id ? (
                        <Link href={`/day/${r.date}`} className="underline-offset-4 hover:underline">
                          Day {r.day_number} · {formatLong(r.date)}
                        </Link>
                      ) : (
                        <>
                          Day {r.day_number} · {formatLong(r.date)}
                          {challengeName(r.challenge_id) ? ` · ${challengeName(r.challenge_id)}` : ""}
                        </>
                      )}
                      {r.pages_read ? ` · ${r.pages_read} pages` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
