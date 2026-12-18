"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { todayIn } from "./dates";

/** Today's remaining AI estimates, known only after the first estimate reply. Display only: the database enforces the limit. */
export function useEstimatesLeft() {
  const qc = useQueryClient();
  const key = ["estimates-left", todayIn()];
  const { data } = useQuery<number | null>({ queryKey: key, queryFn: () => null, enabled: false, initialData: null });
  return [data, (n: number) => qc.setQueryData(key, n)] as const;
}
