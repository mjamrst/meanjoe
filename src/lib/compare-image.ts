"use client";
/** Draws the before/after picture for "Save image". Runs entirely on the device. */
import { changeLine, type Pair, type Shot } from "./compare";
import { formatLong } from "./dates";
import { formatWeight } from "./stats";

const PANE_W = 798;
const PANE_H = 1064; // 3:4, like the screen
const GAP = 4;
const W = PANE_W * 2 + GAP;
const TOP = 170;
const BOTTOM = 220;
const GOLD = "#ffb81c";

async function loadPhoto(url: string): Promise<HTMLImageElement> {
  // Read the file itself rather than reusing the on-screen <img>: a canvas holding a
  // cross-site <img> can't be exported.
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error("A photo didn't load.");
  const local = URL.createObjectURL(await res.blob());
  setTimeout(() => URL.revokeObjectURL(local), 60_000); // after it's drawn
  const img = new Image();
  img.src = local;
  await img.decode();
  return img;
}

/** Same crop as CSS object-cover. */
function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number) {
  const scale = Math.max(PANE_W / img.naturalWidth, PANE_H / img.naturalHeight);
  const sw = PANE_W / scale;
  const sh = PANE_H / scale;
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, PANE_W, PANE_H);
}

export async function composeComparison(pair: Pair, beforeUrl: string, afterUrl: string): Promise<File> {
  const fonts = getComputedStyle(document.documentElement);
  const display = fonts.getPropertyValue("--font-oswald").trim() || "sans-serif";
  const body = fonts.getPropertyValue("--font-inter").trim() || "sans-serif";
  const [before, after] = await Promise.all([
    loadPhoto(beforeUrl),
    loadPhoto(afterUrl),
    document.fonts.load(`700 84px ${display}`),
    document.fonts.load(`500 34px ${body}`),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = TOP + PANE_H + BOTTOM;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't make the image.");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, canvas.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = GOLD;
  ctx.font = `700 84px ${display}`;
  ctx.fillText(changeLine(pair).toUpperCase(), W / 2, TOP / 2, W - 80);

  drawCover(ctx, before, 0, TOP);
  drawCover(ctx, after, PANE_W + GAP, TOP);
  ctx.fillStyle = GOLD;
  ctx.fillRect(PANE_W, TOP, GAP, PANE_H);

  const label = (s: Shot, title: string, x: number) => {
    const y = TOP + PANE_H;
    ctx.fillStyle = GOLD;
    ctx.font = `600 32px ${display}`;
    ctx.fillText(title.toUpperCase(), x, y + 45);
    ctx.fillStyle = "#fff";
    ctx.font = `600 56px ${display}`;
    ctx.fillText([`Day ${s.dayNumber}`, s.weight != null ? `${formatWeight(s.weight)} lb` : null].filter(Boolean).join(" · ").toUpperCase(), x, y + 105, PANE_W - 40);
    ctx.fillStyle = "rgb(255 255 255 / 0.7)";
    ctx.font = `500 34px ${body}`;
    ctx.fillText(formatLong(s.date), x, y + 165, PANE_W - 40);
  };
  label(pair.before, "Before", PANE_W / 2);
  label(pair.after, "After", PANE_W + GAP + PANE_W / 2);

  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.92));
  if (!blob) throw new Error("This browser can't make the image.");
  return new File([blob], `mean-joe-day-${pair.before.dayNumber}-vs-${pair.after.dayNumber}-${pair.angle}.jpg`, { type: "image/jpeg" });
}

/** Phones get the share sheet (which has "Save Image"); computers get a download. */
export async function saveImage(file: File): Promise<void> {
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if ((e as Error).name !== "AbortError") throw e; // closing the sheet isn't an error
    }
    return;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
