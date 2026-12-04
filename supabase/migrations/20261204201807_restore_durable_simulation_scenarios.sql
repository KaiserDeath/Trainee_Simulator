-- Some databases recorded the original worker migration with an insert-only
-- function. Restore the scenario handling and retry behavior for those databases.
CREATE OR REPLACE FUNCTION public.create_fenced_sandbox_operation(
  p_job_id UUID,
  p_lease_token UUID,
  p_operation JSONB
) RETURNS public.sandbox_operations
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_job public.hub_simulation_jobs%ROWTYPE;
  v_operation public.sandbox_operations%ROWTYPE;
BEGIN
  SELECT * INTO v_job
  FROM public.hub_simulation_jobs
  WHERE id = p_job_id AND lease_token = p_lease_token AND status = 'running'
    AND lease_until > now() AND deadline > now()
    AND session_id = (p_operation->>'session_id')::uuid;
  IF NOT FOUND THEN RAISE EXCEPTION 'HUB_WORKER_LEASE_LOST'; END IF;

  PERFORM 1 FROM public.trainee_sessions
  WHERE id = v_job.session_id AND status = 'active' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'HUB_WORKER_LEASE_LOST'; END IF;

  PERFORM 1 FROM public.hub_simulation_jobs
  WHERE id = p_job_id AND lease_token = p_lease_token AND status = 'running'
    AND lease_until > now() AND deadline > now() FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'HUB_WORKER_LEASE_LOST'; END IF;

  SELECT * INTO v_operation FROM public.sandbox_operations
  WHERE id = (p_operation->>'id')::uuid AND session_id = v_job.session_id;
  IF FOUND THEN RETURN v_operation; END IF;

  SELECT * INTO v_operation FROM public.create_reserved_sandbox_operation(p_operation);
  IF p_operation->>'_movementScenario' IS NOT NULL THEN
    PERFORM public.apply_sandbox_movement_scenario(
      v_operation.id,
      p_operation->>'_movementScenario',
      coalesce((p_operation->>'_botApplied')::boolean, FALSE)
    );
  END IF;

  IF coalesce((p_operation->>'_changeGoldenPassword')::boolean, FALSE)
    AND v_operation.game = 'Golden Dragon' AND v_operation.type = 'RESET PASSWORD' THEN
    UPDATE public.sandbox_game_accounts SET password = 'CHANGED:' || password
    WHERE id = v_operation.game_account_id AND left(password, 8) <> 'CHANGED:';
  END IF;

  SELECT * INTO v_operation FROM public.sandbox_operations WHERE id = v_operation.id;
  RETURN v_operation;
END;
$$;
