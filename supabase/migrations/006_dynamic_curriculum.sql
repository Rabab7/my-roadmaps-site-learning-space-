-- ============================================================================
-- Migration 006 (UNAPPLIED — DO NOT APPLY WITHOUT EXPLICIT OWNER APPROVAL)
-- Project: Rabab Tech — Learning Space
-- Phase 2B.2b-B (B4): Dynamic Curriculum Draft Workspace & Published Releases
--
-- Scope:
--   1. Create normalized draft workspace tables managed exclusively by
--      Super Admin server API routes (service_role only):
--        - public.curriculum_tracks
--        - public.curriculum_levels
--        - public.curriculum_lessons
--        - public.curriculum_milestones
--   2. Create versioned published snapshot table:
--        - public.curriculum_releases (versioned immutable releases + ETag)
--   3. Lock all 5 tables from public/anon/authenticated direct writes and
--      unauthenticated draft reads. Students and guests read published
--      curriculum strictly through GET /api/curriculum (with static fallback).
--   4. Reuse existing hardened public.handle_updated_at() trigger function.
--
-- Safety:
--   - Purely additive (CREATE TABLE IF NOT EXISTS, CREATE INDEX IF NOT EXISTS).
--   - Does NOT touch student progress tables, profiles, or storage buckets.
-- ============================================================================

begin;

-- 1) Draft Tracks
create table if not exists public.curriculum_tracks (
  id text primary key check (char_length(trim(id)) > 0),
  name text not null check (char_length(trim(name)) > 0),
  short_name text not null default '',
  icon text not null default 'TR',
  accent_color text not null default '#2563eb',
  description text not null default '',
  roadmap_url text not null default '',
  sort_order integer not null default 0,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2) Draft Levels
create table if not exists public.curriculum_levels (
  id text primary key check (char_length(trim(id)) > 0),
  track_id text not null references public.curriculum_tracks (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  description text not null default '',
  roadmap_note jsonb null,
  sort_order integer not null default 0,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_curriculum_levels_track_order
  on public.curriculum_levels (track_id, sort_order);

-- 3) Draft Lessons
create table if not exists public.curriculum_lessons (
  id text primary key check (char_length(trim(id)) > 0),
  track_id text not null references public.curriculum_tracks (id) on delete cascade,
  level_id text not null references public.curriculum_levels (id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  description text not null default '',
  difficulty text not null default 'Beginner' check (difficulty in ('Beginner', 'Intermediate', 'Advanced')),
  study_time text not null default '45 min',
  keywords jsonb not null default '[]'::jsonb,
  learning_outcomes jsonb not null default '[]'::jsonb,
  completion_checklist jsonb not null default '[]'::jsonb,
  main_resources jsonb not null default '{"ar":[],"en":[]}'::jsonb,
  exercises jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_curriculum_lessons_level_order
  on public.curriculum_lessons (level_id, sort_order);

-- 4) Draft Milestones
create table if not exists public.curriculum_milestones (
  id text primary key check (char_length(trim(id)) > 0),
  stage text not null default 'Stage',
  title text not null check (char_length(trim(title)) > 0),
  target text not null check (char_length(trim(target)) > 0),
  secondary_target text not null default '',
  required jsonb not null default '[]'::jsonb,
  recommended jsonb not null default '[]'::jsonb,
  description text not null default '',
  prerequisites jsonb not null default '[]'::jsonb,
  skills jsonb not null default '[]'::jsonb,
  next text not null default '',
  parallel jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5) Published Curriculum Releases (immutable versioned snapshots)
create table if not exists public.curriculum_releases (
  version integer primary key check (version > 0),
  snapshot jsonb not null,
  etag text not null default '',
  notes text not null default '',
  published_by uuid references auth.users (id) on delete set null,
  published_at timestamptz not null default now()
);

-- 6) Strict RLS & Privilege Isolation (service_role only for drafts and release writes)
alter table public.curriculum_tracks enable row level security;
alter table public.curriculum_levels enable row level security;
alter table public.curriculum_lessons enable row level security;
alter table public.curriculum_milestones enable row level security;
alter table public.curriculum_releases enable row level security;

revoke all on table public.curriculum_tracks from public, anon, authenticated;
revoke all on table public.curriculum_levels from public, anon, authenticated;
revoke all on table public.curriculum_lessons from public, anon, authenticated;
revoke all on table public.curriculum_milestones from public, anon, authenticated;
revoke all on table public.curriculum_releases from public, anon, authenticated;

grant all on table public.curriculum_tracks to service_role;
grant all on table public.curriculum_levels to service_role;
grant all on table public.curriculum_lessons to service_role;
grant all on table public.curriculum_milestones to service_role;
grant all on table public.curriculum_releases to service_role;

-- 7) Reuse existing hardened public.handle_updated_at() if present; define safely only if missing
do $$
begin
  if to_regprocedure('public.handle_updated_at()') is null then
    create function public.handle_updated_at()
    returns trigger
    language plpgsql
    set search_path = ''
    as $fn$
    begin
      new.updated_at = pg_catalog.now();
      return new;
    end;
    $fn$;
  end if;
end
$$;

drop trigger if exists set_curriculum_tracks_updated_at on public.curriculum_tracks;
create trigger set_curriculum_tracks_updated_at
  before update on public.curriculum_tracks
  for each row execute function public.handle_updated_at();

drop trigger if exists set_curriculum_levels_updated_at on public.curriculum_levels;
create trigger set_curriculum_levels_updated_at
  before update on public.curriculum_levels
  for each row execute function public.handle_updated_at();

drop trigger if exists set_curriculum_lessons_updated_at on public.curriculum_lessons;
create trigger set_curriculum_lessons_updated_at
  before update on public.curriculum_lessons
  for each row execute function public.handle_updated_at();

drop trigger if exists set_curriculum_milestones_updated_at on public.curriculum_milestones;
create trigger set_curriculum_milestones_updated_at
  before update on public.curriculum_milestones
  for each row execute function public.handle_updated_at();

notify pgrst, 'reload schema';

commit;
