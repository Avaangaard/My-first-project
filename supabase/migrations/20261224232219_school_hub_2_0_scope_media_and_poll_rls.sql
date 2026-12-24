-- Tighten poll voting and attachment-to-message scope.
drop policy if exists "Members upload own chat attachments" on public.class_message_attachments;
create policy "Members upload own chat attachments" on public.class_message_attachments for insert to authenticated
with check (
 uploaded_by=(select auth.uid())
 and (select private.is_app_user_active())
 and (private.can_access_class(group_id) or private.is_platform_creator())
 and exists(select 1 from public.class_messages m where m.id=class_message_attachments.message_id and m.group_id=class_message_attachments.group_id)
);
drop policy if exists "Users vote once in accessible polls" on public.class_poll_votes;
create policy "Users vote once in accessible polls" on public.class_poll_votes for insert to authenticated
with check (
 user_id=(select auth.uid())
 and exists(select 1 from public.class_polls p join public.class_poll_options o on o.poll_id=p.id
 where p.id=class_poll_votes.poll_id and o.id=class_poll_votes.option_id
 and (private.can_access_class(p.group_id) or private.is_platform_creator())
 and (select private.is_app_user_active()))
);
