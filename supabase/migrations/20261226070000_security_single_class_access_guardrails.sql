-- School Hub: one class per ordinary account, no member-level management privileges,
-- audited security signals, and creator-controlled temporary suspensions.

alter table private.platform_user_access add column if not exists blocked_until timestamptz;

create table if not exists private.platform_security_events (
 id bigint generated always as identity primary key,
 actor_user_id uuid,
 subject_user_id uuid,
 event_type text not null,
 severity text not null default 'info' check(severity in ('info','warning','high','critical')),
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(),
 resolved_at timestamptz,
 resolved_by uuid
);
create index if not exists platform_security_events_created_idx on private.platform_security_events(created_at desc);
create index if not exists platform_security_events_subject_idx on private.platform_security_events(subject_user_id,created_at desc);
alter table private.platform_security_events enable row level security;
revoke all on private.platform_security_events from anon,authenticated,public;

create or replace function private.log_security_event(p_actor_user_id uuid,p_subject_user_id uuid,p_event_type text,p_severity text,p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path=''
as $$
 insert into private.platform_security_events(actor_user_id,subject_user_id,event_type,severity,details)
 values(coalesce(p_actor_user_id,auth.uid()),p_subject_user_id,left(coalesce(p_event_type,'unknown'),80),
 case when p_severity in ('info','warning','high','critical') then p_severity else 'warning' end,coalesce(p_details,'{}'::jsonb));
$$;
revoke all on function private.log_security_event(uuid,uuid,text,text,jsonb) from public,anon,authenticated;

create or replace function private.is_app_user_active()
returns boolean language sql stable security definer set search_path=''
as $$
 select auth.uid() is not null and (
  auth.uid()='74aceade-0c98-428a-a4b3-aeadc0dcd7d5'::uuid
  or not exists(select 1 from private.platform_user_access a where a.user_id=auth.uid()
    and a.is_blocked=true and (a.blocked_until is null or a.blocked_until>now()))
 );
$$;

create unique index if not exists class_members_one_class_per_user_idx
 on public.class_members(user_id)
 where user_id<>'74aceade-0c98-428a-a4b3-aeadc0dcd7d5'::uuid;
create unique index if not exists class_creation_requests_one_pending_per_user_idx
 on public.class_creation_requests(user_id) where status='pending';

create or replace function public.request_to_join_class(p_code text)
returns text language plpgsql security definer set search_path=''
as $$
declare v_group_id bigint; v_uid uuid:=auth.uid(); v_name text; v_attempts integer;
begin
 if v_uid is null then raise exception 'Требуется вход в аккаунт'; end if;
 if not private.is_app_user_active() then raise exception 'Доступ к приложению временно ограничен'; end if;
 select id into v_group_id from public.class_groups where join_code_hash=md5(upper(trim(coalesce(p_code,'')))) limit 1;
 if length(trim(coalesce(p_code,'')))<5 or v_group_id is null then
  perform private.log_security_event(v_uid,v_uid,'invalid_invite_code','warning',jsonb_build_object('source','class_join','code_length',length(trim(coalesce(p_code,'')))));
  select count(*) into v_attempts from private.platform_security_events where actor_user_id=v_uid and event_type='invalid_invite_code' and created_at>now()-interval '15 minutes';
  if v_attempts>=8 and v_uid<>'74aceade-0c98-428a-a4b3-aeadc0dcd7d5'::uuid then
   insert into private.platform_user_access(user_id,is_blocked,blocked_at,blocked_by,reason,blocked_until)
   values(v_uid,true,now(),null,'Автоматическая временная блокировка: много неверных кодов приглашения',now()+interval '15 minutes')
   on conflict(user_id) do update set is_blocked=true,blocked_at=now(),blocked_by=null,reason='Автоматическая временная блокировка: много неверных кодов приглашения',blocked_until=now()+interval '15 minutes'
   where private.platform_user_access.is_blocked=false or private.platform_user_access.blocked_until is not null;
   perform private.log_security_event(v_uid,v_uid,'automatic_temporary_suspension','critical',jsonb_build_object('reason','repeated_invalid_invites','attempts_15m',v_attempts,'minutes',15));
   return 'temporarily_suspended';
  end if;
  return 'invalid_code';
 end if;
 if exists(select 1 from public.class_members where user_id=v_uid and group_id=v_group_id) then return 'already_member'; end if;
 if exists(select 1 from public.class_members where user_id=v_uid) then
  perform private.log_security_event(v_uid,v_uid,'second_class_join_attempt','high',jsonb_build_object('requested_group_id',v_group_id));
  return 'already_in_class';
 end if;
 if exists(select 1 from public.class_creation_requests where user_id=v_uid and status='pending') then return 'pending_creation'; end if;
 if exists(select 1 from public.class_join_requests where user_id=v_uid and status='pending' and group_id<>v_group_id) then
  perform private.log_security_event(v_uid,v_uid,'multiple_class_join_requests','warning',jsonb_build_object('requested_group_id',v_group_id));
  return 'pending_other_class';
 end if;
 if exists(select 1 from public.class_join_requests where user_id=v_uid and group_id=v_group_id and status='pending') then return 'pending'; end if;
 select coalesce(display_name,'Участник') into v_name from public.user_profiles where user_id=v_uid;
 insert into public.class_join_requests(group_id,user_id,display_name,status) values(v_group_id,v_uid,coalesce(v_name,'Участник'),'pending')
 on conflict(group_id,user_id) do update set status='pending',created_at=now(),reviewed_at=null;
 perform private.log_security_event(v_uid,v_uid,'class_join_requested','info',jsonb_build_object('group_id',v_group_id));
 return 'pending';
end;
$$;
revoke all on function public.request_to_join_class(text) from public,anon;
grant execute on function public.request_to_join_class(text) to authenticated;

create or replace function public.request_class_creation(p_class_name text)
returns text language plpgsql security definer set search_path=''
as $$
declare v_name text:=trim(coalesce(p_class_name,'')); v_uid uuid:=auth.uid(); v_display text;
begin
 if v_uid is null then raise exception 'Требуется войти в аккаунт'; end if;
 if not private.is_app_user_active() then raise exception 'Доступ к приложению временно ограничен'; end if;
 if public.is_app_admin() then raise exception 'Администратор платформы создаёт классы через центр управления'; end if;
 if v_name='' or length(v_name)>40 then raise exception 'Название класса должно содержать от 1 до 40 символов'; end if;
 if exists(select 1 from public.class_members where user_id=v_uid)
    or exists(select 1 from public.class_creation_requests where user_id=v_uid and (status='approved' or created_group_id is not null)) then
  perform private.log_security_event(v_uid,v_uid,'class_creation_limit_attempt','warning',jsonb_build_object('requested_class_name',v_name));
  return 'already_has_class';
 end if;
 if exists(select 1 from public.class_join_requests where user_id=v_uid and status='pending') then return 'pending_join'; end if;
 if exists(select 1 from public.class_creation_requests where user_id=v_uid and status='pending') then return 'pending'; end if;
 select coalesce(display_name,'Участник') into v_display from public.user_profiles where user_id=v_uid;
 begin
  insert into public.class_creation_requests(user_id,display_name,requested_class_name,status,created_at,reviewed_at,created_group_id)
  values(v_uid,coalesce(v_display,'Участник'),v_name,'pending',now(),null,null)
  on conflict(user_id,requested_class_name) do update set display_name=excluded.display_name,status='pending',created_at=now(),reviewed_at=null,created_group_id=null;
 exception when unique_violation then return 'pending';
 end;
 perform private.log_security_event(v_uid,v_uid,'class_creation_requested','info',jsonb_build_object('requested_class_name',v_name));
 return 'pending';
end;
$$;
revoke all on function public.request_class_creation(text) from public,anon;
grant execute on function public.request_class_creation(text) to authenticated;

create or replace function public.review_class_join_request(p_request_id bigint,p_approve boolean)
returns text language plpgsql security definer set search_path=''
as $$
declare v_group_id bigint; v_user_id uuid;
begin
 if not public.is_app_admin() then raise exception 'Недостаточно прав'; end if;
 select group_id,user_id into v_group_id,v_user_id from public.class_join_requests where id=p_request_id and status='pending' for update;
 if v_group_id is null then raise exception 'Заявка не найдена'; end if;
 if p_approve and exists(select 1 from public.class_members where user_id=v_user_id) then
  update public.class_join_requests set status='rejected',reviewed_at=now() where id=p_request_id;
  perform private.log_security_event(auth.uid(),v_user_id,'join_approval_blocked_single_class_rule','warning',jsonb_build_object('requested_group_id',v_group_id));
  return 'already_in_class';
 end if;
 if p_approve then
  insert into public.class_members(group_id,user_id,member_role) values(v_group_id,v_user_id,'member');
  update public.class_join_requests set status='approved',reviewed_at=now() where id=p_request_id;
  perform private.log_security_event(auth.uid(),v_user_id,'class_join_approved','info',jsonb_build_object('group_id',v_group_id,'member_role','member'));
  return 'approved';
 else
  update public.class_join_requests set status='rejected',reviewed_at=now() where id=p_request_id;
  perform private.log_security_event(auth.uid(),v_user_id,'class_join_rejected','info',jsonb_build_object('group_id',v_group_id));
  return 'rejected';
 end if;
end;
$$;
revoke all on function public.review_class_join_request(bigint,boolean) from public,anon;
grant execute on function public.review_class_join_request(bigint,boolean) to authenticated;

create or replace function public.review_class_creation_request(p_request_id bigint,p_approve boolean)
returns text language plpgsql security definer set search_path=''
as $$
declare r public.class_creation_requests%rowtype; v_group_id bigint;
begin
 if not public.is_app_admin() then raise exception 'Только главный администратор может рассматривать заявки'; end if;
 select * into r from public.class_creation_requests where id=p_request_id and status='pending' for update;
 if not found then raise exception 'Заявка не найдена или уже рассмотрена'; end if;
 if p_approve and exists(select 1 from public.class_members where user_id=r.user_id) then
  update public.class_creation_requests set status='rejected',reviewed_at=now() where id=p_request_id;
  perform private.log_security_event(auth.uid(),r.user_id,'class_creation_approval_blocked_single_class_rule','warning',jsonb_build_object('requested_class_name',r.requested_class_name));
  return 'already_has_class';
 end if;
 if p_approve then
  insert into public.class_groups(class_name,owner_user_id) values(r.requested_class_name,auth.uid()) returning id into v_group_id;
  insert into public.class_members(group_id,user_id,member_role) values(v_group_id,r.user_id,'member');
  update public.user_profiles set class_name=r.requested_class_name,schedule_mode='personal',updated_at=now() where user_id=r.user_id;
  update public.class_creation_requests set status='approved',reviewed_at=now(),created_group_id=v_group_id where id=p_request_id;
  perform private.log_security_event(auth.uid(),r.user_id,'class_created_for_user','info',jsonb_build_object('group_id',v_group_id,'class_name',r.requested_class_name,'member_role','member'));
  return 'approved';
 else
  update public.class_creation_requests set status='rejected',reviewed_at=now() where id=p_request_id;
  perform private.log_security_event(auth.uid(),r.user_id,'class_creation_rejected','info',jsonb_build_object('requested_class_name',r.requested_class_name));
  return 'rejected';
 end if;
end;
$$;
revoke all on function public.review_class_creation_request(bigint,boolean) from public,anon;
grant execute on function public.review_class_creation_request(bigint,boolean) to authenticated;

create or replace function public.admin_set_user_access(p_user_id uuid,p_blocked boolean,p_reason text default null)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is distinct from '74aceade-0c98-428a-a4b3-aeadc0dcd7d5'::uuid then raise exception 'Только создатель платформы может управлять доступом пользователей'; end if;
 if p_user_id is null or p_user_id='74aceade-0c98-428a-a4b3-aeadc0dcd7d5'::uuid or p_user_id=auth.uid() then raise exception 'Нельзя отключить этот аккаунт'; end if;
 if not exists(select 1 from auth.users where id=p_user_id) then raise exception 'Пользователь не найден'; end if;
 if p_blocked then
  insert into private.platform_user_access(user_id,is_blocked,blocked_at,blocked_by,reason,blocked_until)
  values(p_user_id,true,now(),auth.uid(),left(coalesce(p_reason,''),300),null)
  on conflict(user_id) do update set is_blocked=true,blocked_at=now(),blocked_by=auth.uid(),reason=left(coalesce(p_reason,''),300),blocked_until=null;
 else
  delete from private.platform_user_access where user_id=p_user_id;
 end if;
 perform private.log_security_event(auth.uid(),p_user_id,case when p_blocked then 'permanent_access_block' else 'access_restored' end,case when p_blocked then 'high' else 'info' end,jsonb_build_object('reason',left(coalesce(p_reason,''),300)));
 return true;
end;
$$;
revoke all on function public.admin_set_user_access(uuid,boolean,text) from public,anon;
grant execute on function public.admin_set_user_access(uuid,boolean,text) to authenticated;

create or replace function public.admin_list_platform_users()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare v_result jsonb;
begin
 if not public.is_app_admin() then raise exception 'Недостаточно прав'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'user_id',u.id,'email',u.email,'display_name',coalesce(p.display_name,'Пользователь'),
  'class_name',p.class_name,'class_membership',cm.class_name,'created_at',u.created_at,
  'last_sign_in_at',u.last_sign_in_at,'email_confirmed',u.email_confirmed_at is not null,
  'is_blocked',coalesce(a.is_blocked and (a.blocked_until is null or a.blocked_until>now()),false),
  'blocked_at',a.blocked_at,'blocked_until',a.blocked_until,'blocked_reason',a.reason,
  'role',case when u.id='74aceade-0c98-428a-a4b3-aeadc0dcd7d5'::uuid then 'creator'
    when exists(select 1 from public.app_admins x where x.user_id=u.id) then 'admin'
    when exists(select 1 from private.platform_moderators m where m.user_id=u.id) then 'moderator' else 'user' end
 ) order by case when u.id='74aceade-0c98-428a-a4b3-aeadc0dcd7d5'::uuid then 0
  when exists(select 1 from public.app_admins x where x.user_id=u.id) then 1
  when exists(select 1 from private.platform_moderators m where m.user_id=u.id) then 2 else 3 end,u.created_at),'[]'::jsonb)
 into v_result
 from auth.users u left join public.user_profiles p on p.user_id=u.id
 left join private.platform_user_access a on a.user_id=u.id
 left join lateral(select g.class_name from public.class_members m join public.class_groups g on g.id=m.group_id where m.user_id=u.id order by g.class_name limit 1) cm on true;
 return v_result;
