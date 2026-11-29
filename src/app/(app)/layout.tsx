import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { LoadingScreen } from "@/components/ui";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
