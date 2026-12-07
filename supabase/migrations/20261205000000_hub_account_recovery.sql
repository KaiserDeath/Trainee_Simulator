-- Assisted Hub recovery and explicit trainer support grants.
ALTER TABLE public.hub_identities
 ADD COLUMN recovery_generation integer NOT NULL DEFAULT 0 CHECK (recovery_generation >= 0),
 ADD COLUMN recovery_pending boolean NOT NULL DEFAULT false,
 ADD COLUMN password_change_claim uuid,
 ADD COLUMN password_change_until timestamptz;

CREATE TABLE public.hub_verified_sessions (
 session_id uuid PRIMARY KEY,
 identity_id uuid NOT NULL REFERENCES public.hub_identities(id),
 generation integer NOT NULL
);

CREATE TABLE public.hub_cohort_support_grants (
 trainer_id uuid NOT NULL REFERENCES public.hub_identities(id),
 cohort_id uuid NOT NULL,
 enrolment_id uuid NOT NULL,
 granted_by uuid NOT NULL REFERENCES public.hub_identities(id),
 granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (trainer_id, cohort_id, enrolment_id),
 FOREIGN KEY (cohort_id, enrolment_id) REFERENCES public.hub_cohort_members(cohort_id, enrolment_id) ON DELETE CASCADE
);

