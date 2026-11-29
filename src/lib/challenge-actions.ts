"use client";
import { supabase } from "./supabase/client";
import type { Challenge } from "./types";

export interface NewChallenge {
  name: string;
  start_date: string;
  length_days: number;
  timezone: string;
  diet_plan: string;
}

/** Ends the current active challenge (if any) and starts a new one. Requires a connection. */
export async function startChallenge(input: NewChallenge, endCurrentAs: "abandoned" | "completed" = "abandoned"): Promise<Challenge> {
  const sb = supabase();
  const { error: endErr } = await sb
    .from("challenges")
    .update({ status: endCurrentAs, ended_at: new Date().toISOString() })
    .eq("status", "active");
  if (endErr) throw new Error(endErr.message);
  const { data, error } = await sb.from("challenges").insert(input).select("*").single();
  if (error) throw new Error(error.message);
  return data as Challenge;
}

export async function updateChallenge(id: string, patch: Partial<Pick<Challenge, "name" | "diet_plan" | "length_days" | "start_date">>) {
  const { error } = await supabase().from("challenges").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
}