end;
$$;
revoke all on function public.admin_list_platform_users() from public,anon;
grant execute on function public.admin_list_platform_users() to authenticated;

create or replace function public.admin_list_security_events(p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare v_result jsonb;
begin
 if not private.is_platform_creator() then raise exception 'Только создатель платформы может просматривать события безопасности'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',e.id,'actor_user_id',e.actor_user_id,'subject_user_id',e.subject_user_id,
  'event_type',e.event_type,'severity',e.severity,'details',e.details,'created_at',e.created_at,
  'subject_name',coalesce(p.display_name,'Пользователь'),'email',u.email,
  'blocked_until',a.blocked_until,'is_blocked',coalesce(a.is_blocked and (a.blocked_until is null or a.blocked_until>now()),false)
 ) order by e.created_at desc),'[]'::jsonb) into v_result
 from (select * from private.platform_security_events order by created_at desc limit greatest(1,least(coalesce(p_limit,100),200))) e
 left join public.user_profiles p on p.user_id=e.subject_user_id
 left join auth.users u on u.id=e.subject_user_id
 left join private.platform_user_access a on a.user_id=e.subject_user_id;
 return v_result;
end;
$$;
revoke all on function public.admin_list_security_events(integer) from public,anon;
grant execute on function public.admin_list_security_events(integer) to authenticated;

