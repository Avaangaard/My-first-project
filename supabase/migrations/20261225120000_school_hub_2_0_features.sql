-- School Hub 2.0 personal learning, class polls and private chat media.
-- See Supabase migration history for the applied migration names.
create table if not exists public.personal_grade_entries (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, subject text not null check (char_length(btrim(subject)) between 1 and 80), grade text not null check (char_length(btrim(grade)) between 1 and 12), grade_date date not null default current_date, note text not null default '' check (char_length(note) <= 500), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists personal_grade_entries_user_date_idx on public.personal_grade_entries(user_id, grade_date desc);
alter table public.personal_grade_entries enable row level security;
create policy "Users manage own personal grades" on public.personal_grade_entries for all to authenticated using ((select auth.uid()) = user_id and (select private.is_app_user_active())) with check ((select auth.uid()) = user_id and (select private.is_app_user_active()));
