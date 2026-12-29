-- Fills in Workout Mode timing on ONE account's four kettlebell routines. Not a migration.
-- Replace __LOGIN_EMAIL__ with the person's login email when running it (don't save it here).
-- Safe to run twice. Matches exercises by name and only adds timing fields; names, targets,
-- weights, order and anything else the person has edited stay as they are.
do $$
declare
  uid uuid;
  n int;
  timing constant jsonb := '{
    "push-day": {
      "*": {"rest_sec": 60},
      "core: dead bug": {"group": "A"},
      "core: front plank": {"group": "A", "timed": true, "hold_min": 30, "hold_max": 45, "per_side": false}
    },
    "pull-day": {
      "*": {"rest_sec": 60},
      "kettlebell swings": {"emom": true},
      "core: suitcase march": {"group": "A", "timed": true, "hold_min": 30, "hold_max": 30, "per_side": true},
      "core: side plank": {"group": "A", "timed": true, "hold_min": 20, "hold_max": 30, "per_side": true}
    },
    "legs-core": {
      "*": {"rest_sec": 60},
      "core: plank pull-through": {"group": "A"},
      "core: reverse crunch": {"group": "A"},
      "core: hollow hold": {"group": "A", "timed": true, "hold_min": 20, "hold_max": 30, "per_side": false}
    },
    "the-circuit": {
      "*": {"rest_sec": 0},
      "front plank": {"timed": true, "hold_min": 30, "hold_max": 45, "per_side": false}
    }
  }';
begin
  select m.user_id into uid from meanjoe.members m join auth.users u on u.id = m.user_id
    where lower(u.email) = lower('__LOGIN_EMAIL__');
  if uid is null then raise exception 'No Mean Joe member with that login email'; end if;

  update meanjoe.routines r set
    exercises = (
      select jsonb_agg(e.value || (t.value -> '*') || coalesce(t.value -> lower(trim(e.value ->> 'name')), '{}'::jsonb) order by e.ordinality)
      from jsonb_array_elements(r.exercises) with ordinality e),
    round_rest_sec = case when t.key = 'the-circuit' then 80 else r.round_rest_sec end
  from jsonb_each(timing) t
  where r.user_id = uid and r.id = md5(uid::text || ':' || t.key)::uuid and jsonb_array_length(r.exercises) > 0;
  get diagnostics n = row_count;
  if n <> 4 then raise exception 'Expected 4 routines, found %', n; end if;
end $$;
