-- Follow-up: class owners can review their own class join requests; keep trigger-only functions private.
drop policy if exists "Users and global admin view requests" on public.class_join_requests;
create policy "Users and class managers view requests" on public.class_join_requests for select to authenticated
using (((select auth.uid())=user_id or public.is_app_admin() or private.can_manage_class(group_id)) and (select private.is_app_user_active()));
create index if not exists class_homework_created_by_idx on public.class_homework(created_by);
create index if not exists class_message_reactions_user_idx on public.class_message_reactions(user_id);
create index if not exists class_messages_reply_group_idx on public.class_messages(reply_to_id,group_id);
drop policy if exists "Users update their own homework completion" on public.class_homework_completions;
create policy "Users update their own homework completion" on public.class_homework_completions for update to authenticated
using (user_id=(select auth.uid()) and (select private.is_app_user_active()) and exists(select 1 from public.class_homework h where h.id=homework_id and (private.can_access_class(h.group_id) or private.is_platform_creator())))
with check (user_id=(select auth.uid()) and (select private.is_app_user_active()) and exists(select 1 from public.class_homework h where h.id=homework_id and (private.can_access_class(h.group_id) or private.is_platform_creator())));
alter function public.notify_class_on_message() set schema private;
alter function public.notify_class_on_schedule_change() set schema private;
alter function public.capture_user_activity_history() set schema private;
