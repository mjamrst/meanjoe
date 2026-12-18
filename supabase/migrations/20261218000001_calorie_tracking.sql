-- Calorie tracking: snacks, per-entry nutrition, favorites, private targets, and the
-- daily AI-estimate limit. Touches only the `meanjoe` schema. Additive: no existing
-- row, rule, or policy changes. All calorie data is informational.

-- ---------------------------------------------------------------------------
-- New optional columns on existing tables
-- ---------------------------------------------------------------------------
-- nutrition = { items: [{ name, calories, protein_g, carbs_g, fat_g }], source,
--               adjusted, unsure, basis }. Totals are always summed from items.
alter table meanjoe.meals add column nutrition jsonb
  check (nutrition is null or (
    coalesce(jsonb_typeof(nutrition -> 'items') = 'array', false)
    and octet_length(nutrition::text) <= 20000));

-- Typed in from Apple Health. Reference only; never added to the calorie budget.
alter table meanjoe.days add column active_calories int
  check (active_calories between 0 and 20000);

-- ---------------------------------------------------------------------------
-- New tables
-- ---------------------------------------------------------------------------
create table meanjoe.snacks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day_id uuid not null,
  eaten_at timestamptz not null default now(),
  -- The name pattern means a progress photo can never be attached to a snack.
  photo_path text check (photo_path ~ '/snack-[^/]+$'),
  notes text check (char_length(notes) <= 2000),
  nutrition jsonb check (nutrition is null or (
    coalesce(jsonb_typeof(nutrition -> 'items') = 'array', false)
    and octet_length(nutrition::text) <= 20000)),
  updated_at timestamptz not null default now(),
  foreign key (day_id, user_id) references meanjoe.days(id, user_id) on delete cascade
);
create index snacks_day_idx on meanjoe.snacks(day_id);
create index snacks_user_idx on meanjoe.snacks(user_id);

create table meanjoe.food_favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  notes text check (char_length(notes) <= 2000),
  nutrition jsonb not null check (
    coalesce(jsonb_typeof(nutrition -> 'items') = 'array', false)
    and octet_length(nutrition::text) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index food_favorites_user_idx on meanjoe.food_favorites(user_id);

-- No row = not asked yet. A row with nulls = chose to go without a target.
create table meanjoe.nutrition_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  calorie_target int check (calorie_target between 500 and 10000),
  protein_target_g int check (protein_target_g between 1 and 500),
  updated_at timestamptz not null default now()
);

-- AI estimates used per user per day. Read-only to users, so nobody can reset their count.
create table meanjoe.estimate_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  used int not null check (used between 0 and 15),
  primary key (user_id, day)
);

-- ---------------------------------------------------------------------------
-- RLS: same owner-only rules as every other table; writes also require membership.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['snacks','food_favorites','nutrition_settings']
  loop
    execute format('alter table meanjoe.%I enable row level security', t);
    execute format('grant select, insert, update, delete on meanjoe.%I to authenticated', t);
    execute format($p$create policy %I on meanjoe.%I for select to authenticated
                     using (user_id = (select auth.uid()))$p$, t || '_select', t);
    execute format($p$create policy %I on meanjoe.%I for insert to authenticated
                     with check (user_id = (select auth.uid()) and (select meanjoe.is_member()))$p$, t || '_insert', t);
    execute format($p$create policy %I on meanjoe.%I for update to authenticated
                     using (user_id = (select auth.uid()))
                     with check (user_id = (select auth.uid()) and (select meanjoe.is_member()))$p$, t || '_update', t);
    execute format($p$create policy %I on meanjoe.%I for delete to authenticated
                     using (user_id = (select auth.uid()))$p$, t || '_delete', t);
    execute format('create trigger %I before update on meanjoe.%I
                     for each row execute function meanjoe.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

alter table meanjoe.estimate_usage enable row level security;
grant select on meanjoe.estimate_usage to authenticated;
create policy estimate_usage_select on meanjoe.estimate_usage for select to authenticated
  using (user_id = (select auth.uid()));
-- no write policies: only reachable through claim_estimate()

-- ---------------------------------------------------------------------------
-- Take one of today's 15 estimates. Returns how many are left, or -1 at the limit.
-- "Today" is midnight to midnight in the active challenge's home time zone.
-- ---------------------------------------------------------------------------
create or replace function meanjoe.claim_estimate()
returns int language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  tz text;
  today date;
  n int;
begin
  if uid is null or not meanjoe.is_member() then raise exception 'not allowed'; end if;
  select c.timezone into tz from meanjoe.challenges c where c.user_id = uid and c.status = 'active';
  begin
    today := (now() at time zone coalesce(tz, 'UTC'))::date;
  exception when invalid_parameter_value then
    today := (now() at time zone 'UTC')::date;
  end;
  insert into meanjoe.estimate_usage as u (user_id, day, used) values (uid, today, 1)
    on conflict (user_id, day) do update set used = u.used + 1 where u.used < 15
    returning u.used into n;
  return case when n is null then -1 else 15 - n end;
end $$;
revoke all on function meanjoe.claim_estimate() from public, anon;
grant execute on function meanjoe.claim_estimate() to authenticated;
