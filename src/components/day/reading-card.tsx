"use client";
import Link from "next/link";
import { useState } from "react";
import { useBooks } from "@/lib/data";
import type { DayActions } from "@/lib/day-actions";
import type { CategoryStatus } from "@/lib/rules";
import type { DayRow } from "@/lib/types";
import { BookIcon, Button, CheckRow, Field, Input, Sheet, Textarea } from "../ui";
import { CategoryCard, useAutosave } from "./category-card";

const COLOR = "var(--c-reading)";

export function ReadingCard({ day, lastBookId, status, actions }: { day: DayRow | null; lastBookId: string | null; status: CategoryStatus; actions: DayActions }) {
  const books = useBooks();
  const [adding, setAdding] = useState(false);
  const passage = useAutosave(day?.passage ?? "", (v) => void actions.patchDay({ passage: v.trim() ? v : null }));
  const pages = useAutosave(day?.pages_read != null ? String(day.pages_read) : "", (v) => {
    const n = v === "" ? null : Math.max(0, Math.min(5000, Math.round(Number(v))));
    void actions.patchDay({ pages_read: Number.isNaN(n) ? null : n });
  });
  const current = books.data?.find((b) => b.id === day?.book_id);
  // Default to the book from your last reading day so checking off is one tap.
  const suggestion = !day?.book_id ? (books.data?.find((b) => b.id === lastBookId) ?? books.data?.[0]) : undefined;

  return (
    <CategoryCard id="reading" icon={<BookIcon className="size-6" />} title="Reading" color={COLOR} status={status} summary={current ? `${current.title}` : "Ten pages. Film study."}>
      <CheckRow
        checked={!!day?.reading_done}
        onChange={(v) => void actions.patchDay(v && suggestion ? { reading_done: v, book_id: suggestion.id } : { reading_done: v })}
        label="Read 10+ pages"
        sub="Non-fiction. Audiobooks don't count."
        color={COLOR}
      />
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <Field label="Book">
          {(id) => (
            <select
              id={id}
              value={day?.book_id ?? ""}
              onChange={(e) => {
                if (e.target.value === "__new") setAdding(true);
                else void actions.patchDay({ book_id: e.target.value || null });
              }}
              className="min-h-12 w-full rounded-xl border border-border bg-surface px-3 text-text"
            >
              <option value="">{books.isLoading ? "Loading…" : "Choose a book"}</option>
              {books.data?.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                  {b.author ? ` (${b.author})` : ""}
                </option>
              ))}
              <option value="__new">+ Add a new book</option>
            </select>
          )}
        </Field>
        <Field label="Pages">
          {(id) => <Input id={id} type="number" inputMode="numeric" min={0} placeholder="10" value={pages.value} onChange={(e) => pages.onChange(e.target.value)} onBlur={pages.flush} />}
        </Field>
      </div>
      <Field label="Today's takeaway" hint="A passage, idea, or concept worth keeping.">
        {(id) => <Textarea id={id} rows={3} maxLength={5000} value={passage.value} onChange={(e) => passage.onChange(e.target.value)} onBlur={passage.flush} />}
      </Field>
      <div className="-mt-2 flex justify-between text-xs text-muted">
        <Link href="/passages" className="min-h-9 content-center underline-offset-4 hover:underline">
          All passages →
        </Link>
        <Link href="/settings#books" className="min-h-9 content-center underline-offset-4 hover:underline">
          Manage books
        </Link>
      </div>
      <AddBook
        open={adding}
        onClose={() => setAdding(false)}
        onAdd={async (title, author) => {
          const id = await actions.addBook(title, author, books.data ?? []);
          await actions.patchDay({ book_id: id });
          setAdding(false);
        }}
      />
    </CategoryCard>
  );
}

export function AddBook({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (title: string, author: string) => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  return (
    <Sheet open={open} onClose={onClose} title="Add a book">
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim()) return;
          await onAdd(title, author);
          setTitle("");
          setAuthor("");
        }}
      >
        <Field label="Title">{(id) => <Input id={id} autoFocus required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <Field label="Author">{(id) => <Input id={id} maxLength={200} value={author} onChange={(e) => setAuthor(e.target.value)} />}</Field>
        <Button type="submit" size="lg" disabled={!title.trim()}>
          Add book
        </Button>
      </form>
    </Sheet>
  );
}
