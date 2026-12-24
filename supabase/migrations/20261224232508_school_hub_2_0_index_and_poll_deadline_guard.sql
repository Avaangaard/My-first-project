-- Index new foreign keys and enforce poll closing time in the database.
create index if not exists class_message_attachments_uploaded_by_idx on public.class_message_attachments(uploaded_by);
create index if not exists class_poll_votes_user_id_idx on public.class_poll_votes(user_id);
create index if not exists class_polls_created_by_idx on public.class_polls(created_by);
drop policy if exists "Users vote once in accessible polls" on public.class_poll_votes;
create policy "Users vote once in accessible polls" on public.class_poll_votes for insert to authenticated
with check (user_id=(select auth.uid()) and exists(
 select 1 from public.class_polls p join public.class_poll_options o on o.poll_id=p.id
 where p.id=class_poll_votes.poll_id and o.id=class_poll_votes.option_id
 and (p.closes_at is null or p.closes_at>now())
 and (private.can_access_class(p.group_id) or private.is_platform_creator())
 and (select private.is_app_user_active())
));