CREATE TABLE public.hub_recovery_codes (
 target_id uuid PRIMARY KEY REFERENCES public.hub_identities(id),
 digest text NOT NULL CHECK (digest ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL,
 claim_id uuid,
 claim_until timestamptz
);

CREATE TABLE public.hub_recovery_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 target_id uuid NOT NULL REFERENCES public.hub_identities(id),
 actor_id uuid REFERENCES public.hub_identities(id),
 event text NOT NULL CHECK (event IN ('issued', 'completed')),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TRIGGER hub_recovery_audit_immutable BEFORE UPDATE OR DELETE ON public.hub_recovery_audit
 FOR EACH ROW EXECUTE FUNCTION public.hub_reject_append_only_mutation();

CREATE TABLE public.hub_recovery_limits (
 bucket text PRIMARY KEY,
 window_start timestamptz NOT NULL,
 attempts integer NOT NULL
);

ALTER TABLE public.hub_verified_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_cohort_support_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_recovery_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_recovery_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_recovery_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hub_verified_sessions, public.hub_cohort_support_grants, public.hub_recovery_codes,
 public.hub_recovery_audit, public.hub_recovery_limits FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.hub_has_staff_role(p_actor uuid, p_code text) RETURNS boolean
 LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
 SELECT EXISTS (
  SELECT 1 FROM public.hub_role_assignments a JOIN public.hub_roles r ON r.id = a.role_id
  WHERE a.identity_id = p_actor AND r.code = p_code
 );
$$;

CREATE FUNCTION public.hub_is_active_learner(p_target uuid) RETURNS boolean
 LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
 SELECT EXISTS (
  SELECT 1 FROM public.hub_identities i JOIN public.hub_role_assignments a ON a.identity_id = i.id
  JOIN public.hub_roles r ON r.id = a.role_id
  WHERE i.id = p_target AND i.status = 'active'
  GROUP BY i.id HAVING count(*) = 1 AND bool_and(r.code = 'postulante')
 );
$$;

CREATE FUNCTION public.hub_can_support_learner(p_actor uuid, p_target uuid) RETURNS boolean
 LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
 SELECT public.hub_is_active_learner(p_target) AND EXISTS (
  SELECT 1 FROM public.hub_identities WHERE id=p_actor AND status='active'
 ) AND (
  public.hub_has_staff_role(p_actor, 'admin') OR public.hub_has_staff_role(p_actor, 'rrhh') OR
  (public.hub_has_staff_role(p_actor, 'trainer') AND (
   EXISTS (SELECT 1 FROM public.hub_trainer_learner_assignments a
           WHERE a.trainer_identity_id = p_actor AND a.learner_identity_id = p_target AND a.revoked_at IS NULL) OR
   EXISTS (SELECT 1 FROM public.hub_cohort_support_grants g JOIN public.hub_enrolments e ON e.id = g.enrolment_id
           WHERE g.trainer_id = p_actor AND e.identity_id = p_target AND e.status <> 'withdrawn')
  ))
 );
$$;

CREATE FUNCTION public.hub_set_cohort_support(p_subject text, p_trainer uuid, p_cohort uuid, p_enabled boolean) RETURNS integer
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE actor uuid; affected integer;
BEGIN
 actor := public.hub_require_active_role(p_subject, ARRAY['admin']);
 IF p_enabled IS NULL OR NOT public.hub_has_staff_role(p_trainer, 'trainer')
    OR (p_enabled AND NOT EXISTS (SELECT 1 FROM public.hub_identities WHERE id = p_trainer AND status = 'active'))
    OR NOT EXISTS (SELECT 1 FROM public.hub_cohorts WHERE id = p_cohort) THEN
  RAISE EXCEPTION 'HUB_OBJECT_NOT_FOUND';
 END IF;
 IF p_enabled THEN
  INSERT INTO public.hub_cohort_support_grants (trainer_id, cohort_id, enrolment_id, granted_by)
  SELECT p_trainer, m.cohort_id, m.enrolment_id, actor FROM public.hub_cohort_members m
  JOIN public.hub_enrolments e ON e.id = m.enrolment_id
  WHERE m.cohort_id = p_cohort AND e.status <> 'withdrawn' AND public.hub_is_active_learner(e.identity_id)
  ON CONFLICT DO NOTHING;
 ELSE
  DELETE FROM public.hub_cohort_support_grants WHERE trainer_id = p_trainer AND cohort_id = p_cohort;
 END IF;
 GET DIAGNOSTICS affected = ROW_COUNT;
 RETURN affected;
END; $$;

CREATE FUNCTION public.hub_auth_session(p_identity uuid, p_session uuid, p_generation integer DEFAULT NULL) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE current_generation integer; pending boolean;
BEGIN
 SELECT recovery_generation, recovery_pending INTO current_generation, pending
 FROM public.hub_identities WHERE id = p_identity AND status = 'active' FOR SHARE;
 IF NOT FOUND OR pending OR p_session IS NULL THEN RETURN false; END IF;
 IF p_generation IS NULL THEN
  RETURN current_generation = 0 OR EXISTS (
   SELECT 1 FROM public.hub_verified_sessions WHERE session_id = p_session AND identity_id = p_identity AND generation = current_generation
  );
 END IF;
 IF current_generation <> p_generation THEN RETURN false; END IF;
 IF current_generation = 0 THEN RETURN true; END IF;
 INSERT INTO public.hub_verified_sessions(session_id, identity_id, generation)
 VALUES (p_session, p_identity, current_generation) ON CONFLICT DO NOTHING;
 RETURN EXISTS (
  SELECT 1 FROM public.hub_verified_sessions WHERE session_id = p_session AND identity_id = p_identity AND generation = current_generation
 );
END; $$;

CREATE FUNCTION public.hub_issue_recovery(p_subject text, p_target uuid, p_digest text, p_learner_only boolean) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE actor uuid; target public.hub_identities%ROWTYPE; expires timestamptz;
BEGIN
 IF p_learner_only THEN
  actor := public.hub_require_active_role(p_subject, ARRAY['trainer', 'rrhh']);
  IF NOT public.hub_can_support_learner(actor, p_target) THEN RAISE EXCEPTION 'HUB_RECOVERY_OUT_OF_SCOPE'; END IF;
 ELSE
  actor := public.hub_require_active_role(p_subject, ARRAY['admin']);
 END IF;
 SELECT * INTO target FROM public.hub_identities WHERE id = p_target AND status = 'active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'HUB_OBJECT_NOT_FOUND'; END IF;
 IF actor = target.id THEN RAISE EXCEPTION 'HUB_RECOVERY_USE_ACCOUNT'; END IF;
 IF target.auth_user_id IS NULL OR target.username IS NULL THEN RAISE EXCEPTION 'HUB_PASSWORD_RESET_UNAVAILABLE'; END IF;
 IF target.password_change_until > clock_timestamp() OR EXISTS (SELECT 1 FROM public.hub_recovery_codes WHERE target_id = p_target AND claim_until > clock_timestamp())
 THEN RAISE EXCEPTION 'HUB_RECOVERY_BUSY'; END IF;
 expires := clock_timestamp() + interval '30 minutes';
 UPDATE public.hub_identities SET recovery_pending = true, recovery_generation = recovery_generation + 1 WHERE id = p_target;
 DELETE FROM public.hub_verified_sessions WHERE identity_id = p_target;
 INSERT INTO public.hub_recovery_codes (target_id, digest, expires_at) VALUES (p_target, p_digest, expires)
 ON CONFLICT (target_id) DO UPDATE SET digest = EXCLUDED.digest, expires_at = EXCLUDED.expires_at, claim_id = NULL, claim_until = NULL;
 INSERT INTO public.hub_recovery_audit (target_id, actor_id, event) VALUES (p_target, actor, 'issued');
 RETURN jsonb_build_object('id', target.id, 'username', target.username, 'expiresAt', expires);
END; $$;

CREATE FUNCTION public.hub_claim_recovery(p_username text, p_digest text, p_address text, p_claim uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE target public.hub_identities%ROWTYPE; bucket_name text; hits integer; window_boundary timestamptz;
BEGIN
 window_boundary := date_trunc('hour', statement_timestamp());
 DELETE FROM public.hub_recovery_limits WHERE bucket IN (
  SELECT bucket FROM public.hub_recovery_limits WHERE window_start < window_boundary - interval '1 hour' LIMIT 100
 );
 -- Spend the address allowance before creating an account bucket.
 FOREACH bucket_name IN ARRAY ARRAY['address:' || p_address, 'account:' || p_username] LOOP
  INSERT INTO public.hub_recovery_limits AS limits(bucket, window_start, attempts) VALUES (bucket_name, window_boundary, 1)
  ON CONFLICT (bucket) DO UPDATE SET window_start = EXCLUDED.window_start,
   attempts = CASE WHEN limits.window_start = EXCLUDED.window_start THEN LEAST(limits.attempts + 1, 1000) ELSE 1 END
  RETURNING attempts INTO hits;
  IF hits > (CASE WHEN bucket_name LIKE 'address:%' THEN 120 ELSE 12 END) THEN RETURN jsonb_build_object('status', 'limited'); END IF;
 END LOOP;
 SELECT * INTO target FROM public.hub_identities
 WHERE lower(username) = p_username AND status = 'active' AND recovery_pending FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('status', 'invalid'); END IF;
 UPDATE public.hub_recovery_codes SET claim_id = p_claim, claim_until = clock_timestamp() + interval '2 minutes'
 WHERE target_id = target.id AND digest = p_digest AND expires_at > clock_timestamp()
 AND (claim_until IS NULL OR claim_until <= clock_timestamp());
 IF NOT FOUND THEN RETURN jsonb_build_object('status', 'invalid'); END IF;
 RETURN jsonb_build_object('status', 'claimed', 'identityId', target.id, 'authUserId', target.auth_user_id);
END; $$;

CREATE FUNCTION public.hub_finish_recovery(p_target uuid, p_claim uuid, p_success boolean) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
 PERFORM 1 FROM public.hub_identities WHERE id = p_target AND status = 'active' AND recovery_pending FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF p_success THEN
  DELETE FROM public.hub_recovery_codes WHERE target_id = p_target AND claim_id = p_claim;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.hub_identities SET recovery_pending = false WHERE id = p_target;
  INSERT INTO public.hub_recovery_audit (target_id, event) VALUES (p_target, 'completed');
 ELSE
  UPDATE public.hub_recovery_codes SET claim_id = NULL, claim_until = NULL WHERE target_id = p_target AND claim_id = p_claim;
  IF NOT FOUND THEN RETURN false; END IF;
 END IF;
 RETURN true;
END; $$;

REVOKE EXECUTE ON FUNCTION public.hub_has_staff_role(uuid,text), public.hub_is_active_learner(uuid),
 public.hub_can_support_learner(uuid,uuid), public.hub_set_cohort_support(text,uuid,uuid,boolean),
 public.hub_auth_session(uuid,uuid,integer), public.hub_issue_recovery(text,uuid,text,boolean),
 public.hub_claim_recovery(text,text,text,uuid), public.hub_finish_recovery(uuid,uuid,boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.hub_set_cohort_support(text,uuid,uuid,boolean), public.hub_auth_session(uuid,uuid,integer),
 public.hub_issue_recovery(text,uuid,text,boolean), public.hub_claim_recovery(text,text,text,uuid),
 public.hub_finish_recovery(uuid,uuid,boolean) TO service_role;


CREATE FUNCTION public.hub_supportable_learners(p_subject text, p_targets uuid[]) RETURNS uuid[]
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE actor uuid;
BEGIN
 actor := public.hub_require_active_role(p_subject, ARRAY['admin', 'trainer', 'rrhh']);
 RETURN ARRAY(SELECT target FROM unnest(p_targets) AS target WHERE public.hub_can_support_learner(actor, target));
END; $$;

CREATE FUNCTION public.hub_assign_supported_course(p_subject text, p_target uuid, p_course uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE actor uuid; enrolment public.hub_enrolments%ROWTYPE;
BEGIN
 actor := public.hub_require_active_role(p_subject, ARRAY['trainer', 'rrhh']);
 IF NOT public.hub_can_support_learner(actor, p_target) THEN RAISE EXCEPTION 'HUB_OBJECT_NOT_FOUND'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.hub_courses WHERE id = p_course AND publication_status <> 'archived' AND stable_code NOT LIKE 'studio-%')
 THEN RAISE EXCEPTION 'HUB_OBJECT_NOT_FOUND'; END IF;
 INSERT INTO public.hub_enrolments (identity_id, course_id, assigned_by_identity_id)
 VALUES (p_target, p_course, actor) ON CONFLICT (identity_id, course_id) DO NOTHING RETURNING * INTO enrolment;
 IF FOUND THEN RETURN to_jsonb(enrolment); END IF;
 RETURN jsonb_build_object('identity_id', p_target, 'course_id', p_course, 'existing', true);
END; $$;

-- Existing cohort saves use the same support boundary as bulk Studio assignment.
ALTER FUNCTION public.hub_save_cohort(text,uuid,text,uuid,date,uuid[],integer,text) RENAME TO hub_save_cohort_internal;
REVOKE EXECUTE ON FUNCTION public.hub_save_cohort_internal(text,uuid,text,uuid,date,uuid[],integer,text)
 FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.hub_save_cohort(p_external_subject text, p_cohort_id uuid, p_title text, p_course_id uuid,
 p_due_on date, p_learner_ids uuid[], p_expected_revision integer, p_idempotency_key text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE actor uuid;
BEGIN
 actor := public.hub_require_active_role(p_external_subject, ARRAY['trainer', 'rrhh']);
 IF EXISTS (SELECT 1 FROM public.hub_courses WHERE id=p_course_id AND stable_code LIKE 'studio-%') THEN RAISE EXCEPTION 'HUB_ACCESS_DENIED'; END IF;
 IF NOT public.hub_has_staff_role(actor, 'rrhh') AND p_cohort_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM public.hub_cohorts WHERE id = p_cohort_id AND created_by = actor
  UNION ALL
  SELECT 1 FROM public.hub_cohort_support_grants WHERE cohort_id = p_cohort_id AND trainer_id = actor
 ) THEN RAISE EXCEPTION 'HUB_ACCESS_DENIED'; END IF;
 IF EXISTS (SELECT 1 FROM unnest(p_learner_ids) AS target WHERE target IS NOT NULL AND NOT public.hub_is_active_learner(target))
 THEN RAISE EXCEPTION 'HUB_OBJECT_NOT_FOUND'; END IF;
 IF EXISTS (
  SELECT 1 FROM unnest(p_learner_ids) AS target WHERE target IS NOT NULL AND NOT public.hub_can_support_learner(actor, target)
 ) THEN RAISE EXCEPTION 'HUB_ACCESS_DENIED'; END IF;
 RETURN public.hub_save_cohort_internal(p_external_subject, p_cohort_id, p_title, p_course_id, p_due_on,
  p_learner_ids, p_expected_revision, p_idempotency_key);
END; $$;

REVOKE EXECUTE ON FUNCTION public.hub_supportable_learners(text,uuid[]), public.hub_assign_supported_course(text,uuid,uuid),
 public.hub_save_cohort(text,uuid,text,uuid,date,uuid[],integer,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.hub_supportable_learners(text,uuid[]), public.hub_assign_supported_course(text,uuid,uuid),
 public.hub_save_cohort(text,uuid,text,uuid,date,uuid[],integer,text) TO service_role;


-- Keep the original module assignment behaviour behind the support boundary.
ALTER FUNCTION public.hub_training_assignment_command(text,text,uuid,uuid,uuid,text,text,date,integer,uuid,text)
 RENAME TO hub_training_assignment_internal;
REVOKE EXECUTE ON FUNCTION public.hub_training_assignment_internal(text,text,uuid,uuid,uuid,text,text,date,integer,uuid,text)
 FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.hub_training_assignment_command(
 p_external_subject text,p_command text,p_assignment_id uuid,p_learner_id uuid,p_module_id uuid,
 p_purpose text,p_reason text,p_due_on date,p_expected_revision integer,
 p_verification_attempt_id uuid,p_idempotency_key text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE actor uuid;
BEGIN
 IF p_command='assign' THEN
  actor:=public.hub_require_active_role(p_external_subject,ARRAY['trainer']);
  IF NOT public.hub_can_support_learner(actor,p_learner_id) THEN RAISE EXCEPTION 'HUB_ACCESS_DENIED'; END IF;
 END IF;
 RETURN public.hub_training_assignment_internal(p_external_subject,p_command,p_assignment_id,p_learner_id,p_module_id,
  p_purpose,p_reason,p_due_on,p_expected_revision,p_verification_attempt_id,p_idempotency_key);
END; $$;

REVOKE EXECUTE ON FUNCTION public.hub_training_assignment_command(text,text,uuid,uuid,uuid,text,text,date,integer,uuid,text)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.hub_training_assignment_command(text,text,uuid,uuid,uuid,text,text,date,integer,uuid,text) TO service_role;


CREATE FUNCTION public.hub_claim_own_password_change(p_identity uuid,p_generation integer,p_claim uuid) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.hub_identities SET password_change_claim=p_claim,password_change_until=clock_timestamp()+interval '2 minutes'
 WHERE id=p_identity AND status='active' AND NOT recovery_pending AND recovery_generation=p_generation
 AND (password_change_until IS NULL OR password_change_until<=clock_timestamp());
 RETURN FOUND;
END; $$;

CREATE FUNCTION public.hub_release_own_password_change(p_identity uuid,p_claim uuid) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.hub_identities SET password_change_claim=NULL,password_change_until=NULL
 WHERE id=p_identity AND password_change_claim=p_claim;
 RETURN FOUND;
END; $$;

REVOKE EXECUTE ON FUNCTION public.hub_claim_own_password_change(uuid,integer,uuid),
 public.hub_release_own_password_change(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.hub_claim_own_password_change(uuid,integer,uuid),
 public.hub_release_own_password_change(uuid,uuid) TO service_role;