create or replace function public.admin_suspend_user(p_user_id uuid,p_minutes integer,p_reason text default null)
returns timestamptz language plpgsql security definer set search_path=''
as $$
declare v_until timestamptz;
begin
 if not private.is_platform_creator() then raise exception 'Только создатель платформы может временно ограничивать доступ'; end if;
 if p_user_id is null or p_user_id=auth.uid() or p_user_id='74aceade-0c98-428a-a4b3-aeadc0dcd7d5'::uuid then raise exception 'Нельзя ограничить этот аккаунт'; end if;
 if p_minutes is null or p_minutes<5 or p_minutes>10080 then raise exception 'Срок должен быть от 5 минут до 7 дней'; end if;
 if not exists(select 1 from auth.users where id=p_user_id) then raise exception 'Пользователь не найден'; end if;
 if exists(select 1 from private.platform_user_access where user_id=p_user_id and is_blocked=true and blocked_until is null) then raise exception 'У пользователя уже установлена постоянная блокировка'; end if;
 v_until:=now()+make_interval(mins=>p_minutes);
 insert into private.platform_user_access(user_id,is_blocked,blocked_at,blocked_by,reason,blocked_until)
 values(p_user_id,true,now(),auth.uid(),left(coalesce(p_reason,'Временное ограничение по сигналу безопасности'),300),v_until)
 on conflict(user_id) do update set is_blocked=true,blocked_at=now(),blocked_by=auth.uid(),reason=left(coalesce(p_reason,'Временное ограничение по сигналу безопасности'),300),blocked_until=excluded.blocked_until;
 perform private.log_security_event(auth.uid(),p_user_id,'temporary_suspension','high',jsonb_build_object('minutes',p_minutes,'blocked_until',v_until,'reason',left(coalesce(p_reason,''),300)));
 return v_until;
