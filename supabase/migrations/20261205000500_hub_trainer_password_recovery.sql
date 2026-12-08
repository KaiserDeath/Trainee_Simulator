-- Deploy with assisted recovery. Course and cohort support keep their assignment rules.
CREATE OR REPLACE FUNCTION public.hub_supportable_learners(p_subject text, p_targets uuid[]) RETURNS uuid[]
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
 PERFORM public.hub_require_active_role(p_subject, ARRAY['admin', 'trainer', 'rrhh']);
 RETURN ARRAY(
  SELECT i.id FROM public.hub_identities i WHERE i.id = ANY(p_targets)
  AND i.auth_user_id IS NOT NULL AND i.username IS NOT NULL
  AND public.hub_is_active_learner(i.id)
 );
END; $$;

CREATE OR REPLACE FUNCTION public.hub_issue_recovery(p_subject text, p_target uuid, p_digest text, p_learner_only boolean) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE actor uuid; target public.hub_identities%ROWTYPE; expires timestamptz;
BEGIN
 IF p_learner_only THEN
  actor := public.hub_require_active_role(p_subject, ARRAY['trainer', 'rrhh']);
 ELSE
  actor := public.hub_require_active_role(p_subject, ARRAY['admin']);
 END IF;
 SELECT * INTO target FROM public.hub_identities WHERE id = p_target AND status = 'active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'HUB_OBJECT_NOT_FOUND'; END IF;
 IF p_learner_only AND NOT public.hub_is_active_learner(target.id) THEN RAISE EXCEPTION 'HUB_OBJECT_NOT_FOUND'; END IF;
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
