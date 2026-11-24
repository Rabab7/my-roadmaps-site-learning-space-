-- ============================================================================
-- Migration 004 (UNAPPLIED — DO NOT APPLY WITHOUT EXPLICIT OWNER APPROVAL)
-- Project: Rabab Tech — Learning Space
-- Phase 2A Security Fix 3: Before User Created Supabase Auth Hook
--
-- Prerequisite:
--   Migration 003 (003_platform_settings_and_audit_logs.sql) MUST be applied
--   before applying Migration 004.
--
-- Purpose:
--   Closes the direct Supabase GoTrue signup bypass (/auth/v1/signup) when
--   public.platform_settings.registration_enabled is set to false.
--
-- Least-Privilege Security Model (SECURITY INVOKER):
--   1. Runs as SECURITY INVOKER (as supabase_auth_admin), avoiding SECURITY
--      DEFINER superuser/owner privilege escalation per Supabase Auth Hooks docs.
--   2. Grants supabase_auth_admin ONLY:
--        - USAGE on schema public
--        - SELECT (key, value) on public.platform_settings
--        - A single RLS SELECT policy scoped strictly to
--          key = 'registration_enabled' for role supabase_auth_admin
--   3. public, anon, and authenticated retain ZERO privileges on
--      public.platform_settings and CANNOT execute this hook function.
--   4. Does NOT expose public.platform_settings via PostgREST / Data API
--      (PostgREST uses anon/authenticated, never supabase_auth_admin).
--   5. Sets search_path = '' and explicitly schema-qualifies all objects.
--
-- Fail-Closed Behavior:
--   - Fires ONLY on new user creation (Before User Created Auth Hook).
--   - Does NOT affect existing login, password reset, token refresh, or
--     Super Admin login.
--   - registration_enabled = true  -> returns '{}' (allow signup).
--   - registration_enabled = false -> returns HTTP 403.
--   - platform_settings missing    -> returns HTTP 503 (fail closed).
--   - missing/invalid setting row  -> returns HTTP 503 (fail closed).
--   - unexpected database error    -> returns HTTP 503 (fail closed).
--
-- Manual Supabase Dashboard Activation Required After Applying:
--   Authentication -> Hooks -> Before User Created -> Enable Hook
--   Hook Type: Postgres Function -> Schema: public -> Function: hook_before_user_created
-- ============================================================================

create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_table_oid regclass;
  v_value jsonb;
begin
  -- Fail closed with HTTP 503 if public.platform_settings is missing
  v_table_oid := pg_catalog.to_regclass('public.platform_settings');
  if v_table_oid is null then
    return pg_catalog.jsonb_build_object(
      'error',
      pg_catalog.jsonb_build_object(
        'http_code', 503,
        'message', 'Registration availability could not be verified. Please try again shortly.'
      )
    );
  end if;

  select ps.value
    into v_value
    from public.platform_settings as ps
   where ps.key = 'registration_enabled';

  if not found or v_value is null or pg_catalog.jsonb_typeof(v_value) <> 'boolean' then
    return pg_catalog.jsonb_build_object(
      'error',
      pg_catalog.jsonb_build_object(
        'http_code', 503,
        'message', 'Registration availability could not be verified. Please try again shortly.'
      )
    );
  end if;

  if (v_value)::boolean is false then
    return pg_catalog.jsonb_build_object(
      'error',
      pg_catalog.jsonb_build_object(
        'http_code', 403,
        'message', 'New student registration is currently closed by the platform administrator.'
      )
    );
  end if;

  return '{}'::jsonb;
exception
  when others then
    -- Fail closed on any unexpected database or permission error
    return pg_catalog.jsonb_build_object(
      'error',
      pg_catalog.jsonb_build_object(
        'http_code', 503,
        'message', 'Registration availability could not be verified. Please try again shortly.'
      )
    );
end;
$$;

-- Restrict function execution strictly to supabase_auth_admin
revoke all on function public.hook_before_user_created(jsonb) from public;
revoke all on function public.hook_before_user_created(jsonb) from anon;
revoke all on function public.hook_before_user_created(jsonb) from authenticated;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;

-- Grant supabase_auth_admin the bare-minimum column-level SELECT needed to read registration_enabled
revoke all on table public.platform_settings from supabase_auth_admin;
grant select (key, value) on table public.platform_settings to supabase_auth_admin;

drop policy if exists "Supabase Auth Admin can read registration_enabled setting" on public.platform_settings;
create policy "Supabase Auth Admin can read registration_enabled setting"
  on public.platform_settings
  for select
  to supabase_auth_admin
  using (key = 'registration_enabled');

-- Reload schema cache once applied
notify pgrst, 'reload schema';

-- ============================================================================
-- Post-Migration Read-Only Verification Queries
-- ============================================================================
-- 1) Verify function is SECURITY INVOKER (prosecdef = false) and search_path = '':
--    select proname, prosecdef, proconfig
--      from pg_proc
--     where pronamespace = 'public'::regnamespace
--       and proname = 'hook_before_user_created';
--
-- 2) Verify supabase_auth_admin has ONLY column-level SELECT on (key, value):
--    select grantee, table_name, column_name, privilege_type
--      from information_schema.column_privileges
--     where table_schema = 'public'
--       and table_name = 'platform_settings'
--       and grantee = 'supabase_auth_admin'
--     order by column_name;
--
-- 3) Verify RLS policy on public.platform_settings targets ONLY supabase_auth_admin:
--    select policyname, cmd, roles, qual
--      from pg_policies
--     where schemaname = 'public'
--       and tablename = 'platform_settings';