end;
$$;
revoke all on function public.admin_suspend_user(uuid,integer,text) from public,anon;
grant execute on function public.admin_suspend_user(uuid,integer,text) to authenticated;

create or replace function public.admin_lift_user_suspension(p_user_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 if not private.is_platform_creator() then raise exception 'Только создатель платформы может снимать временные ограничения'; end if;
 if p_user_id is null or p_user_id=auth.uid() then raise exception 'Некорректный пользователь'; end if;
 update private.platform_user_access set is_blocked=false,blocked_at=null,blocked_by=null,reason=null,blocked_until=null
 where user_id=p_user_id and is_blocked=true and blocked_until is not null;
 if not found then raise exception 'Активная временная блокировка не найдена'; end if;
 perform private.log_security_event(auth.uid(),p_user_id,'temporary_suspension_lifted','info','{}'::jsonb);
 return true;
end;
$$;
revoke all on function public.admin_lift_user_suspension(uuid) from public,anon;
grant execute on function public.admin_lift_user_suspension(uuid) to authenticated;

do $$
declare r record;
begin
 for r in select n.nspname,c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname in ('public','private') and c.relkind='r' and c.relrowsecurity
 loop
  execute format('drop policy if exists school_hub_active_account_guard on %I.%I',r.nspname,r.relname);
  execute format('create policy school_hub_active_account_guard on %I.%I as restrictive for all to authenticated using ((select private.is_app_user_active())) with check ((select private.is_app_user_active()))',r.nspname,r.relname);
 end loop;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='storage' and c.relname='objects' and c.relrowsecurity) then
  execute 'drop policy if exists school_hub_active_account_guard on storage.objects';
  execute 'create policy school_hub_active_account_guard on storage.objects as restrictive for all to authenticated using ((select private.is_app_user_active())) with check ((select private.is_app_user_active()))';
 end if;
end;
$$;
notify pgrst,'reload schema';
