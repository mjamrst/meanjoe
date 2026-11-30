# Mean Joe

A 75 Hard tracker with a mean streak. Next.js (App Router) + Supabase + Tailwind, deployed on Vercel.

## Local setup

```bash
cp .env.example .env.local   # fill in the two NEXT_PUBLIC_ values
npm install
npm run dev
```

| Script | What it does |
| --- | --- |
| `npm test` | Unit tests for completion rules, streaks, stats, badges, dates and the offline overlay |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `RLS_INVITE_CODE=… npm run rls-test` | Signs up throwaway users and proves cross-user isolation for rows and photos |
| `node scripts/make-icons.mjs` | Regenerates the app icons (PWA, Apple touch, favicon) |

## Screens

| Route | What |
| --- | --- |
| `/`, `/day/[date]` | Today / any past day: the five categories, badges, celebrations |
| `/week`, `/month`, `/season` | Challenge week grid, calendar, full-challenge grid with stats and trophy case |
| `/photos` | Film room: progress photo timeline and before/after compare |
| `/passages` | Reading takeaways grouped by book, searchable |
| `/settings` | Playbook: challenge, water containers, kettlebell routine, books, theme, install help |

## Architecture notes

- **Data** lives in the `meanjoe` Postgres schema and the private `meanjoe-photos` bucket. Migrations are in `supabase/migrations/`.
- **Security**: every table has owner-only RLS; writes also require membership (`meanjoe.is_member()`), granted by redeeming an invite code. Child rows use composite FKs `(day_id, user_id)` so nobody can attach rows to someone else's day. Photos live under `{user_id}/…` with matching storage policies and are only shown through short-lived signed URLs.
- **Offline-safe writes**: every change is persisted to IndexedDB (`src/lib/outbox.ts`) before it's sent and replayed in order until the server confirms it. Ids are generated on the client (deterministic for day/meal/photo rows) and every write is an idempotent upsert, so retries are always safe. The UI renders server data with pending writes overlaid (`src/lib/overlay.ts`).
- **Dates**: a challenge day is a calendar date (`YYYY-MM-DD`), not a timestamp. "Today" follows the phone's current timezone.
- **Rules** are pure, unit-tested functions: day completion in `src/lib/rules.ts`, challenge stats in `src/lib/stats.ts`, badges/milestones in `src/lib/badges.ts`.
- **Celebrations** show once per won day across devices (`celebrations_seen` rows). They're skippable and confetti is hidden under `prefers-reduced-motion`.
- **PWA**: `src/app/manifest.ts` + `public/sw.js`. The service worker caches only same-origin page shells and hashed build assets. It never touches Supabase requests, so no data or photos are stored by it; unvisited pages show an offline page rather than a wrong one. Bump `VERSION` in `sw.js` to force a cache reset.
