"use client";
/**
 * Keeps the screen on during a workout. Uses the browser's wake lock, which works in Home Screen
 * apps from iOS 18.4. Where it's missing or refused, plays a blank looping video instead (the
 * NoSleep.js method), and the screen tells the person in case that isn't enough.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type AwakeState = "pending" | "locked" | "fallback" | "failed";

/** Before 18.4 a Home Screen app's wake lock didn't actually hold. */
function wakeLockBroken() {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const m = /(?:iPhone|iPad|iPod).*? OS (\d+)_(\d+)/.exec(navigator.userAgent);
  return standalone && !!m && Number(m[1]) + Number(m[2]) / 100 < 18.04;
}

export function useKeepAwake(): { state: AwakeState; nudge: () => void } {
  const [state, setState] = useState<AwakeState>("pending");
  const lock = useRef<WakeLockSentinel | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const asking = useRef(false);
  const alive = useRef(false);

  // Safe to call often: the system drops the lock whenever the app is hidden.
  const nudge = useCallback(async () => {
    if (!alive.current || asking.current || document.visibilityState !== "visible" || (lock.current && !lock.current.released)) return;
    asking.current = true;
    try {
      if (!("wakeLock" in navigator) || wakeLockBroken()) throw new Error("no wake lock");
      const l = await navigator.wakeLock.request("screen");
      if (!alive.current) return void l.release();
      lock.current = l;
      video.current?.pause();
      setState("locked");
    } catch {
      try {
        if (!video.current) {
          const v = document.createElement("video");
          v.src = "/awake.mp4";
          v.loop = true;
          v.setAttribute("playsinline", "");
          v.setAttribute("title", "Keeping the screen on");
          v.addEventListener("timeupdate", () => {
            if (v.currentTime > 0.5) v.currentTime = Math.random() * 0.4;
          });
          video.current = v;
        }
        if (video.current.paused) await video.current.play();
        if (alive.current) setState("fallback");
        else video.current.pause();
      } catch {
        if (alive.current) setState("failed");
      }
    } finally {
      asking.current = false;
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    const t = setTimeout(() => void nudge(), 0);
    const onShow = () => void nudge();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      alive.current = false;
      clearTimeout(t);
      document.removeEventListener("visibilitychange", onShow);
      void lock.current?.release().catch(() => {});
      lock.current = null;
      video.current?.pause();
      video.current = null;
    };
  }, [nudge]);

  return { state, nudge };
}
