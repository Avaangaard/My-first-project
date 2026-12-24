-- School Hub 2.0 personal learning, class polls and private chat media.
create table if not exists public.personal_grade_entries (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 subject text not null check (char_length(btrim(subject)) between 1 and 80),
 grade text not null check (char_length(btrim(grade)) between 1 and 12),
 grade_date date not null default current_date,
 note text not null default '' check (char_length(note) <= 500),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists personal_grade_entries_user_date_idx on public.personal_grade_entries(user_id,grade_date desc);
alter table public.personal_grade_entries enable row level security;
drop policy if exists "Users manage own personal grades" on public.personal_grade_entries;
create policy "Users manage own personal grades" on public.personal_grade_entries for all to authenticated
using ((select auth.uid())=user_id and (select private.is_app_user_active()))
with check ((select auth.uid())=user_id and (select private.is_app_user_active()));

create table if not exists public.personal_study_sessions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 subject text not null default '' check (char_length(subject)<=80),
 duration_minutes smallint not null check (duration_minutes between 1 and 240),
 session_type text not null default 'focus' check (session_type in ('focus','break')),
 completed_at timestamptz not null default now(),
 created_at timestamptz not null default now()
);
create index if not exists personal_study_sessions_user_date_idx on public.personal_study_sessions(user_id,completed_at desc);
alter table public.personal_study_sessions enable row level security;
drop policy if exists "Users manage own study sessions" on public.personal_study_sessions;
create policy "Users manage own study sessions" on public.personal_study_sessions for all to authenticated
using ((select auth.uid())=user_id and (select private.is_app_user_active()))
with check ((select auth.uid())=user_id and (select private.is_app_user_active()));

