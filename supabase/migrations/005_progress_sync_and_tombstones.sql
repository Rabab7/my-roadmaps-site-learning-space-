-- ============================================================================
-- Migration 005 (UNAPPLIED — DO NOT APPLY WITHOUT EXPLICIT OWNER APPROVAL)
-- Project: Rabab Tech — Learning Space
-- Phase 2B.2b-B (B2): Safe Progress CAS Versioning, Tombstones & Soft Deletes
--
-- Scope:
--   1. Add sync_version, tombstones, and last_client_mutation_id to
--      public.user_progress for optimistic concurrency control (CAS) and
--      explicit uncheck / delete tombstone retention.
--   2. Create SECURITY INVOKER RPC public.sync_user_progress_cas(...) with
--      set search_path = '' and strict auth.uid() = p_user_id verification.
--   3. Add sync_version and deleted_at soft-delete tombstone columns to
--      public.custom_roadmaps with a partial index for active rows.
--
-- Safety:
--   - Purely additive (ADD COLUMN IF NOT EXISTS, CREATE INDEX IF NOT EXISTS,
--     CREATE OR REPLACE FUNCTION).
--   - Existing progress rows keep all legacy keys untouched and initialize
--     sync_version = 1 and empty tombstones JSON.
--   - Does NOT drop, rename, or rewrite any existing columns, rows, or policies.
-- ============================================================================

-- 1) Additive concurrency & tombstone columns on public.user_progress
alter table public.user_progress
  add column if not exists sync_version bigint not null default 1,
  add column if not exists tombstones jsonb not null default '{"lessons":{},"resources":{},"exercises":{},"checklists":{},"customResources":{}}'::jsonb,
  add column if not exists last_client_mutation_id text not null default '';

-- 2) SECURITY INVOKER atomic CAS + idempotent upsert RPC for student progress
create or replace function public.sync_user_progress_cas(
  p_user_id uuid,
  p_expected_version bigint,
  p_mutation_id text,
  p_lessons jsonb,
  p_resources jsonb,
  p_exercises jsonb,
  p_checklists jsonb,
  p_theme text,
  p_last_lesson_id text,
  p_last_subject_id text,
  p_last_studied_kind text,
  p_last_studied_at timestamptz,
  p_tombstones jsonb default '{"lessons":{},"resources":{},"exercises":{},"checklists":{},"customResources":{}}'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_existing public.user_progress%rowtype;
  v_clean_mutation_id text := coalesce(trim(p_mutation_id), '');
  v_clean_theme text := case when p_theme = 'dark' then 'dark' else 'light' end;
  v_next_version bigint;
  v_tombstones jsonb := coalesce(
    p_tombstones,
    '{"lessons":{},"resources":{},"exercises":{},"checklists":{},"customResources":{}}'::jsonb
  );
begin
  if v_caller is null or v_caller <> p_user_id then
    raise exception 'Unauthorized progress sync attempt' using errcode = '42501';
  end if;

  select *
    into v_existing
    from public.user_progress
   where user_id = p_user_id
     for update;

  if not found then
    insert into public.user_progress (
      user_id,
      lessons,
      resources,
      exercises,
      checklists,
      theme,
      last_lesson_id,
      last_subject_id,
      last_studied_kind,
      last_studied_at,
      sync_version,
      tombstones,
      last_client_mutation_id
    )
    values (
      p_user_id,
      coalesce(p_lessons, '{}'::jsonb),
      coalesce(p_resources, '{}'::jsonb),
      coalesce(p_exercises, '{}'::jsonb),
      coalesce(p_checklists, '{}'::jsonb),
      v_clean_theme,
      coalesce(p_last_lesson_id, ''),
      coalesce(p_last_subject_id, ''),
      coalesce(p_last_studied_kind, ''),
      p_last_studied_at,
      1,
      v_tombstones,
      v_clean_mutation_id
    );

    return jsonb_build_object(
      'ok', true,
      'conflict', false,
      'idempotent', false,
      'sync_version', 1
    );
  end if;

  -- Idempotent replay protection for retried network requests
  if v_clean_mutation_id <> '' and v_existing.last_client_mutation_id = v_clean_mutation_id then
    return jsonb_build_object(
      'ok', true,
      'conflict', false,
      'idempotent', true,
      'sync_version', v_existing.sync_version
    );
  end if;

  -- Optimistic Concurrency Control (CAS) check
  if p_expected_version is not null and p_expected_version <> v_existing.sync_version then
    return jsonb_build_object(
      'ok', false,
      'conflict', true,
      'server_version', v_existing.sync_version,
      'server_row', to_jsonb(v_existing)
    );
  end if;

  v_next_version := v_existing.sync_version + 1;

  update public.user_progress
     set lessons = coalesce(p_lessons, '{}'::jsonb),
         resources = coalesce(p_resources, '{}'::jsonb),
         exercises = coalesce(p_exercises, '{}'::jsonb),
         checklists = coalesce(p_checklists, '{}'::jsonb),
         theme = v_clean_theme,
         last_lesson_id = coalesce(p_last_lesson_id, ''),
         last_subject_id = coalesce(p_last_subject_id, ''),
         last_studied_kind = coalesce(p_last_studied_kind, ''),
         last_studied_at = p_last_studied_at,
         sync_version = v_next_version,
         tombstones = v_tombstones,
         last_client_mutation_id = v_clean_mutation_id,
         updated_at = now()
   where user_id = p_user_id;

  return jsonb_build_object(
    'ok', true,
    'conflict', false,
    'idempotent', false,
    'sync_version', v_next_version
  );
end;
$$;

revoke all on function public.sync_user_progress_cas(
  uuid, bigint, text, jsonb, jsonb, jsonb, jsonb, text, text, text, text, timestamptz, jsonb
) from public;
revoke all on function public.sync_user_progress_cas(
  uuid, bigint, text, jsonb, jsonb, jsonb, jsonb, text, text, text, text, timestamptz, jsonb
) from anon;
grant execute on function public.sync_user_progress_cas(
  uuid, bigint, text, jsonb, jsonb, jsonb, jsonb, text, text, text, text, timestamptz, jsonb
) to authenticated;

-- 3) Additive soft-delete tombstone & version columns on public.custom_roadmaps
alter table public.custom_roadmaps
  add column if not exists sync_version bigint not null default 1,
  add column if not exists deleted_at timestamptz null;

create index if not exists idx_custom_roadmaps_active
  on public.custom_roadmaps (user_id, kind, sort_order)
  where deleted_at is null;

-- Optional Manual Retention Maintenance (DO NOT run automatically):
-- After tombstones age beyond 90 days, an operator may purge soft-deleted rows manually:
--   delete from public.custom_roadmaps
--    where deleted_at is not null
--      and deleted_at < now() - interval '90 days';

notify pgrst, 'reload schema';
