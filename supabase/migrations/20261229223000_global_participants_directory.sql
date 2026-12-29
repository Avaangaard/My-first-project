-- Global, privacy-preserving directory for the Participants section.
-- Exposes only public profile display fields to authenticated active app users.
create or replace function public.list_app_users()
returns table(user_id uuid, display_name text, class_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id, coalesce(nullif(btrim(p.display_name), ''), 'Пользователь')::text,
         nullif(btrim(p.class_name), '')::text
  from public.user_profiles p
  where (select auth.uid()) is not null
    and (select private.is_app_user_active())
  order by lower(coalesce(nullif(btrim(p.display_name), ''), 'Пользователь')), p.user_id;
$$;

revoke all on function public.list_app_users() from public, anon;
grant execute on function public.list_app_users() to authenticated;
