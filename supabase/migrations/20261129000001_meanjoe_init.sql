-- Mean Joe: 75 Hard tracker. Everything lives in the `meanjoe` schema and the
-- `meanjoe-photos` bucket. Nothing outside those is created or modified.

create schema if not exists meanjoe;
grant usage on schema meanjoe to authenticated;
revoke all on schema meanjoe from anon, public;

-- ---------------------------------------------------------------------------
-- Membership / invite gate
-- ---------------------------------------------------------------------------
create table meanjoe.invite_codes (
  code_hash text primary key,              -- sha256 hex of the code
  uses_left int not null default 5 check (uses_left >= 0),
  created_at timestamptz not null default now()
);
alter table meanjoe.invite_codes enable row level security;
-- no policies: only reachable through redeem_invite()

create table meanjoe.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 60),
  joined_at timestamptz not null default now()
);
alter table meanjoe.members enable row level security;

create or replace function meanjoe.is_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from meanjoe.members m where m.user_id = (select auth.uid()));
$$;

create or replace function meanjoe.redeem_invite(code text, name text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  h text := encode(extensions.digest(upper(trim(code)), 'sha256'), 'hex');
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if exists (select 1 from meanjoe.members where user_id = uid) then return true; end if;
  update meanjoe.invite_codes set uses_left = uses_left - 1
    where code_hash = h and uses_left > 0;
  if not found then return false; end if;
  insert into meanjoe.members (user_id, display_name) values (uid, nullif(trim(name), ''));
  return true;
end $$;

revoke all on function meanjoe.redeem_invite(text, text) from public, anon;
grant execute on function meanjoe.redeem_invite(text, text) to authenticated;
revoke all on function meanjoe.is_member() from public, anon;
grant execute on function meanjoe.is_member() to authenticated;

create policy members_select on meanjoe.members for select to authenticated
  using (user_id = (select auth.uid()));
create policy members_update on meanjoe.members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Domain tables
-- ---------------------------------------------------------------------------
create table meanjoe.challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  start_date date not null,
  length_days int not null default 75 check (length_days between 1 and 1000),
  timezone text not null,
  diet_plan text not null default '' check (char_length(diet_plan) <= 2000),
  status text not null default 'active' check (status in ('active','completed','abandoned')),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  unique (id, user_id)
);
create unique index challenges_one_active on meanjoe.challenges(user_id) where status = 'active';

create table meanjoe.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  author text not null default '' check (char_length(author) <= 200),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index books_unique_per_user on meanjoe.books(user_id, lower(title), lower(author));

create table meanjoe.days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  challenge_id uuid not null,
  date date not null,
  day_number int not null check (day_number >= 1),
  no_alcohol boolean not null default false,
  reading_done boolean not null default false,
  pages_read int check (pages_read between 0 and 5000),
  book_id uuid,
  passage text check (char_length(passage) <= 5000),
  mood text check (char_length(mood) <= 40),
  updated_at timestamptz not null default now(),
  unique (challenge_id, date),
  unique (id, user_id),
  foreign key (challenge_id, user_id) references meanjoe.challenges(id, user_id) on delete cascade,
  foreign key (book_id, user_id) references meanjoe.books(id, user_id) on delete set null (book_id)
);
create index days_user_idx on meanjoe.days(user_id);

create table meanjoe.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day_id uuid not null,
  type text not null check (type in ('walk','run','weights','kettlebells')),
  started_at timestamptz not null,
  duration_min int not null check (duration_min between 1 and 600),
  outdoor boolean not null default false,
  notes text check (char_length(notes) <= 2000),
  kb_snapshot jsonb,
  created_at timestamptz not null default now(),
  foreign key (day_id, user_id) references meanjoe.days(id, user_id) on delete cascade
);
create index workouts_day_idx on meanjoe.workouts(day_id);
create index workouts_user_idx on meanjoe.workouts(user_id);

create table meanjoe.kb_routines (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  sets int not null default 3 check (sets between 1 and 20),
  exercises jsonb not null check (jsonb_typeof(exercises) = 'array'),
  updated_at timestamptz not null default now()
);

