/**
 * RLS + storage isolation test against the real Supabase project.
 *
 *   RLS_INVITE_CODE=... npm run rls-test
 *
 * Signs up three throwaway users (A: member, B: member, C: non-member) using only the
 * publishable key, then proves B and C can't read or write A's rows or photos and
 * anonymous visitors can't see anything. Prints the created user ids so they can be
 * deleted afterwards (requires email confirmation to be off for the project).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local" });
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const CODE = process.env.RLS_INVITE_CODE;
if (!URL || !KEY || !CODE) {
  console.error("Need NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and RLS_INVITE_CODE");
  process.exit(2);
}
const BUCKET = "meanjoe-photos";
const tag = Math.random().toString(36).slice(2, 8);

type C = SupabaseClient<any, "meanjoe">; // eslint-disable-line @typescript-eslint/no-explicit-any
const mk = (): C => createClient(URL, KEY, { db: { schema: "meanjoe" }, auth: { persistSession: false, autoRefreshToken: false } }) as unknown as C;

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail !== undefined ? `  -> ${JSON.stringify(detail)}` : ""}`);
}

async function signUp(label: string): Promise<{ c: C; id: string }> {
  const c = mk();
  const email = `mj-rls-${label}-${tag}@example.com`;
  const { data, error } = await c.auth.signUp({ email, password: `Rls-${tag}-${crypto.randomUUID()}` });
  if (error || !data.session || !data.user) throw new Error(`signup ${label}: ${error?.message ?? "no session (is email confirmation on?)"}`);
  return { c, id: data.user.id };
}

const created: string[] = [];
try {
  const A = await signUp("a");
  const B = await signUp("b");
  const Cx = await signUp("c");
  created.push(A.id, B.id, Cx.id);
  const anon = mk();

  // --- membership -----------------------------------------------------------
  check("A redeems invite", (await A.c.rpc("redeem_invite", { code: CODE, name: "A" })).data === true);
  check("B redeems invite", (await B.c.rpc("redeem_invite", { code: CODE, name: "B" })).data === true);
  check("C with a bad code is rejected", (await Cx.c.rpc("redeem_invite", { code: "NOPE-000000" })).data === false);
  const anonRpc = await anon.rpc("redeem_invite", { code: CODE });
  check("anon cannot call redeem_invite", !!anonRpc.error, anonRpc.data);
  const seeded = await A.c.from("water_containers").select("name");
  check("member defaults seeded (2 containers)", seeded.data?.length === 2, seeded);

  // --- A creates data (positive control) -------------------------------------
  const ch = await A.c.from("challenges").insert({ name: "RLS test", start_date: "2026-11-30", length_days: 75, timezone: "America/New_York" }).select().single();
  check("A creates challenge", !ch.error, ch.error);
  const dayId = crypto.randomUUID();
  const day = await A.c.from("days").insert({ id: dayId, challenge_id: ch.data.id, date: "2026-11-30", day_number: 1, mood: "secret" });
  check("A creates day", !day.error, day.error);
  const waterId = crypto.randomUUID();
  const water = await A.c.from("water_entries").insert({ id: waterId, day_id: dayId, ounces: 16 });
  check("A logs water", !water.error, water.error);
  const path = `${A.id}/${ch.data.id}/2026-11-30/front-${tag}.jpg`;
  const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: "image/jpeg" });
  const up = await A.c.storage.from(BUCKET).upload(path, jpeg, { contentType: "image/jpeg" });
  check("A uploads photo to own folder", !up.error, up.error);
  const photo = await A.c.from("progress_photos").insert({ day_id: dayId, angle: "front", path });
  check("A records progress photo", !photo.error, photo.error);
  const aSigned = await A.c.storage.from(BUCKET).createSignedUrl(path, 60);
  check("A can sign own photo URL", !!aSigned.data?.signedUrl, aSigned.error);

  // --- calorie tracking (positive controls) -----------------------------------
  const nutrition = { items: [{ name: "x", calories: 1, protein_g: 0, carbs_g: 0, fat_g: 0 }] };
  for (const [t, row] of [
    ["snacks", { day_id: dayId, nutrition }],
    ["food_favorites", { name: "x", nutrition }],
    ["nutrition_settings", { calorie_target: 2000 }],
    ["routines", { name: "secret routine" }],
  ] as const) {
    const r = await A.c.from(t).insert(row);
    check(`A writes own ${t}`, !r.error, r.error);
  }
  check("A claims an estimate", (await A.c.rpc("claim_estimate")).data === 14);
  check("A cannot reset the estimate count", !!(await A.c.from("estimate_usage").update({ used: 0 }).eq("user_id", A.id)).error);
  check("A cannot attach a progress photo to a snack", !!(await A.c.from("snacks").insert({ day_id: dayId, photo_path: path })).error);
  check("non-member cannot claim an estimate", !!(await Cx.c.rpc("claim_estimate")).error);

  // --- B tries to read A ------------------------------------------------------
  for (const t of ["challenges", "days", "water_entries", "progress_photos", "water_containers", "kb_routines", "routines", "members", "snacks", "food_favorites", "nutrition_settings", "estimate_usage"]) {
    const r = await B.c.from(t).select("*").eq("user_id", A.id);
    check(`B cannot read A's ${t}`, !r.error && r.data?.length === 0, r.data ?? r.error);
  }
  const bAll = await B.c.from("days").select("id");
  check("B's unfiltered days query returns none of A's rows", !bAll.data?.some((d) => d.id === dayId), bAll.data);

  // --- B tries to write A -----------------------------------------------------
  const upd = await B.c.from("days").update({ mood: "hacked" }).eq("id", dayId).select();
  check("B cannot update A's day", !upd.error && upd.data?.length === 0, upd);
  const del = await B.c.from("water_entries").delete().eq("id", waterId).select();
  check("B cannot delete A's water entry", !del.error && del.data?.length === 0, del);
  const stillThere = await A.c.from("water_entries").select("id").eq("id", waterId);
  check("A's water entry survives", stillThere.data?.length === 1);
  const moodOk = await A.c.from("days").select("mood").eq("id", dayId).single();
  check("A's day unchanged", moodOk.data?.mood === "secret", moodOk.data);

  const spoof = await B.c.from("water_entries").insert({ user_id: A.id, day_id: dayId, ounces: 10 });
  check("B cannot insert a row owned by A", !!spoof.error, spoof);
  const attach = await B.c.from("water_entries").insert({ day_id: dayId, ounces: 10 });
  check("B cannot attach a row to A's day", !!attach.error, attach);
  const hijack = await B.c.from("days").insert({ challenge_id: ch.data.id, date: "2026-12-01", day_number: 2 });
  check("B cannot add a day to A's challenge", !!hijack.error, hijack);
  const upsertSteal = await B.c.from("days").upsert({ id: dayId, challenge_id: ch.data.id, date: "2026-11-30", day_number: 1, mood: "x" });
  check("B cannot overwrite A's day via upsert", !!upsertSteal.error, upsertSteal);
  const rUpd = await B.c.from("routines").update({ name: "hacked" }).eq("user_id", A.id).select();
  check("B cannot update A's routines", !rUpd.error && rUpd.data?.length === 0, rUpd);
  const rDel = await B.c.from("routines").delete().eq("user_id", A.id).select();
  check("B cannot delete A's routines", !rDel.error && rDel.data?.length === 0, rDel);
  check("B cannot plant a routine in A's account", !!(await B.c.from("routines").insert({ user_id: A.id, name: "x" })).error);
  const codes = await B.c.from("invite_codes").select("*");
  check("B cannot read invite codes", !!codes.error || codes.data?.length === 0, codes);

  // --- B vs A's photos --------------------------------------------------------
  const dl = await B.c.storage.from(BUCKET).download(path);
  check("B cannot download A's photo", !!dl.error);
  const sign = await B.c.storage.from(BUCKET).createSignedUrl(path, 60);
  check("B cannot sign A's photo URL", !!sign.error, sign.data);
  const ls = await B.c.storage.from(BUCKET).list(`${A.id}/${ch.data.id}/2026-11-30`);
  check("B cannot list A's folder", (ls.data?.length ?? 0) === 0, ls.data);
  const over = await B.c.storage.from(BUCKET).upload(path, jpeg, { contentType: "image/jpeg", upsert: true });
  check("B cannot overwrite A's photo", !!over.error);
  const intoA = await B.c.storage.from(BUCKET).upload(`${A.id}/planted-${tag}.jpg`, jpeg, { contentType: "image/jpeg" });
  check("B cannot upload into A's folder", !!intoA.error);
  const rm = await B.c.storage.from(BUCKET).remove([path]);
  const aStill = await A.c.storage.from(BUCKET).download(path);
  check("B cannot delete A's photo", (rm.data?.length ?? 0) === 0 && !aStill.error, rm.data);

  // --- public / anonymous -----------------------------------------------------
  const pub = anon.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  const pubRes = await fetch(pub);
  check("photo has no public URL", pubRes.status >= 400, pubRes.status);
  const anonRead = await anon.from("days").select("*");
  check("anon cannot read days", !!anonRead.error || anonRead.data?.length === 0, anonRead.data);
  const anonDl = await anon.storage.from(BUCKET).download(path);
  check("anon cannot download photo", !!anonDl.error);

  // --- non-member C ----------------------------------------------------------
  const cCh = await Cx.c.from("challenges").insert({ name: "nope", start_date: "2026-11-30", timezone: "UTC" });
  check("non-member cannot create a challenge", !!cCh.error, cCh);
  const cUp = await Cx.c.storage.from(BUCKET).upload(`${Cx.id}/x-${tag}.jpg`, jpeg, { contentType: "image/jpeg" });
  check("non-member cannot upload photos", !!cUp.error);

  // cleanup A's storage object (rows cascade when users are deleted)
  await A.c.storage.from(BUCKET).remove([path]);
} catch (e) {
  fail++;
  console.error("ERROR", e);
}

console.log(`\n${pass} passed, ${fail} failed`);
console.log(`CREATED_USER_IDS=${created.join(",")}`);
process.exit(fail ? 1 : 0);
