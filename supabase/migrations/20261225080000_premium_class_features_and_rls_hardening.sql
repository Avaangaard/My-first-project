-- Premium School Hub: tenant isolation, homework, per-user completion and chat reactions.
-- Apply once to the linked Supabase project.
do $$
declare p record;
begin
  for p in select tablename from pg_policies where schemaname='public' and policyname='app_access_required'
  loop execute format('drop policy if exists app_access_required on public.%I',p.tablename); end loop;
end $$;

drop policy if exists "Users view own class creation requests" on public.class_creation_requests;
create policy "Users view own class creation requests" on public.class_creation_requests for select to authenticated
using (((select auth.uid())=user_id or public.is_app_admin()) and (select private.is_app_user_active()));
drop policy if exists "Global admin can view all classes" on public.class_groups;
create policy "Global admin can view all classes" on public.class_groups for select to authenticated
using (public.is_app_admin() and (select private.is_app_user_active()));
drop policy if exists "Users and global admin view requests" on public.class_join_requests;
create policy "Users and global admin view requests" on public.class_join_requests for select to authenticated
using (((select auth.uid())=user_id or public.is_app_admin()) and (select private.is_app_user_active()));
drop policy if exists "Global admin can view all class members" on public.class_members;
create policy "Global admin can view all class members" on public.class_members for select to authenticated
using (public.is_app_admin() and (select private.is_app_user_active()));
drop policy if exists "Members view their class members" on public.class_members;
create policy "Members view their class members" on public.class_members for select to authenticated
using (private.can_access_class(group_id) and (select private.is_app_user_active()));
drop policy if exists "Users view own membership" on public.class_members;
create policy "Users view own membership" on public.class_members for select to authenticated
using (((select auth.uid())=user_id) and (select private.is_app_user_active()));
drop policy if exists "Authors owners admins or moderators delete messages" on public.class_messages;
create policy "Authors owners admins or moderators delete messages" on public.class_messages for delete to authenticated
using ((((select auth.uid())=sender_id) or private.can_manage_class(group_id) or private.is_platform_moderator()) and (select private.is_app_user_active()));
drop policy if exists "Class members read messages" on public.class_messages;
create policy "Class members read messages" on public.class_messages for select to authenticated
using ((private.can_access_class(group_id) or private.is_platform_creator()) and (select private.is_app_user_active()));
drop policy if exists "Class members send messages" on public.class_messages;
create policy "Class members send messages" on public.class_messages for insert to authenticated
with check (sender_id=(select auth.uid()) and (private.can_access_class(group_id) or private.is_platform_creator()) and (select private.is_app_user_active()));
drop policy if exists "Users mark own notifications read" on public.class_notifications;
create policy "Users mark own notifications read" on public.class_notifications for update to authenticated
using (((select auth.uid())=user_id) and (select private.is_app_user_active()))
with check (((select auth.uid())=user_id) and (select private.is_app_user_active()));
drop policy if exists "Users read own class notifications" on public.class_notifications;
create policy "Users read own class notifications" on public.class_notifications for select to authenticated
using (((select auth.uid())=user_id) and (select private.is_app_user_active()));
drop policy if exists "Users read own activity history" on public.user_activity_history;
create policy "Users read own activity history" on public.user_activity_history for select to authenticated
using (((select auth.uid())=user_id) and (select private.is_app_user_active()));
drop policy if exists "Users manage their own calendar events" on public.user_calendar_events;
create policy "Users manage their own calendar events" on public.user_calendar_events for all to authenticated
using (((select auth.uid())=user_id) and (select private.is_app_user_active()))
with check (((select auth.uid())=user_id) and (select private.is_app_user_active()));
drop policy if exists "Classmates can view profiles" on public.user_profiles;
create policy "Classmates can view profiles" on public.user_profiles for select to authenticated
using (private.can_view_classmate(user_id) and (select private.is_app_user_active()));
drop policy if exists "Users manage their own profile" on public.user_profiles;
create policy "Users manage their own profile" on public.user_profiles for all to authenticated
using (((select auth.uid())=user_id) and (select private.is_app_user_active()))
with check (((select auth.uid())=user_id) and (select private.is_app_user_active()));
drop policy if exists "Users manage their own lessons" on public.user_schedule_entries;
create policy "Users manage their own lessons" on public.user_schedule_entries for all to authenticated
using (((select auth.uid())=user_id) and (select private.is_app_user_active()))
with check (((select auth.uid())=user_id) and (select private.is_app_user_active()));

