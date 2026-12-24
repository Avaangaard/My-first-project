drop policy if exists "Authors and class managers update homework" on public.class_homework;
create policy "Authors and class managers update homework" on public.class_homework
for update to authenticated
using (
  (select private.is_app_user_active())
  and (private.can_access_class(group_id) or private.is_platform_creator())
  and (created_by=(select auth.uid()) or private.can_manage_class(group_id) or private.is_platform_creator())
)
with check (
  (select private.is_app_user_active())
  and (private.can_access_class(group_id) or private.is_platform_creator())
  and (created_by=(select auth.uid()) or private.can_manage_class(group_id) or private.is_platform_creator())
);
drop policy if exists "Authors and class managers delete homework" on public.class_homework;
create policy "Authors and class managers delete homework" on public.class_homework
for delete to authenticated
using (
  (select private.is_app_user_active())
  and (private.can_access_class(group_id) or private.is_platform_creator())
  and (created_by=(select auth.uid()) or private.can_manage_class(group_id) or private.is_platform_creator())
);