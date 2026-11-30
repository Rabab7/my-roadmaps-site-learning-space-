/*
# Registration-gating auth hook function (before user created)

1. Plain-English summary
   Adds a database function that Supabase Authentication can run whenever a new
   user tries to sign up. If the platform setting registration_enabled is off,
   signup is refused; if the setting cannot be read, signup fails closed
   (refused) rather than allowing it. Activating the hook is a one-time toggle
   in the Supabase dashboard (Authentication > Hooks > Before User Created).

2. New Functions
   - hook_before_user_created(event jsonb) returns jsonb: SECURITY INVOKER,
     empty search_path. Returns {} to allow signup, or an error payload with
     HTTP 403 (registration closed) / 503 (setting unreadable or unexpected
     error).

3. Security
   - Execution revoked from public/anon/authenticated; granted only to
     supabase_auth_admin.
   - supabase_auth_admin gets schema usage plus column-level SELECT on
     platform_settings (key, value) only, and one RLS policy limited to the
     registration_enabled row.
*/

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
    return pg_catalog.jsonb_build_object(
      'error',
      pg_catalog.jsonb_build_object(
        'http_code', 503,
        'message', 'Registration availability could not be verified. Please try again shortly.'
      )
    );
end;
$$;

revoke all on function public.hook_before_user_created(jsonb) from public;
revoke all on function public.hook_before_user_created(jsonb) from anon;
revoke all on function public.hook_before_user_created(jsonb) from authenticated;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;

revoke all on table public.platform_settings from supabase_auth_admin;
grant select (key, value) on table public.platform_settings to supabase_auth_admin;

drop policy if exists "Supabase Auth Admin can read registration_enabled setting" on public.platform_settings;
create policy "Supabase Auth Admin can read registration_enabled setting"
  on public.platform_settings
  for select
  to supabase_auth_admin
  using (key = 'registration_enabled');

notify pgrst, 'reload schema';
