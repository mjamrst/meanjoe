-- Workout Mode timing. Touches only the `meanjoe` schema. Additive: no existing row changes.
-- Per-exercise timing (rest_sec, timed, hold_min, hold_max, per_side, emom, group) lives as
-- optional fields inside routines.exercises, so existing routines are already valid.
-- Same row-level security as before: it's the same table, so the same owner-only rules apply.
alter table meanjoe.routines add column round_rest_sec int
  check (round_rest_sec between 0 and 3600);   -- circuits; null = the app's default (80)
