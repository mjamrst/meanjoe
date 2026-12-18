import { z } from "zod";
import { estimateFood, estimatesConfigured } from "@/lib/estimate-server";
import { DAILY_ESTIMATE_LIMIT, isFoodPhoto } from "@/lib/nutrition";
import { serverSupabase } from "@/lib/supabase/server";

export const maxDuration = 60;

// The browser names an entry, never a photo. The server looks the photo up itself.
const Body = z.object({ table: z.enum(["meals", "snacks"]), id: z.uuid() });

const fail = (status: number, message: string, left?: number) => Response.json({ message, left }, { status });

export async function POST(request: Request) {
  // Requiring JSON means other websites can't submit this with a plain form.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return fail(415, "Bad request.");
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail(400, "Bad request.");
  const { table, id } = body.data;

  const sb = await serverSupabase();
  const { data: auth } = await sb.auth.getClaims();
  const uid = auth?.claims?.sub;
  if (!uid) return fail(401, "Log in again to estimate calories.");

  // Runs as the signed-in user, so row-level security applies on top of this filter.
  const { data: entry, error } = await sb.from(table).select("photo_path, notes").eq("id", id).eq("user_id", uid).maybeSingle();
  if (error) return fail(502, "Couldn't load that entry. Try again, or enter the numbers by hand.");
  if (!entry) return fail(404, "That entry hasn't saved yet. Try again in a moment.");

  const notes = ((entry.notes as string | null) ?? "").trim();
  const path = entry.photo_path as string | null;
  if (!path && !notes) return fail(400, "Add a photo or a note first.");
  if (!estimatesConfigured()) return fail(503, "Estimates aren't set up yet. You can enter the numbers by hand.");

  let photo: { data: string; mediaType: "image/jpeg" } | null = null;
  if (path) {
    if (!isFoodPhoto(path, uid)) return fail(400, "Only meal and snack photos can be estimated.");
    const file = await sb.storage.from("meanjoe-photos").download(path);
    if (file.error) return fail(409, "That photo hasn't finished uploading. Try again in a moment.");
    const bytes = Buffer.from(await file.data.arrayBuffer());
    // Every photo is converted to JPEG in the browser before upload.
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return fail(415, "Couldn't read that photo. Try another, or enter the numbers by hand.");
    photo = { data: bytes.toString("base64"), mediaType: "image/jpeg" };
  }

  const claim = await sb.rpc("claim_estimate");
  if (claim.error || typeof claim.data !== "number") return fail(502, "Couldn't start the estimate. Try again, or enter the numbers by hand.");
  if (claim.data < 0) return fail(429, `That's all ${DAILY_ESTIMATE_LIMIT} estimates for today. Fresh set tomorrow. Favorites and typing numbers in still work.`, 0);
  const left = claim.data;

  const result = await estimateFood({ notes, photo });
  if (!result.ok) {
    return result.reason === "not_food"
      ? fail(422, "That doesn't look like food. Try another photo or a clearer note, or enter the numbers by hand.", left)
      : fail(502, "The estimate didn't work. Try again, or enter the numbers by hand.", left);
  }
  return Response.json({ items: result.items, unsure: result.unsure, basis: { photo_path: path, notes }, left });
}
