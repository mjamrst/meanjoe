import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { LoadingScreen } from "@/components/ui";
import { WorkoutHostProvider } from "@/components/workout/workout-host";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <WorkoutHostProvider>
        <AppShell>{children}</AppShell>
      </WorkoutHostProvider>
    </Suspense>
  );
}
