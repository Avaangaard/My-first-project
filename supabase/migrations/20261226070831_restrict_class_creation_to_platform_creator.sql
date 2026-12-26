CREATE OR REPLACE FUNCTION public.admin_create_class(p_class_name text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_id bigint;
  v_name text := trim(coalesce(p_class_name, ''));
BEGIN
  IF NOT private.is_platform_creator() THEN
    RAISE EXCEPTION 'Только создатель платформы может создавать классы';
  END IF;
  IF v_name = '' OR length(v_name) > 40 THEN
    RAISE EXCEPTION 'Укажи название класса до 40 символов';
  END IF;
  INSERT INTO public.class_groups(class_name, owner_user_id)
  VALUES (v_name, auth.uid())
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_list_class_creation_requests()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT private.is_platform_creator() THEN
    RAISE EXCEPTION 'Только создатель платформы может рассматривать заявки на создание классов';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'user_id', r.user_id,
    'display_name', r.display_name,
    'class_name', r.requested_class_name,
    'created_at', r.created_at
  ) ORDER BY r.created_at), '[]'::jsonb)
  INTO v_result
  FROM public.class_creation_requests r
  WHERE r.status = 'pending';
  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.review_class_creation_request(p_request_id bigint, p_approve boolean)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  r public.class_creation_requests%rowtype;
  v_group_id bigint;
BEGIN
  IF NOT private.is_platform_creator() THEN
    RAISE EXCEPTION 'Только создатель платформы может рассматривать заявки на создание классов';
  END IF;
  SELECT * INTO r
  FROM public.class_creation_requests
  WHERE id = p_request_id AND status = 'pending'
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Заявка не найдена или уже рассмотрена';
  END IF;

  IF p_approve AND EXISTS (
    SELECT 1 FROM public.class_members WHERE user_id = r.user_id
  ) THEN
    UPDATE public.class_creation_requests
    SET status = 'rejected', reviewed_at = now()
    WHERE id = p_request_id;
    PERFORM private.log_security_event(
      auth.uid(), r.user_id, 'class_creation_approval_blocked_single_class_rule',
      'warning', jsonb_build_object('requested_class_name', r.requested_class_name)
    );
    RETURN 'already_has_class';
  END IF;

  IF p_approve THEN
    INSERT INTO public.class_groups(class_name, owner_user_id)
    VALUES (r.requested_class_name, auth.uid())
    RETURNING id INTO v_group_id;

    INSERT INTO public.class_members(group_id, user_id, member_role)
    VALUES (v_group_id, r.user_id, 'member');

    UPDATE public.user_profiles
    SET class_name = r.requested_class_name, schedule_mode = 'personal', updated_at = now()
    WHERE user_id = r.user_id;

    UPDATE public.class_creation_requests
    SET status = 'approved', reviewed_at = now(), created_group_id = v_group_id
    WHERE id = p_request_id;

    PERFORM private.log_security_event(
      auth.uid(), r.user_id, 'class_created_for_user', 'info',
      jsonb_build_object(
        'group_id', v_group_id,
        'class_name', r.requested_class_name,
        'member_role', 'member'
      )
    );
    RETURN 'approved';
  ELSE
    UPDATE public.class_creation_requests
    SET status = 'rejected', reviewed_at = now()
    WHERE id = p_request_id;

    PERFORM private.log_security_event(
      auth.uid(), r.user_id, 'class_creation_rejected', 'info',
      jsonb_build_object('requested_class_name', r.requested_class_name)
    );
    RETURN 'rejected';
  END IF;
END;
$function$;
