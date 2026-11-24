-- ============================================================================
-- Migration 003 (UNAPPLIED — DO NOT APPLY WITHOUT EXPLICIT OWNER APPROVAL)
-- Project: Rabab Tech — Learning Space
-- Phase 2A: Platform Settings & Admin Audit Logs
--
-- Scope:
--   1. Create public.platform_settings for server/admin-managed feature flags
--      and workspace notices (registration_enabled, announcement_banner,
--      maintenance_mode, guest_preview_mode).
--   2. Create public.admin_audit_logs as an append-only Super Admin action
--      history table enforced by both table privileges and database triggers.
--   3. Lock both tables down from public/anon/authenticated client roles; only
--      server-side service_role routes may access them directly.
--   4. Reuse existing hardened public.handle_updated_at() without modifying it.
--
-- Append-Only Guarantee & Scope Note:
--   - public, anon, and authenticated have zero privileges (RLS enabled, no policies).
--   - service_role receives ONLY SELECT and INSERT on public.admin_audit_logs
--     (UPDATE, DELETE, and TRUNCATE are explicitly revoked / not granted).
--   - BEFORE UPDATE OR DELETE and BEFORE TRUNCATE triggers raise an exception
--     to block modifications by application roles including service_role.
--   - Note: As in standard PostgreSQL, a database owner / superuser role
--     (such as postgres) can alter or disable triggers during maintenance.
--
-- Safety:
--   - Purely additive (CREATE TABLE IF NOT EXISTS / INSERT ON CONFLICT DO NOTHING).
--   - Does NOT touch profiles, user_progress, custom_resources, custom_roadmaps,
--     platform_admins, existing RLS policies, or Storage buckets/policies.
-- ============================================================================

-- 1) Platform Settings table
create table if not exists public.platform_settings (
  key text primary key check (char_length(trim(key)) > 0),
  value jsonb not null,
  description text not null default '',
  is_public boolean not null default false,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Seed initial approved platform settings idempotently
insert into public.platform_settings (key, value, description, is_public)
values
  (
    'registration_enabled',
    'true'::jsonb,
    'Controls whether new student signups are accepted on /register and /api/auth/register.',
    true
  ),
  (
    'announcement_banner',
    '{"enabled":false,"message":"","variant":"info"}'::jsonb,
    'Optional workspace-wide announcement banner displayed to students and guests.',
    true
  ),
  (
    'maintenance_mode',
    '{"enabled":false,"message":""}'::jsonb,
    'Non-blocking maintenance notice shown in the learning workspace when maintenance is scheduled.',
    true
  ),
  (
    'guest_preview_mode',
    '{"enabled":true,"freeLessonsPerTrack":1}'::jsonb,
    'Controls unauthenticated guest preview availability across official learning tracks.',
    true
  )
on conflict (key) do nothing;

-- Strict privilege isolation: client roles (public/anon/authenticated) get zero table access.
-- Public flags are exposed strictly via sanitized server route GET /api/public-config.
revoke all on table public.platform_settings from public;
revoke all on table public.platform_settings from anon;
revoke all on table public.platform_settings from authenticated;
grant all on table public.platform_settings to service_role;

alter table public.platform_settings enable row level security;

-- Reuse existing hardened public.handle_updated_at() trigger function without modifying it
drop trigger if exists set_platform_settings_updated_at on public.platform_settings;
create trigger set_platform_settings_updated_at
  before update on public.platform_settings
  for each row execute function public.handle_updated_at();

-- 2) Admin Audit Logs table (Append-Only)
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references auth.users (id) on delete restrict,
  action text not null,
  target_type text not null,
  target_id text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_logs_created_at
  on public.admin_audit_logs (created_at desc);

create index if not exists idx_admin_audit_logs_action_created
  on public.admin_audit_logs (action, created_at desc);

create index if not exists idx_admin_audit_logs_target
  on public.admin_audit_logs (target_type, target_id);

create index if not exists idx_admin_audit_logs_admin_created
  on public.admin_audit_logs (admin_user_id, created_at desc);

-- Strict privilege isolation: client roles get zero access; service_role gets SELECT + INSERT only.
revoke all on table public.admin_audit_logs from public;
revoke all on table public.admin_audit_logs from anon;
revoke all on table public.admin_audit_logs from authenticated;
revoke all on table public.admin_audit_logs from service_role;
grant select, insert on table public.admin_audit_logs to service_role;

alter table public.admin_audit_logs enable row level security;

-- Hardened append-only trigger function (empty search_path)
create or replace function public.prevent_admin_audit_log_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'public.admin_audit_logs is append-only; % operations are prohibited', tg_op;
end;
$$;

revoke all on function public.prevent_admin_audit_log_mutation() from public;
revoke all on function public.prevent_admin_audit_log_mutation() from anon;
revoke all on function public.prevent_admin_audit_log_mutation() from authenticated;

drop trigger if exists trg_admin_audit_logs_no_update_delete on public.admin_audit_logs;
create trigger trg_admin_audit_logs_no_update_delete
  before update or delete on public.admin_audit_logs
  for each row execute function public.prevent_admin_audit_log_mutation();

drop trigger if exists trg_admin_audit_logs_no_truncate on public.admin_audit_logs;
create trigger trg_admin_audit_logs_no_truncate
  before truncate on public.admin_audit_logs
  for each statement execute function public.prevent_admin_audit_log_mutation();

-- Reload PostgREST schema cache once applied
notify pgrst, 'reload schema';

-- ============================================================================
-- Post-Migration Verification Queries (Run separately as read-only checks)
-- ============================================================================
-- 1) Verify tables exist and RLS is enabled:
--    select schemaname, tablename, rowsecurity
--      from pg_tables
--     where schemaname = 'public'
--       and tablename in ('platform_settings', 'admin_audit_logs')
--     order by tablename;
--
-- 2) Verify privileges (service_role has SELECT/INSERT only on admin_audit_logs; anon/authenticated have none):
--    select table_name, grantee, privilege_type
--      from information_schema.table_privileges
--     where table_schema = 'public'
--       and table_name in ('platform_settings', 'admin_audit_logs')
--     order by table_name, grantee, privilege_type;
--
-- 3) Verify seeded keys in platform_settings:
--    select key, value, is_public, updated_at
--      from public.platform_settings
--     order by key;
--
-- 4) Verify indexes and append-only triggers on admin_audit_logs:
--    select indexname, indexdef
--      from pg_indexes
--     where schemaname = 'public'
--       and tablename = 'admin_audit_logs'
--     order by indexname;
--
--    select tgname, tgenabled
--      from pg_trigger
--     where tgrelid = 'public.admin_audit_logs'::regclass
--       and not tgisinternal
--     order by tgname;
