"use client";
import { useQuery } from "@tanstack/react-query";
import { supabase, PHOTO_BUCKET } from "./supabase/client";
import { pendingBlobUrl } from "./outbox";

const MAX_EDGE = 1600;

function isHeic(file: File) {
  return /image\/hei(c|f)/i.test(file.type) || /\.hei(c|f)$/i.test(file.name);
}

/**
 * Normalize any picked image to a resized JPEG. iOS Safari usually hands us a JPEG
 * already; if we do get HEIC and the browser can't decode it, convert with heic2any
 * (loaded only when needed). Compression runs on the main thread so no worker script
 * is fetched from a CDN.
 */
export async function prepareImage(file: File): Promise<Blob> {
  const { default: imageCompression } = await import("browser-image-compression");
  const compress = (f: File) =>
    imageCompression(f, {
      maxWidthOrHeight: MAX_EDGE,
      maxSizeMB: 0.9,
      initialQuality: 0.82,
      fileType: "image/jpeg",
      useWebWorker: false,
    });
  try {
    return await compress(file);
  } catch (err) {
    if (!isHeic(file)) throw err;
    const { default: heic2any } = await import("heic2any");
    const converted = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.85 });
    const blob = Array.isArray(converted) ? converted[0] : converted;
    return compress(new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" }));
  }
}

export function photoPath(userId: string, challengeId: string, date: string, kind: string) {
  return `${userId}/${challengeId}/${date}/${kind}-${crypto.randomUUID()}.jpg`;
}

/** Signed URL for a private photo; uses the local blob while an upload is still queued. */
export function usePhotoUrl(path: string | null | undefined) {
  const local = pendingBlobUrl(path);
  const q = useQuery({
    queryKey: ["signed", path],
    enabled: !!path && !local,
    staleTime: 50 * 60_000,
    gcTime: 55 * 60_000,
    retry: 4,
    queryFn: async () => {
      const { data, error } = await supabase().storage.from(PHOTO_BUCKET).createSignedUrl(path!, 3600);
      if (error) throw new Error(error.message);
      return data.signedUrl;
    },
  });
  return { url: local ?? q.data, loading: !!path && !local && q.isLoading, error: q.error };
}

/**
 * Signed URLs for many private photos in one request (timeline / compare).
 * Pending uploads resolve to their local blob instead.
 */
export function usePhotoUrls(paths: string[]) {
  const remote = [...new Set(paths.filter((p) => !pendingBlobUrl(p)))].sort();
  const q = useQuery({
    queryKey: ["signed-batch", remote],
    enabled: remote.length > 0,
    staleTime: 50 * 60_000,
    gcTime: 55 * 60_000,
    retry: 3,
    queryFn: async () => {
      const { data, error } = await supabase().storage.from(PHOTO_BUCKET).createSignedUrls(remote, 3600);
      if (error) throw new Error(error.message);
      const out: Record<string, string> = {};
      for (const d of data) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
      return out;
    },
  });
  return {
    url: (path: string | null | undefined) => (path ? (pendingBlobUrl(path) ?? q.data?.[path]) : undefined),
    loading: q.isLoading && remote.length > 0,
    error: q.error,
    refetch: q.refetch,
  };
}
