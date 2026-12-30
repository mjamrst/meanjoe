import type { ReactNode } from "react";
import type { HolidayId } from "@/lib/holidays";
import { cx } from "../ui";

/**
 * Tiny holiday drawings for day tiles. They render at roughly 12–20px, so each is a few bold shapes.
 * Colors are fixed, with a dark outline, so they read on gold, red, light and dark tiles alike.
 */
const INK = "#15140f";

const ART: Record<HolidayId, ReactNode> = {
  // Santa hat
  "christmas-eve": (
    <>
      <path d="M4 17C5 8 10 3 16 4c3 .5 4.5 3 4.5 7l-3-1.5L19 17Z" fill="#d42a2a" />
      <rect x="2" y="16" width="19" height="5.5" rx="2.75" fill="#fff" />
      <circle cx="20.5" cy="12" r="2.7" fill="#fff" />
    </>
  ),
  // Tree with a star
  christmas: (
    <>
      <path d="M10 19h4v3.5h-4Z" fill="#8a4b20" />
      <path d="M12 4 18 11.5h-2.5L21 19H3l5.5-7.5H6Z" fill="#1c8a45" />
      <path d="m12 .8 1.2 2.5 2.8.4-2 1.9.5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-1.9 2.8-.4Z" fill="#fff" strokeWidth="1" />
      <g stroke="none">
        <circle cx="10" cy="12.5" r="1.5" fill="#ff5a4d" />
        <circle cx="14.5" cy="16" r="1.5" fill="#fff" />
        <circle cx="8" cy="16.8" r="1.5" fill="#ffd34d" />
      </g>
    </>
  ),
  // Clock striking midnight
  "new-years-eve": (
    <>
      <circle cx="12" cy="12" r="10.3" fill="#7b4fd6" />
      <circle cx="12" cy="12" r="7.2" fill="#fff" strokeWidth="1" />
      <path d="M12 12.5V6.8M12 12.5 10.2 8.6" fill="none" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  // Firework: colored rays over dark ones, so the outline follows each ray
  "new-years-day": (
    <g fill="none" strokeLinecap="round">
      <path d="M12 8V2.5M12 16v5.5M8 12H2.5M16 12h5.5M9.2 9.2 5.3 5.3M14.8 14.8l3.9 3.9M14.8 9.2l3.9-3.9M9.2 14.8l-3.9 3.9" stroke={INK} strokeWidth="4.6" />
      <path d="M12 8V2.5M12 16v5.5M8 12H2.5M16 12h5.5" stroke="#ff4f5e" strokeWidth="2.6" />
      <path d="M9.2 9.2 5.3 5.3M14.8 14.8l3.9 3.9M14.8 9.2l3.9-3.9M9.2 14.8l-3.9 3.9" stroke="#4fb4ff" strokeWidth="2.6" />
      <circle cx="12" cy="12" r="2" fill="#fff" stroke="none" />
    </g>
  ),
  // Heart
  "valentines-day": (
    <>
      <path d="M12 21.500C5 16.5 2 12.5 2 8.3 2 5 4.5 2.8 7.3 2.800c2 0 3.7 1 4.7 2.9 1-1.9 2.7-2.9 4.7-2.900C19.5 2.8 22 5 22 8.300c0 4.2-3 8.2-10 13.200Z" fill="#f0335a" />
      <path d="M5.5 8.500c0-1.3.7-2.2 1.9-2.3" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  // Lincoln's hat
  "presidents-day": (
    <>
      <path d="M5.5 3h13l-1 15h-11Z" fill="#3f5fae" />
      <path d="M6.2 12.500h11.600l-.4 5H6.600Z" fill="#e23b3b" />
      <rect x="1.5" y="17" width="21" height="4.5" rx="2.25" fill="#3f5fae" />
    </>
  ),
  // Shamrock
  "st-patricks-day": (
    <>
      <path d="M12 13c.2 4 1.2 6.5 3.5 9" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      <path d="M12 13c.2 4 1.2 6.5 3.5 9" fill="none" stroke="#1c8a45" strokeWidth="2" strokeLinecap="round" />
      <g fill="#27a653">
        <path d="M12 12C8 9.5 6.5 7 7.2 4.5 8 2 11 1.7 12 4c1-2.3 4-2 4.8.5C17.5 7 16 9.5 12 12Z" />
        <path d="M12 12c-2 4-4.5 5.6-7 5-2.6-.7-3-3.6-.8-4.700C2 11 2.4 8.2 5 7.600c2.6-.6 5 1 7 4.400Z" />
        <path d="M12 12c2 4 4.5 5.6 7 5 2.6-.7 3-3.6.8-4.700C22 11 21.6 8.2 19 7.600c-2.6-.6-5 1-7 4.400Z" />
      </g>
    </>
  ),
  // Painted egg
  easter: (
    <>
      <path d="M12 1.500c4.5 0 8 7 8 12.5 0 5-3.5 8.5-8 8.500S4 19 4 14C4 8.5 7.5 1.5 12 1.500Z" fill="#b48cff" />
      <path d="M4.3 11.5 8 8.500l4 3 4-3 3.7 3c.3 1.7.4 3.3.2 4.500H4.100c-.2-1.2-.1-2.8.2-4.500Z" fill="#fff" strokeWidth=".8" />
      <path d="M4.1 16h15.800c-.3 1.2-.8 2.2-1.4 3h-13c-.6-.8-1.1-1.8-1.4-3Z" fill="#ff7fb2" strokeWidth=".8" />
    </>
  ),
  // Tulip
  "mothers-day": (
    <>
      <path d="M12 12v10.5" fill="none" stroke={INK} strokeWidth="4" />
      <path d="M12 12v10.5" fill="none" stroke="#1c8a45" strokeWidth="2" />
      <path d="M12 21.500c-4.5 0-6.5-2.5-7-6.5 4 .3 6.5 2.5 7 6.500ZM12 21.500c4.5 0 6.5-2.5 7-6.5-4 .3-6.5 2.5-7 6.500Z" fill="#27a653" />
      <path d="M5.5 2.5 9 5.500l3-4 3 4 3.5-3C19.5 9 17 13.5 12 13.500S4.5 9 5.5 2.500Z" fill="#ff6fa8" />
    </>
  ),
  // Remembrance poppy
  "memorial-day": (
    <>
      <g fill="#e0302b">
        <circle cx="12" cy="6.8" r="5.3" />
        <circle cx="12" cy="17.2" r="5.3" />
        <circle cx="6.8" cy="12" r="5.3" />
        <circle cx="17.2" cy="12" r="5.3" />
      </g>
      <circle cx="12" cy="12" r="3.6" fill={INK} />
      <circle cx="12" cy="12" r="1.3" fill="#ffd34d" stroke="none" />
    </>
  ),
  // The star and horizon of the Juneteenth flag
  juneteenth: (
    <>
      <circle cx="12" cy="12" r="10.3" fill="#2f63c9" />
      <path d="M1.9 14C7 10.5 17 10.5 22.1 14a10.3 10.3 0 0 1-20.2 0Z" fill="#e0302b" />
      <path d="m12 4.5 2.1 4.9 5.3.5-4 3.5 1.2 5.2-4.6-2.8-4.6 2.8 1.2-5.2-4-3.5 5.3-.5Z" fill="#fff" strokeWidth=".9" />
    </>
  ),
  // Necktie
  "fathers-day": (
    <>
      <path d="M9.5 6.500h5L17.5 18 12 23 6.5 18Z" fill="#2f7fe0" />
      <path d="M8 1.500h8l-1.5 5h-5Z" fill="#2f7fe0" />
      <path d="m8.2 13.5 6.8-4M7.5 18l9-5.2" fill="none" stroke="#fff" strokeWidth="1.8" />
    </>
  ),
  // Stars and stripes
  "independence-day": (
    <>
      <path d="M3 2v20.5" fill="none" strokeWidth="3" strokeLinecap="round" />
      <path d="M4 3h18.500v13H4Z" fill="#fff" />
      <path d="M4 5.200h18.500M4 9.500h18.500M4 13.800h18.5" fill="none" stroke="#e0302b" strokeWidth="2.2" />
      <path d="M4 3h9v7.500H4Z" fill="#2f55b5" strokeWidth=".6" />
      <g fill="#fff" stroke="none">
        <circle cx="6.5" cy="5.2" r="1" />
        <circle cx="10.5" cy="5.2" r="1" />
        <circle cx="8.5" cy="8.2" r="1" />
      </g>
      <path d="M4 3h18.500v13H4Z" fill="none" />
    </>
  ),
  // Hard hat
  "labor-day": (
    <>
      <path d="M3.5 16.500C3.5 9.5 7 5.5 12 5.500s8.5 4 8.5 11Z" fill="#ff7a1a" />
      <path d="M9.5 4h5v9h-5Z" fill="#ffa25c" />
      <rect x="1.5" y="15.5" width="21" height="4.5" rx="2.25" fill="#ff7a1a" />
    </>
  ),
  // Fall leaf
  "october-holiday": (
    <>
      <path d="M12 15v7.5" fill="none" strokeWidth="2.6" strokeLinecap="round" />
      <path d="m12 1.5 2.5 4.5 3-1.5-.7 5 5.2-1.5-1.5 4 2 1.5-5.5 4 .5 2L12 18l-5.5 1.5.5-2-5.5-4 2-1.500L2 8l5.2 1.5-.7-5 3 1.500Z" fill="#e2552b" />
      <path d="M12 7.500V17M12 14.500l-4-3M12 14.500l4-3" fill="none" stroke="#ffc26b" strokeWidth="1.2" strokeLinecap="round" />
    </>
  ),
  // Jack-o'-lantern
  halloween: (
    <>
      <path d="M11 6c0-2 .8-3.5 2.8-4.500l1.5 2C14 4.2 13.7 5 13.7 6.500Z" fill="#1c8a45" />
      <path d="M12 6.500c1.5-1.2 4-1.2 6 0 2.7 1.5 4.2 4.2 4.2 7.7 0 4.8-3 8.3-6.7 8.3-1.3 0-2.5-.4-3.5-1-1 .6-2.2 1-3.5 1-3.7 0-6.7-3.5-6.7-8.300C1.8 10.7 3.3 8 6 6.500c2-1.2 4.5-1.2 6 0Z" fill="#ff7a1a" />
      <path d="m8 9.5 2.5 4h-5ZM16 9.500l2.5 4h-5ZM5.5 16h13c-1 3-3.5 4.2-6.5 4.200S6.5 19 5.5 16Z" fill={INK} stroke="none" />
    </>
  ),
  // Service medal
  "veterans-day": (
    <>
      <path d="M6 1.500h12V9l-6 4-6-4Z" fill="#fff" />
      <path d="M6 1.500h4v10.200L6 9Z" fill="#e0302b" strokeWidth=".8" />
      <path d="M14 1.500h4V9l-4 2.700Z" fill="#2f63c9" strokeWidth=".8" />
      <path d="m12 9.5 2 4.3 4.7.5-3.5 3.2 1 4.7-4.2-2.4-4.2 2.4 1-4.7-3.5-3.2 4.7-.5Z" fill="#ffe08a" />
    </>
  ),
  // Turkey
  thanksgiving: (
    <>
      <g strokeWidth="1">
        <ellipse cx="4.8" cy="12" rx="3.8" ry="2.9" transform="rotate(10 4.8 12)" fill="#e0302b" />
        <ellipse cx="19.2" cy="12" rx="3.8" ry="2.9" transform="rotate(-10 19.2 12)" fill="#e0302b" />
        <ellipse cx="7" cy="6.5" rx="4.2" ry="2.9" transform="rotate(50 7 6.5)" fill="#ff8a2b" />
        <ellipse cx="17" cy="6.5" rx="4.2" ry="2.9" transform="rotate(-50 17 6.5)" fill="#ff8a2b" />
        <ellipse cx="12" cy="5" rx="2.9" ry="4.2" fill="#e0302b" />
      </g>
      <path d="M12 7.500c2 0 3.2 1.4 3.2 3.2 0 1 .3 1.5 1.3 2.5 3.2 3.3 1.5 9.3-4.5 9.300s-7.7-6-4.5-9.300c1-1 1.3-1.5 1.3-2.5 0-1.8 1.2-3.2 3.2-3.200Z" fill="#8a4b20" />
      <path d="m10.3 12.500h3.400L12 15.500Z" fill="#ffd34d" strokeWidth=".8" />
      <g fill="#fff" stroke="none">
        <circle cx="10.7" cy="10.5" r=".9" />
        <circle cx="13.3" cy="10.5" r=".9" />
      </g>
    </>
  ),
  // Dove of peace with an olive branch
  "mlk-day": (
    <>
      <path d="M2 11.5 5 9c1.3-1.5 3.7-1.4 5 .3L12 11C11.5 7 13.5 3 18.5 1.5c.5 3 .2 5.5-1 7.5l5-.5c-1 5-4.5 9.5-10 9.5C8 18 5.5 15.5 5 12Z" fill="#fff" />
      <path d="M3 12.5c-.8 2.5-.6 5 .6 7.5" fill="none" stroke="#1c8a45" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M3.2 16.5c2-.6 3.3 0 4 1.5-1.7.8-3.2.3-4-1.5Z" fill="#2fae5c" strokeWidth=".8" />
    </>
  ),
};

export function HolidayMark({ id, className }: { id: HolidayId; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cx("pointer-events-none", className)} stroke={INK} strokeWidth="1.3" strokeLinejoin="round">
      {ART[id]}
    </svg>
  );
}
