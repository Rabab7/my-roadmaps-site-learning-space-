-- ============================================================================
-- Migration 002 (PROPOSED — DO NOT APPLY WITHOUT EXPLICIT OWNER APPROVAL)
-- Project: Rabab Tech — Learning Space
-- Scope:
--   1. Optional student profile avatar path metadata (public.profiles.avatar_path)
--   2. PRIVATE Supabase Storage bucket "avatars" (public = false) with strict
--      per-user folder RLS: avatars/{auth.uid()}/...
--   3. Cross-device "Last Studied" lesson tracking on public.user_progress
--
-- Pre-flight Inspection (run read-only BEFORE applying to inspect existing policies):
--   select id, name, public, file_size_limit, allowed_mime_types
--     from storage.buckets;
--   select policyname, cmd, roles, qual, with_check
--     from pg_policies
--    where schemaname = 'storage' and tablename = 'objects'
--    order by policyname;
--
-- Safety:
--   - Purely additive on public tables (ADD COLUMN IF NOT EXISTS).
--   - Bucket "avatars" is strictly PRIVATE (public = false).
--   - ZERO public or cross-user read policies; unauthenticated guests and other
--     students cannot view, list, or download another student's avatar.
--   - Does NOT drop or overwrite any unrelated Storage policies.
-- ============================================================================

-- 1) Add optional private avatar metadata to public.profiles (stores object path, never a public URL)
alter table public.profiles
  add column if not exists avatar_path text not null default '',
  add column if not exists avatar_updated_at timestamptz;

-- 2) Add cross-device last-studied tracking columns to public.user_progress
alter table public.user_progress
  add column if not exists last_lesson_id text not null default '',
  add column if not exists last_subject_id text not null default '',
  add column if not exists last_studied_kind text not null default '',
  add column if not exists last_studied_at timestamptz;

-- 3) Create dedicated PRIVATE Storage bucket for student avatars (max 2 MB, PNG/JPEG/WebP only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  false,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 2097152,
  allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

-- 4) Strict per-user Storage RLS policies for bucket 'avatars' ONLY.
--    Ensure no unauthenticated/public read policy exists for avatars, without touching unrelated policies.
drop policy if exists "Public read access for student avatars" on storage.objects;

drop policy if exists "Authenticated users can view own avatar" on storage.objects;
create policy "Authenticated users can view own avatar"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Authenticated users can upload own avatar" on storage.objects;
create policy "Authenticated users can upload own avatar"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Authenticated users can update own avatar" on storage.objects;
create policy "Authenticated users can update own avatar"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Authenticated users can delete own avatar" on storage.objects;
create policy "Authenticated users can delete own avatar"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

-- Reload PostgREST schema cache once applied
notify pgrst, 'reload schema';
