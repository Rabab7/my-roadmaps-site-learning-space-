/*
# Avatar metadata and last-studied tracking columns

1. Plain-English summary
   Adds profile-picture metadata to student profiles and cross-device
   "Last Studied" tracking columns to learning progress.

2. Modified Tables
   - `profiles`: adds avatar_path (storage object path, never a public URL,
     default '') and avatar_updated_at (nullable timestamp).
   - `user_progress`: adds last_lesson_id, last_subject_id,
     last_studied_kind (all text, default ''), last_studied_at (nullable).

3. Security
   - Purely additive columns; no policy or privilege changes.
*/

alter table public.profiles
  add column if not exists avatar_path text not null default '',
  add column if not exists avatar_updated_at timestamptz;

alter table public.user_progress
  add column if not exists last_lesson_id text not null default '',
  add column if not exists last_subject_id text not null default '',
  add column if not exists last_studied_kind text not null default '',
  add column if not exists last_studied_at timestamptz;

notify pgrst, 'reload schema';