create table public.class_homework (
 id bigint generated always as identity primary key,
 group_id bigint not null references public.class_groups(id) on delete cascade,
 created_by uuid not null references auth.users(id) on delete cascade,
 subject text not null default '',
 title text not null check (char_length(btrim(title)) between 1 and 160),
 description text not null default '' check (char_length(description)<=3000),
 due_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index class_homework_group_due_idx on public.class_homework(group_id,due_at,created_at desc);
alter table public.class_homework enable row level security;
create policy "Class members read homework" on public.class_homework for select to authenticated
using ((select private.is_app_user_active()) and (private.can_access_class(group_id) or private.is_platform_creator()));
create policy "Class members create homework" on public.class_homework for insert to authenticated
with check (created_by=(select auth.uid()) and (select private.is_app_user_active()) and (private.can_access_class(group_id) or private.is_platform_creator()));
create policy "Authors and class managers update homework" on public.class_homework for update to authenticated
using ((select private.is_app_user_active()) and (created_by=(select auth.uid()) or private.can_manage_class(group_id) or private.is_platform_creator()))
with check ((select private.is_app_user_active()) and (created_by=(select auth.uid()) or private.can_manage_class(group_id) or private.is_platform_creator()));
create policy "Authors and class managers delete homework" on public.class_homework for delete to authenticated
using ((select private.is_app_user_active()) and (created_by=(select auth.uid()) or private.can_manage_class(group_id) or private.is_platform_creator()));

create table public.class_homework_completions (
 id bigint generated always as identity primary key,
 homework_id bigint not null references public.class_homework(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 completed_at timestamptz not null default now(),
 unique(homework_id,user_id)
);
create index class_homework_completions_user_idx on public.class_homework_completions(user_id,homework_id);
alter table public.class_homework_completions enable row level security;
create policy "Users read their own homework completion" on public.class_homework_completions for select to authenticated
using (user_id=(select auth.uid()) and (select private.is_app_user_active()) and exists(select 1 from public.class_homework h where h.id=homework_id and (private.can_access_class(h.group_id) or private.is_platform_creator())));
create policy "Users mark their own homework complete" on public.class_homework_completions for insert to authenticated
with check (user_id=(select auth.uid()) and (select private.is_app_user_active()) and exists(select 1 from public.class_homework h where h.id=homework_id and (private.can_access_class(h.group_id) or private.is_platform_creator())));
create policy "Users update their own homework completion" on public.class_homework_completions for update to authenticated
using (user_id=(select auth.uid()) and (select private.is_app_user_active()))
with check (user_id=(select auth.uid()) and (select private.is_app_user_active()));
create policy "Users remove their own homework completion" on public.class_homework_completions for delete to authenticated
using (user_id=(select auth.uid()) and (select private.is_app_user_active()));

alter table public.class_messages add constraint class_messages_id_group_unique unique(id,group_id);
alter table public.class_messages add column reply_to_id bigint;
alter table public.class_messages add constraint class_messages_reply_same_group_fk foreign key(reply_to_id,group_id)
references public.class_messages(id,group_id) on delete cascade;
create index class_messages_group_created_idx on public.class_messages(group_id,created_at desc);
create index class_messages_reply_to_idx on public.class_messages(reply_to_id);

create table public.class_message_reactions (
 id bigint generated always as identity primary key,
 message_id bigint not null references public.class_messages(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 reaction text not null check(reaction in ('👍','❤️','😂','👏')),
 created_at timestamptz not null default now(),
 unique(message_id,user_id,reaction)
);
create index class_message_reactions_message_idx on public.class_message_reactions(message_id);
alter table public.class_message_reactions enable row level security;
create policy "Class members read message reactions" on public.class_message_reactions for select to authenticated
using ((select private.is_app_user_active()) and exists(select 1 from public.class_messages m where m.id=message_id and (private.can_access_class(m.group_id) or private.is_platform_creator())));
create policy "Users add their own message reactions" on public.class_message_reactions for insert to authenticated
with check (user_id=(select auth.uid()) and (select private.is_app_user_active()) and exists(select 1 from public.class_messages m where m.id=message_id and (private.can_access_class(m.group_id) or private.is_platform_creator())));
create policy "Users remove their own message reactions" on public.class_message_reactions for delete to authenticated
using (user_id=(select auth.uid()) and (select private.is_app_user_active()) and exists(select 1 from public.class_messages m where m.id=message_id and (private.can_access_class(m.group_id) or private.is_platform_creator())));

grant select,insert,update,delete on public.class_homework,public.class_homework_completions,public.class_message_reactions to authenticated;
grant usage,select on all sequences in schema public to authenticated;
revoke all on public.class_homework,public.class_homework_completions,public.class_message_reactions from anon;

create or replace function private.notify_new_homework() returns trigger language plpgsql security definer set search_path=''
as $$
begin
 insert into public.class_notifications(user_id,group_id,title,body,notification_type)
 select m.user_id,new.group_id,'Новое домашнее задание',
 left(coalesce(nullif(new.subject,''),'Задание')||': '||new.title,500),'homework'
 from public.class_members m where m.group_id=new.group_id and m.user_id<>new.created_by;
 return new;
end;
$$;
revoke all on function private.notify_new_homework() from public,anon,authenticated;
create trigger class_homework_notify_members after insert on public.class_homework
for each row execute function private.notify_new_homework();
