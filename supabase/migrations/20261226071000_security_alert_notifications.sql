-- Notify the platform creator about high-confidence security events in both clients.
create or replace function private.log_security_event(
 p_actor_user_id uuid,p_subject_user_id uuid,p_event_type text,p_severity text,p_details jsonb default '{}'::jsonb
) returns void language plpgsql security definer set search_path=''
as $$
declare
 v_actor uuid:=coalesce(p_actor_user_id,auth.uid());
 v_severity text:=case when p_severity in ('info','warning','high','critical') then p_severity else 'warning' end;
begin
 insert into private.platform_security_events(actor_user_id,subject_user_id,event_type,severity,details)
 values(v_actor,p_subject_user_id,left(coalesce(p_event_type,'unknown'),80),v_severity,coalesce(p_details,'{}'::jsonb));
 if v_severity in ('high','critical') and v_actor is distinct from '74aceade-0c98-428a-a4b3-aeadc0dcd7d5'::uuid then
  insert into public.class_notifications(user_id,group_id,title,body,notification_type)
  values(
   '74aceade-0c98-428a-a4b3-aeadc0dcd7d5'::uuid,null,
   case when v_severity='critical' then 'Критический сигнал безопасности' else 'Предупреждение безопасности' end,
   left(coalesce(p_event_type,'Подозрительная активность')||case when p_subject_user_id is not null then ' · аккаунт '||left(p_subject_user_id::text,8) else '' end,500),
   'security_alert'
  );
 end if;
end;
$$;
revoke all on function private.log_security_event(uuid,uuid,text,text,jsonb) from public,anon,authenticated;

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
  if v_attempts>=5 then
   perform private.log_security_event(v_uid,v_uid,'repeated_invalid_invite_codes','high',jsonb_build_object('attempts_15m',v_attempts));
  end if;
  if v_attempts>=8 and v_uid<>'74aceade-0c98-428a-a4b3-aeadc0dcd7d5'::uuid then
   insert into private.platform_user_access(user_id,is_blocked,blocked_at,blocked_by,reason,blocked_until)
   values(v_uid,true,now(),null,'Автоматическая временная блокировка: много неверных кодов приглашения',now()+interval '15 minutes')
   on conflict(user_id) do update set is_blocked=true,blocked_at=now(),blocked_by=null,
    reason='Автоматическая временная блокировка: много неверных кодов приглашения',blocked_until=now()+interval '15 minutes'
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
