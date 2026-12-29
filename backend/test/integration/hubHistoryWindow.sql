-- Run only in the named isolated local database. No fixture survives rollback.
BEGIN;
DO $$
DECLARE trainer UUID:=gen_random_uuid();learner UUID:=gen_random_uuid();other UUID:=gen_random_uuid();result JSONB;
BEGIN
 INSERT INTO public.hub_identities(id,external_subject_reference,display_name,username) VALUES
 (trainer,'ux-history-trainer','UX Trainer',NULL),(learner,'ux-history-learner','Duplicate Name','Uxhistory'),(other,'ux-history-other','Duplicate Name',NULL);
 INSERT INTO public.hub_role_assignments(identity_id,role_id) SELECT trainer,id FROM public.hub_roles WHERE code='trainer';
 INSERT INTO public.hub_role_assignments(identity_id,role_id) SELECT learner,id FROM public.hub_roles WHERE code='postulante';
 INSERT INTO public.hub_assessment_attempts(identity_id,attempt_number,status,settings_snapshot,started_at,expires_at,completed_at)
 SELECT learner,n,'abandoned','{}','2024-01-01'::timestamptz+n*interval '1 day','2024-01-01'::timestamptz+n*interval '1 day'+interval '1 hour','2024-01-01'::timestamptz+n*interval '1 day'+interval '1 hour' FROM generate_series(1,505)n;
 result:=public.hub_assessment_report_rows('ux-history-trainer',learner,NULL,NULL);
 IF jsonb_array_length(result->'attempts')<>500 OR NOT (result->>'truncated')::boolean THEN RAISE EXCEPTION 'unbounded history contract';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(result->'attempts')a WHERE (a->>'attempt_number')::int=1) THEN RAISE EXCEPTION 'old row unexpectedly in current window';END IF;
 result:=public.hub_assessment_report_rows('ux-history-trainer',learner,'2024-01-02','2024-01-02 23:59:59+00');
 IF jsonb_array_length(result->'attempts')<>1 OR result->'attempts'->0->>'attempt_number'<>'1' OR (result->>'truncated')::boolean THEN RAISE EXCEPTION 'older history unreachable by dates';END IF;
 IF result->'attempts'->0->'postulante'->>'username'<>'Uxhistory' THEN RAISE EXCEPTION 'selected identity mismatch';END IF;
 result:=public.hub_assessment_report_rows('ux-history-trainer',other,NULL,NULL);
 IF jsonb_array_length(result->'attempts')<>0 THEN RAISE EXCEPTION 'duplicate name mixed identities';END IF;
 BEGIN
 PERFORM public.hub_assessment_report_rows('ux-history-learner',learner,NULL,NULL);
 RAISE EXCEPTION 'learner read accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'HUB_ACCESS_DENIED' THEN RAISE;END IF;END;
END;$$;
ROLLBACK;
