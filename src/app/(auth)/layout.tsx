import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-safe">
      <div className="yardlines -mx-5 flex flex-col items-center px-5 pb-8 pt-14 text-center">
        <Link href="/login" className="flex flex-col items-center">
          <span className="font-display text-[88px] font-bold leading-none text-gold">75</span>
          <span className="font-display text-3xl font-bold uppercase tracking-[0.2em]">Mean Joe</span>
        </Link>
        <p className="mt-2 text-sm text-muted">Seventy-five days. No days off.</p>
      </div>
      <div className="flex-1 pb-10">{children}</div>
    </main>
  );
}
