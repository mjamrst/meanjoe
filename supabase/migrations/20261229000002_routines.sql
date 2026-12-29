-- Personal workout routines. Touches only the `meanjoe` schema. Additive: no existing
-- row is changed or removed. meanjoe.kb_routines is left in place, unused, as a backup.

create table meanjoe.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  note text not null default '' check (char_length(note) <= 1000),
  kind text not null default 'straight' check (kind in ('straight','circuit')),
  rounds int not null default 3 check (rounds between 1 and 20),       -- circuits only
  rest text not null default '' check (char_length(rest) <= 120),
  weekday int check (weekday between 0 and 6),                          -- 0 = Sunday
  position int not null default 0,
  -- ordered [{ id, name, sets, count_as, target, weight, cue }]
  exercises jsonb not null default '[]' check (
    jsonb_typeof(exercises) = 'array' and octet_length(exercises::text) <= 60000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index routines_user_idx on meanjoe.routines(user_id);

-- Same owner-only rules as every other table; writes also require membership.
alter table meanjoe.routines enable row level security;
grant select, insert, update, delete on meanjoe.routines to authenticated;
create policy routines_select on meanjoe.routines for select to authenticated
  using (user_id = (select auth.uid()));
create policy routines_insert on meanjoe.routines for insert to authenticated
  with check (user_id = (select auth.uid()) and (select meanjoe.is_member()));
create policy routines_update on meanjoe.routines for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select meanjoe.is_member()));
create policy routines_delete on meanjoe.routines for delete to authenticated
  using (user_id = (select auth.uid()));
create trigger routines_touch before update on meanjoe.routines
  for each row execute function meanjoe.touch_updated_at();

-- What was done in one workout, frozen at log time. Deliberately not linked to
-- meanjoe.routines, so editing or deleting a routine can't reach past logs.
-- Older workouts keep using kb_snapshot, untouched.
alter table meanjoe.workouts add column routine_log jsonb check (
  routine_log is null or (
    coalesce(jsonb_typeof(routine_log -> 'exercises') = 'array', false)
    and octet_length(routine_log::text) <= 100000));

-- Everyone's current routine becomes their first personal routine. The id is derived
-- from the user, so running this again can't create a second copy.
insert into meanjoe.routines (id, user_id, name, kind, rounds, position, exercises)
select md5(r.user_id::text || ':original-circuit')::uuid, r.user_id, 'Original circuit', 'circuit', r.sets, 0,
  coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', coalesce(e.value ->> 'id', e.ordinality::text),
      'name', e.value ->> 'name',
      'sets', r.sets,
      'count_as', 'rounds',
      'target', (e.value ->> 'reps') || case when (e.value ->> 'per_side')::boolean then ' per arm' else ' reps' end,
      'weight', '',
      'cue', '') order by e.ordinality)
    from jsonb_array_elements(r.exercises) with ordinality e
  ), '[]'::jsonb)
from meanjoe.kb_routines r
on conflict (id) do nothing;

-- New members start with the same default circuit, now as a personal routine.
create or replace function meanjoe.seed_member_defaults()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into meanjoe.water_containers (user_id, name, ounces, position) values
    (new.user_id, '16 oz bottle', 16, 0),
    (new.user_id, '20 oz cup', 20, 1);
  insert into meanjoe.routines (id, user_id, name, kind, rounds, position, exercises) values
    (md5(new.user_id::text || ':original-circuit')::uuid, new.user_id, 'Original circuit', 'circuit', 3, 0, '[
      {"id":"swing","name":"Kettlebell Swings","sets":3,"count_as":"rounds","target":"10 reps","weight":"","cue":""},
      {"id":"goblet","name":"Kettlebell Goblet Squats","sets":3,"count_as":"rounds","target":"10 reps","weight":"","cue":""},
      {"id":"press","name":"Kettlebell Single Overhead Press","sets":3,"count_as":"rounds","target":"10 reps","weight":"","cue":""},
      {"id":"row","name":"Kettlebell Row","sets":3,"count_as":"rounds","target":"10 per arm","weight":"","cue":""},
      {"id":"pushup","name":"Explosive Push-ups","sets":3,"count_as":"rounds","target":"10 reps","weight":"","cue":""}
    ]'::jsonb)
  on conflict (id) do nothing;
  return new;
end $$;
revoke all on function meanjoe.seed_member_defaults() from public, anon, authenticated;
