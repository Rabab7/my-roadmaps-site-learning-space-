/*
# Platform settings and admin audit logs

1. Plain-English summary
   Adds two server-managed tables: platform settings (feature flags like
   registration on/off, announcement banner, maintenance mode, guest preview)
   and an append-only history of super-admin actions. Students and guests have
   zero direct access to both; the app's server routes read/write them with
   elevated privileges, and public flags are exposed via a sanitized endpoint.

2. New Tables
   - `platform_settings`: key/value settings with description, is_public flag,
     updated_by, updated_at. Seeded with registration_enabled,
     announcement_banner, maintenance_mode, guest_preview_mode.
   - `admin_audit_logs`: append-only action history (admin_user_id, action,
     target_type, target_id, metadata, created_at) with indexes for querying.

3. Security
   - Both tables: RLS enabled; all client roles (public/anon/authenticated)
     revoked entirely. service_role gets full access on platform_settings and
     SELECT+INSERT only on admin_audit_logs.
   - Append-only enforcement: trigger function prevent_admin_audit_log_mutation
     (empty search_path) blocks UPDATE/DELETE/TRUNCATE via triggers. Execution
     revoked from public/anon/authenticated.
   - updated_at trigger reuses handle_updated_at().
*/

create table if not exists public.platform_settings (
  key text primary key check (char_length(trim(key)) > 0),
  value jsonb not null,
  description text not null default '',
  is_public boolean not null default false,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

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

revoke all on table public.platform_settings from public;
revoke all on table public.platform_settings from anon;
revoke all on table public.platform_settings from authenticated;
grant all on table public.platform_settings to service_role;

alter table public.platform_settings enable row level security;

drop trigger if exists set_platform_settings_updated_at on public.platform_settings;
create trigger set_platform_settings_updated_at
  before update on public.platform_settings
  for each row execute function public.handle_updated_at();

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

revoke all on table public.admin_audit_logs from public;
revoke all on table public.admin_audit_logs from anon;
revoke all on table public.admin_audit_logs from authenticated;
revoke all on table public.admin_audit_logs from service_role;
grant select, insert on table public.admin_audit_logs to service_role;

alter table public.admin_audit_logs enable row level security;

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

notify pgrst, 'reload schema';