create table meanjoe.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day_id uuid not null,
  meal text not null check (meal in ('breakfast','lunch','dinner')),
  photo_path text,
  notes text check (char_length(notes) <= 2000),
  updated_at timestamptz not null default now(),
  unique (day_id, meal),
  foreign key (day_id, user_id) references meanjoe.days(id, user_id) on delete cascade
);
create index meals_user_idx on meanjoe.meals(user_id);

create table meanjoe.water_containers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  ounces numeric(6,2) not null check (ounces > 0 and ounces <= 256),
  position int not null default 0
);
create index water_containers_user_idx on meanjoe.water_containers(user_id);

create table meanjoe.water_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day_id uuid not null,
  ounces numeric(6,2) not null check (ounces > 0 and ounces <= 256),
  label text check (char_length(label) <= 40),
  logged_at timestamptz not null default now(),
  foreign key (day_id, user_id) references meanjoe.days(id, user_id) on delete cascade
);
create index water_entries_day_idx on meanjoe.water_entries(day_id);
create index water_entries_user_idx on meanjoe.water_entries(user_id);

create table meanjoe.progress_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day_id uuid not null,
  angle text not null check (angle in ('front','side')),
  path text not null,
  updated_at timestamptz not null default now(),
  unique (day_id, angle),
  foreign key (day_id, user_id) references meanjoe.days(id, user_id) on delete cascade
);
create index progress_photos_user_idx on meanjoe.progress_photos(user_id);

create table meanjoe.celebrations_seen (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  challenge_id uuid not null,
  key text not null check (char_length(key) <= 80),
  seen_at timestamptz not null default now(),
  primary key (challenge_id, key),
  foreign key (challenge_id, user_id) references meanjoe.challenges(id, user_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- RLS: owner-only on every table; writes also require membership.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['challenges','books','days','workouts','kb_routines','meals',
                           'water_containers','water_entries','progress_photos','celebrations_seen']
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
  end loop;
end $$;

grant select, update on meanjoe.members to authenticated;

-- updated_at maintenance
create or replace function meanjoe.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create trigger days_touch before update on meanjoe.days
  for each row execute function meanjoe.touch_updated_at();
create trigger meals_touch before update on meanjoe.meals
  for each row execute function meanjoe.touch_updated_at();
create trigger kb_touch before update on meanjoe.kb_routines
  for each row execute function meanjoe.touch_updated_at();
create trigger photos_touch before update on meanjoe.progress_photos
  for each row execute function meanjoe.touch_updated_at();

-- Seed defaults for a new member (containers + kettlebell routine).
create or replace function meanjoe.seed_member_defaults()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into meanjoe.water_containers (user_id, name, ounces, position) values
    (new.user_id, '16 oz bottle', 16, 0),
    (new.user_id, '20 oz cup', 20, 1);
  insert into meanjoe.kb_routines (user_id, sets, exercises) values
    (new.user_id, 3, '[
      {"id":"swing","name":"Kettlebell Swings","reps":10,"per_side":false},
      {"id":"goblet","name":"Kettlebell Goblet Squats","reps":10,"per_side":false},
      {"id":"press","name":"Kettlebell Single Overhead Press","reps":10,"per_side":false},
      {"id":"row","name":"Kettlebell Row","reps":10,"per_side":true},
      {"id":"pushup","name":"Explosive Push-ups","reps":10,"per_side":false}
    ]'::jsonb)
  on conflict (user_id) do nothing;
  return new;
end $$;
revoke all on function meanjoe.seed_member_defaults() from public, anon, authenticated;

create trigger members_seed after insert on meanjoe.members
  for each row execute function meanjoe.seed_member_defaults();

-- ---------------------------------------------------------------------------
-- Storage: private bucket, per-user folders, members only for writes.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('meanjoe-photos', 'meanjoe-photos', false, 10485760,
        array['image/jpeg','image/webp','image/png','image/heic','image/heif'])
on conflict (id) do nothing;

create policy "meanjoe photos read own" on storage.objects for select to authenticated
  using (bucket_id = 'meanjoe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "meanjoe photos insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'meanjoe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select meanjoe.is_member()));
create policy "meanjoe photos update own" on storage.objects for update to authenticated
  using (bucket_id = 'meanjoe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'meanjoe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "meanjoe photos delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'meanjoe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
