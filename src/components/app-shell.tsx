"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, use, useEffect, type ReactNode } from "react";
import { useActiveChallenge, useAuth, useMember, useOutbox } from "@/lib/data";
import { retryFailed, discardFailed } from "@/lib/outbox";
import type { Challenge } from "@/lib/types";
import { ResumeWorkoutBanner } from "./workout/workout-host";
import { Button, CalendarIcon, CloudOffIcon, cx, ErrorState, GearIcon, GridIcon, HomeIcon, LoadingScreen, Spinner, WeekIcon } from "./ui";

const ChallengeContext = createContext<Challenge | null>(null);
/** The active challenge. Only usable inside screens that require one. */
export function useChallenge(): Challenge {
  const c = use(ChallengeContext);
  if (!c) throw new Error("No active challenge");
  return c;
}

const NO_CHALLENGE_OK = ["/onboarding", "/join", "/settings", "/routines"];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const member = useMember();
  const challenge = useActiveChallenge();

  const needsJoin = !!user && member.data === null;
  const needsOnboarding = !!user && !!member.data && challenge.data === null && !NO_CHALLENGE_OK.includes(path);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(path)}`);
    else if (needsJoin && path !== "/join") router.replace("/join");
    else if (needsOnboarding) router.replace("/onboarding");
  }, [loading, user, needsJoin, needsOnboarding, path, router]);

  if (loading || !user) return <LoadingScreen />;
  if (member.error || challenge.error)
    return (
      <div className="mx-auto max-w-md p-5 pt-20">
        <ErrorState
          message={(member.error ?? challenge.error)?.message}
          onRetry={() => {
            void member.refetch();
            void challenge.refetch();
          }}
        />
      </div>
    );
  if (member.isLoading || challenge.isLoading || (needsJoin && path !== "/join") || needsOnboarding) return <LoadingScreen />;

  const showNav = !!challenge.data && path !== "/onboarding" && path !== "/join";

  return (
    <ChallengeContext value={challenge.data ?? null}>
      <div className="mx-auto min-h-dvh max-w-xl pt-safe">
        <SyncBanner />
        <ResumeWorkoutBanner />
        <main className={cx("px-4", showNav ? "pb-28" : "pb-10")}>{children}</main>
        {showNav && <BottomNav path={path} />}
      </div>
    </ChallengeContext>
  );
}

function BottomNav({ path }: { path: string }) {
  const items = [
    { href: "/", label: "Today", icon: HomeIcon, active: path === "/" || path.startsWith("/day/") },
    { href: "/week", label: "Week", icon: WeekIcon, active: path === "/week" },
    { href: "/month", label: "Month", icon: CalendarIcon, active: path === "/month" },
    { href: "/season", label: "Season", icon: GridIcon, active: path === "/season" || path === "/photos" || path === "/passages" },
    { href: "/settings", label: "Playbook", icon: GearIcon, active: path === "/settings" || path === "/routines" },
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/90 backdrop-blur pb-safe">
      <div className="mx-auto flex max-w-xl">
        {items.map(({ href, label, icon: Icon, active }) => (
          <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cx("flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium", active ? "text-gold-strong" : "text-muted")}>
            <Icon className="size-6" />
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

function SyncBanner() {
  const { pending, failed, online, syncing } = useOutbox();
  if (failed.length)
    return (
      <div className="mx-4 mt-3 rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm">
        <p className="font-semibold text-danger">{failed.length} change{failed.length > 1 ? "s" : ""} couldn&apos;t be saved.</p>
        <p className="text-xs text-muted">{failed[0].lastError}</p>
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => void retryFailed()}>Retry</Button>
          <Button size="sm" variant="danger" onClick={() => void discardFailed()}>Discard</Button>
        </div>
      </div>
    );
  if (!pending.length && online) return null;
  return (
    <div className="sticky top-0 z-20 flex items-center justify-center gap-2 bg-surface-2/95 px-4 py-1.5 text-xs text-muted backdrop-blur">
      {!online ? <CloudOffIcon className="size-4" /> : syncing ? <Spinner className="size-3.5" /> : null}
      {!online
        ? `Offline. ${pending.length ? `${pending.length} change${pending.length > 1 ? "s" : ""} saved on this phone` : "Changes will save on this phone"}`
        : `Syncing ${pending.length} change${pending.length > 1 ? "s" : ""}…`}
    </div>
  );
}
