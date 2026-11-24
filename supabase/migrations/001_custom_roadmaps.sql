-- ============================================================================
-- Migration 001: Per-User Custom Roadmaps (customTracks & customRoadmaps)
-- Project: Rabab Tech — Learning Space
-- Approved scope ONLY: adds public.custom_roadmaps without altering existing
-- profiles, user_progress, custom_resources, or platform_admins tables.
-- ============================================================================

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

-- Explicit privilege scoping: authenticated users get table CRUD (enforced by RLS);
-- anonymous guests and public role get zero access.
revoke all on table public.custom_roadmaps from public;
revoke all on table public.custom_roadmaps from anon;
grant select, insert, update, delete on table public.custom_roadmaps to authenticated;
grant all on table public.custom_roadmaps to service_role;

-- Row Level Security
alter table public.custom_roadmaps enable row level security;

drop policy if exists "Authenticated users can view own custom roadmaps" on public.custom_roadmaps;
create policy "Authenticated users can view own custom roadmaps"
  on public.custom_roadmaps
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Authenticated users can insert own custom roadmaps" on public.custom_roadmaps;
create policy "Authenticated users can insert own custom roadmaps"
  on public.custom_roadmaps
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Authenticated users can update own custom roadmaps" on public.custom_roadmaps;
create policy "Authenticated users can update own custom roadmaps"
  on public.custom_roadmaps
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Authenticated users can delete own custom roadmaps" on public.custom_roadmaps;
create policy "Authenticated users can delete own custom roadmaps"
  on public.custom_roadmaps
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Reuse existing hardened public.handle_updated_at() trigger function without modifying it
drop trigger if exists set_custom_roadmaps_updated_at on public.custom_roadmaps;
create trigger set_custom_roadmaps_updated_at
  before update on public.custom_roadmaps
  for each row execute function public.handle_updated_at();

-- Ensure PostgREST Data API reloads schema cache so custom_roadmaps is immediately available
notify pgrst, 'reload schema';

-- ============================================================================
-- Post-Migration Verification Queries (Run separately as read-only checks)
-- ============================================================================
-- 1) Verify table exists and RLS is enabled:
--    select schemaname, tablename, rowsecurity from pg_tables
--    where schemaname = 'public' and tablename = 'custom_roadmaps';
--
-- 2) Verify privileges (authenticated has SELECT/INSERT/UPDATE/DELETE; anon has none):
--    select grantee, privilege_type from information_schema.table_privileges
--    where table_schema = 'public' and table_name = 'custom_roadmaps' order by grantee, privilege_type;
--
-- 3) Verify all 4 policies are scoped TO authenticated:
--    select policyname, cmd, roles, qual, with_check from pg_policies
--    where schemaname = 'public' and tablename = 'custom_roadmaps' order by cmd;
--
-- 4) Verify updated_at trigger is attached:
--    select tgname, tgenabled from pg_trigger
--    where tgrelid = 'public.custom_roadmaps'::regclass and not tgisinternal;