create table if not exists public.personal_notes (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null check (char_length(btrim(title)) between 1 and 80),
 body text not null check (char_length(body) between 1 and 2000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists personal_notes_user_updated_idx on public.personal_notes(user_id,updated_at desc);
alter table public.personal_notes enable row level security;
drop policy if exists "Users manage own synced notes" on public.personal_notes;
create policy "Users manage own synced notes" on public.personal_notes for all to authenticated
using ((select auth.uid())=user_id and (select private.is_app_user_active()))
with check ((select auth.uid())=user_id and (select private.is_app_user_active()));

create table if not exists public.class_polls (
 id bigint generated always as identity primary key,
 group_id bigint not null references public.class_groups(id) on delete cascade,
 created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
 question text not null check (char_length(btrim(question)) between 1 and 180),
 closes_at timestamptz,
 created_at timestamptz not null default now()
);
create index if not exists class_polls_group_created_idx on public.class_polls(group_id,created_at desc);
alter table public.class_polls enable row level security;
drop policy if exists "Class members read polls" on public.class_polls;
create policy "Class members read polls" on public.class_polls for select to authenticated
using ((select private.is_app_user_active()) and (private.can_access_class(group_id) or private.is_platform_creator()));
drop policy if exists "Class members create polls" on public.class_polls;
create policy "Class members create polls" on public.class_polls for insert to authenticated
with check (created_by=(select auth.uid()) and (select private.is_app_user_active()) and (private.can_access_class(group_id) or private.is_platform_creator()));
drop policy if exists "Authors and class managers delete polls" on public.class_polls;
create policy "Authors and class managers delete polls" on public.class_polls for delete to authenticated
using ((select private.is_app_user_active()) and (private.can_access_class(group_id) or private.is_platform_creator()) and (created_by=(select auth.uid()) or private.can_manage_class(group_id) or private.is_platform_creator()));

create table if not exists public.class_poll_options (
 id bigint generated always as identity primary key,
 poll_id bigint not null references public.class_polls(id) on delete cascade,
 label text not null check (char_length(btrim(label)) between 1 and 100),
 sort_order smallint not null default 0
);
create index if not exists class_poll_options_poll_idx on public.class_poll_options(poll_id,sort_order);
alter table public.class_poll_options enable row level security;
drop policy if exists "Class members read poll options" on public.class_poll_options;
create policy "Class members read poll options" on public.class_poll_options for select to authenticated
using (exists(select 1 from public.class_polls p where p.id=poll_id and (private.can_access_class(p.group_id) or private.is_platform_creator()) and (select private.is_app_user_active())));
drop policy if exists "Poll authors add options" on public.class_poll_options;
create policy "Poll authors add options" on public.class_poll_options for insert to authenticated
with check (exists(select 1 from public.class_polls p where p.id=poll_id and p.created_by=(select auth.uid()) and (private.can_access_class(p.group_id) or private.is_platform_creator()) and (select private.is_app_user_active())));

create table if not exists public.class_poll_votes (
 id bigint generated always as identity primary key,
 poll_id bigint not null references public.class_polls(id) on delete cascade,
 option_id bigint not null references public.class_poll_options(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 constraint class_poll_votes_one_per_user unique(poll_id,user_id)
);
create index if not exists class_poll_votes_option_idx on public.class_poll_votes(option_id);
alter table public.class_poll_votes enable row level security;
drop policy if exists "Class members read poll votes" on public.class_poll_votes;
create policy "Class members read poll votes" on public.class_poll_votes for select to authenticated
using (exists(select 1 from public.class_polls p where p.id=poll_id and (private.can_access_class(p.group_id) or private.is_platform_creator()) and (select private.is_app_user_active())));
drop policy if exists "Users vote once in accessible polls" on public.class_poll_votes;
create policy "Users vote once in accessible polls" on public.class_poll_votes for insert to authenticated
with check (user_id=(select auth.uid()) and exists(
 select 1 from public.class_polls p join public.class_poll_options o on o.poll_id=p.id
 where p.id=class_poll_votes.poll_id and o.id=class_poll_votes.option_id
 and (private.can_access_class(p.group_id) or private.is_platform_creator()) and (select private.is_app_user_active())
));
drop policy if exists "Users remove own poll vote" on public.class_poll_votes;
create policy "Users remove own poll vote" on public.class_poll_votes for delete to authenticated
using (user_id=(select auth.uid()) and (select private.is_app_user_active()));

create table if not exists public.class_message_attachments (
 id bigint generated always as identity primary key,
 message_id bigint not null references public.class_messages(id) on delete cascade,
 group_id bigint not null references public.class_groups(id) on delete cascade,
 uploaded_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
 object_path text not null unique,
 file_name text not null check (char_length(file_name) between 1 and 180),
 mime_type text not null check (char_length(mime_type)<=120),
 size_bytes integer not null check (size_bytes between 1 and 15728640),
 created_at timestamptz not null default now()
);
create index if not exists class_message_attachments_message_idx on public.class_message_attachments(message_id);
create index if not exists class_message_attachments_group_idx on public.class_message_attachments(group_id);
alter table public.class_message_attachments enable row level security;
drop policy if exists "Class members read chat attachments" on public.class_message_attachments;
create policy "Class members read chat attachments" on public.class_message_attachments for select to authenticated
using ((select private.is_app_user_active()) and (private.can_access_class(group_id) or private.is_platform_creator()));
drop policy if exists "Members upload own chat attachments" on public.class_message_attachments;
create policy "Members upload own chat attachments" on public.class_message_attachments for insert to authenticated
with check (uploaded_by=(select auth.uid()) and (select private.is_app_user_active())
 and (private.can_access_class(group_id) or private.is_platform_creator())
 and exists(select 1 from public.class_messages m where m.id=class_message_attachments.message_id and m.group_id=class_message_attachments.group_id));
drop policy if exists "Owners remove chat attachments" on public.class_message_attachments;
create policy "Owners remove chat attachments" on public.class_message_attachments for delete to authenticated
using ((select private.is_app_user_active()) and (private.can_access_class(group_id) or private.is_platform_creator()) and (uploaded_by=(select auth.uid()) or private.can_manage_class(group_id) or private.is_platform_creator()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('class-chat-media','class-chat-media',false,15728640,array['image/jpeg','image/png','image/webp','application/pdf','text/plain','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','audio/webm','audio/mp4','audio/m4a','audio/aac','audio/ogg'])
on conflict(id) do update set public=false,file_size_limit=15728640,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Class members read chat media" on storage.objects;
create policy "Class members read chat media" on storage.objects for select to authenticated
using (bucket_id='class-chat-media' and (private.can_access_class(((storage.foldername(name))[1])::bigint) or private.is_platform_creator()) and (select private.is_app_user_active()));
drop policy if exists "Members upload own chat media" on storage.objects;
create policy "Members upload own chat media" on storage.objects for insert to authenticated
with check (bucket_id='class-chat-media' and (storage.foldername(name))[2]=(select auth.uid())::text and (private.can_access_class(((storage.foldername(name))[1])::bigint) or private.is_platform_creator()) and (select private.is_app_user_active()));
drop policy if exists "Owners delete own chat media" on storage.objects;
create policy "Owners delete own chat media" on storage.objects for delete to authenticated
using (bucket_id='class-chat-media' and (storage.foldername(name))[2]=(select auth.uid())::text and (private.can_access_class(((storage.foldername(name))[1])::bigint) or private.is_platform_creator()) and (select private.is_app_user_active()));
