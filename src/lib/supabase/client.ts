"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

// No generated types for the custom `meanjoe` schema; rows are typed in lib/types.ts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any, "meanjoe">;

let client: Client | null = null;

/** Browser Supabase client, scoped to the `meanjoe` schema. Uses the publishable key only. */
export function supabase(): Client {
  if (!client) {
    client = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { db: { schema: "meanjoe" } },
    ) as unknown as Client;
  }
  return client;
}

export const PHOTO_BUCKET = "meanjoe-photos";
