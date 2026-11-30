import Link from "next/link";

export default function NotFound() {
  return (
    <main className="yardlines grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <p className="font-display text-7xl font-bold text-gold-strong">404</p>
        <h1 className="font-display mt-2 text-2xl uppercase">Out of bounds</h1>
        <p className="mt-1 text-muted">That page isn&apos;t on the field.</p>
        <Link href="/" className="mt-6 inline-flex min-h-12 items-center rounded-2xl bg-gold px-6 font-semibold text-on-gold">
          Back to today
        </Link>
      </div>
    </main>
  );
}
