/*
# Progress sync versioning, tombstones, and soft deletes

1. Plain-English summary
   Makes saving student progress safe when the same account is used from
   multiple devices: saves are versioned so a stale device cannot silently
   overwrite newer progress, and unchecked items or deleted resources leave
   "tombstone" records so removals sync everywhere. Custom roadmaps gain a
   soft-delete column so deleted roadmaps can be purged later by an operator.

2. Modified Tables
   - `user_progress`: adds sync_version (version counter, default 1),
     tombstones (jsonb of removal records, default empty sets), and
     last_client_mutation_id (idempotency key for retried saves).
   - `custom_roadmaps`: adds sync_version (default 1) and deleted_at (nullable
     soft-delete timestamp) plus a partial index for active rows.

3. New Functions
   - sync_user_progress_cas(...): SECURITY INVOKER RPC, empty search_path,
     requires the signed-in user to match p_user_id. Performs an atomic
     compare-and-swap save: creates the row on first save, returns an
     idempotent result for retried mutation ids, reports a conflict with the
     server row when versions mismatch, otherwise bumps the version and saves.

4. Security
   - The RPC is executable by authenticated only (revoked from public/anon).
   - RLS on user_progress/custom_roadmaps (already owner-scoped) still governs
     all direct table access.
*/

alter table public.user_progress
  add column if not exists sync_version bigint not null default 1,
  add column if not exists tombstones jsonb not null default '{"lessons":{},"resources":{},"exercises":{},"checklists":{},"customResources":{}}'::jsonb,
  add column if not exists last_client_mutation_id text not null default '';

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

  if v_clean_mutation_id <> '' and v_existing.last_client_mutation_id = v_clean_mutation_id then
    return jsonb_build_object(
      'ok', true,
      'conflict', false,
      'idempotent', true,
      'sync_version', v_existing.sync_version
    );
  end if;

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

alter table public.custom_roadmaps
  add column if not exists sync_version bigint not null default 1,
  add column if not exists deleted_at timestamptz null;

create index if not exists idx_custom_roadmaps_active
  on public.custom_roadmaps (user_id, kind, sort_order)
  where deleted_at is null;

notify pgrst, 'reload schema';
