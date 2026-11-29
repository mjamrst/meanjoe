/**
 * Deterministic UUIDs (v5-style, SHA-1) for rows that are unique by natural key
 * (a challenge's day, a day's meal, a day's photo angle). Two devices creating the
 * same row offline produce the same id, so their upserts merge instead of conflicting.
 */
const NAMESPACE = "meanjoe:75";

export async function stableId(...parts: string[]): Promise<string> {
  const bytes = new TextEncoder().encode([NAMESPACE, ...parts].join("|"));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-1", bytes)).slice(0, 16);
  hash[6] = (hash[6] & 0x0f) | 0x50; // version 5
  hash[8] = (hash[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const newId = () => crypto.randomUUID();
