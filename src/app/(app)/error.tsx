"use client"; // Error boundaries must be Client Components
import { useEffect } from "react";
import { ErrorState } from "@/components/ui";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="pt-16">
      <ErrorState
        message={`${error instanceof Error ? error.message : "Something broke on that play."} Anything you logged is still saved on this phone.`}
        onRetry={retry}
      />
    </div>
  );
}
