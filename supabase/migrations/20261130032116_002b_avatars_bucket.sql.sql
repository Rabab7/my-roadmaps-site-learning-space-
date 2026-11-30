/*
# Private avatars storage bucket with per-user folder policies

1. Plain-English summary
   Creates a PRIVATE storage bucket named "avatars" for student profile
   pictures (max 2 MB, PNG/JPEG/WebP only) and adds strict per-user policies:
   each signed-in student can only view, upload, change, or delete files inside
   their own folder (avatars/{their user id}/...). Guests and other students
   cannot see anyone's avatar.

2. Storage
   - Bucket "avatars": public = false, file_size_limit = 2097152,
     allowed_mime_types = image/png, image/jpeg, image/webp.

3. Security
   - SELECT/INSERT/UPDATE/DELETE policies on storage.objects scoped to
     authenticated, restricted to the user's own top-level folder in the
     avatars bucket. Any pre-existing public read policy for avatars is removed.
*/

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

notify pgrst, 'reload schema';
