-- ============================================================================
-- Learning Space — Production PostgreSQL Schema & Row Level Security (Supabase)
-- Run this script once in your Supabase SQL Editor before going to production.
-- ============================================================================

-- 1. User Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 2. Main Learning Progress Snapshot (matches learningTracker_v2 structure)
create table if not exists public.user_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  lessons jsonb not null default '{}'::jsonb,
  resources jsonb not null default '{}'::jsonb,
  exercises jsonb not null default '{}'::jsonb,
  checklists jsonb not null default '{}'::jsonb,
  theme text not null default 'light' check (theme in ('light', 'dark')),
  updated_at timestamptz not null default now()
);

alter table public.user_progress enable row level security;

drop policy if exists "Users can view own progress" on public.user_progress;
create policy "Users can view own progress"
  on public.user_progress for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own progress" on public.user_progress;
create policy "Users can insert own progress"
  on public.user_progress for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own progress" on public.user_progress;
create policy "Users can update own progress"
  on public.user_progress for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own progress" on public.user_progress;
create policy "Users can delete own progress"
  on public.user_progress for delete
  using (auth.uid() = user_id);

-- 3. Personal Custom Resources per Lesson
create table if not exists public.custom_resources (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id text not null,
  name text not null,
  url text not null,
  language text not null default 'English' check (language in ('Arabic', 'English')),
  type text not null default 'Articles & Tutorials',
  description text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.custom_resources enable row level security;

drop policy if exists "Users can view own custom resources" on public.custom_resources;
create policy "Users can view own custom resources"
  on public.custom_resources for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own custom resources" on public.custom_resources;
create policy "Users can insert own custom resources"
  on public.custom_resources for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own custom resources" on public.custom_resources;
create policy "Users can update own custom resources"
  on public.custom_resources for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own custom resources" on public.custom_resources;
create policy "Users can delete own custom resources"
  on public.custom_resources for delete
  using (auth.uid() = user_id);

-- 3b. Personal Custom Roadmaps (tracks & per-track custom roadmaps)
create table if not exists public.custom_roadmaps (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('custom_track', 'track_custom')),
  subject_id text not null default '',
  title text not null default '',
  short_name text not null default '',
  icon text not null default '',
  accent_color text not null default '#2563eb',
  description text not null default '',
  roadmap_url text not null default '',
  levels jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_custom_roadmaps_user_kind
  on public.custom_roadmaps (user_id, kind, sort_order);

revoke all on table public.custom_roadmaps from public;
revoke all on table public.custom_roadmaps from anon;
grant select, insert, update, delete on table public.custom_roadmaps to authenticated;
grant all on table public.custom_roadmaps to service_role;

alter table public.custom_roadmaps enable row level security;

drop policy if exists "Authenticated users can view own custom roadmaps" on public.custom_roadmaps;
create policy "Authenticated users can view own custom roadmaps"
  on public.custom_roadmaps for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Authenticated users can insert own custom roadmaps" on public.custom_roadmaps;
create policy "Authenticated users can insert own custom roadmaps"
  on public.custom_roadmaps for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Authenticated users can update own custom roadmaps" on public.custom_roadmaps;
create policy "Authenticated users can update own custom roadmaps"
  on public.custom_roadmaps for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Authenticated users can delete own custom roadmaps" on public.custom_roadmaps;
create policy "Authenticated users can delete own custom roadmaps"
  on public.custom_roadmaps for delete to authenticated
  using (auth.uid() = user_id);

-- 4. Automatic updated_at timestamp trigger
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

drop trigger if exists set_user_progress_updated_at on public.user_progress;
create trigger set_user_progress_updated_at
  before update on public.user_progress
  for each row execute function public.handle_updated_at();

drop trigger if exists set_custom_roadmaps_updated_at on public.custom_roadmaps;
create trigger set_custom_roadmaps_updated_at
  before update on public.custom_roadmaps
  for each row execute function public.handle_updated_at();

-- 5. Bootstrap profile & empty progress row when a user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', '')
  )
  on conflict (id) do nothing;

  insert into public.user_progress (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
