-- Run inside a transaction after applying the recovery and Studio migrations.
DO $$
DECLARE
 trainer uuid := gen_random_uuid(); admin uuid := gen_random_uuid(); hr uuid := gen_random_uuid(); learner uuid := gen_random_uuid();
 learner_without_sign_in uuid := gen_random_uuid();
 auth_id uuid := gen_random_uuid(); course uuid := gen_random_uuid(); legacy uuid := gen_random_uuid(); unit uuid := gen_random_uuid();
 lesson uuid := gen_random_uuid(); r1 uuid; r2 uuid; old_sid uuid := gen_random_uuid(); new_sid uuid := gen_random_uuid();
 claim uuid := gen_random_uuid(); later_release uuid; name text := 'Studio' || substr(replace(learner::text,'-',''),1,10);
 document jsonb; audience jsonb; result jsonb; revision integer; scope_revoked boolean := false;
BEGIN
 INSERT INTO auth.users(id) VALUES(auth_id);
 INSERT INTO public.hub_identities(id,external_subject_reference,display_name,username,auth_user_id) VALUES
  (trainer,trainer::text,'Studio fixture trainer',NULL,NULL),
  (admin,admin::text,'Studio fixture administrator',NULL,NULL),
  (hr,hr::text,'Studio fixture HR',NULL,NULL),
  (learner,learner::text,'Studio fixture learner',name,auth_id),
  (learner_without_sign_in,learner_without_sign_in::text,'Fixture learner without sign-in',NULL,NULL);
 INSERT INTO public.hub_role_assignments(identity_id,role_id)
 SELECT entry.identity,r.id FROM (VALUES(trainer,'trainer'),(admin,'admin'),(hr,'rrhh'),(learner,'postulante'),
  (learner_without_sign_in,'postulante')) entry(identity,role)
 JOIN public.hub_roles r ON r.code=entry.role;
 INSERT INTO public.hub_courses(id,stable_code,title) VALUES(legacy,'fixture-'||legacy,'Fixture legacy');
 ASSERT NOT public.hub_can_support_learner(trainer,learner);
 BEGIN
  PERFORM public.hub_assign_supported_course(trainer::text,learner,legacy);
 EXCEPTION WHEN raise_exception THEN
  ASSERT SQLERRM='HUB_OBJECT_NOT_FOUND';
  scope_revoked := true;
 END;
 ASSERT scope_revoked;
 ASSERT public.hub_supportable_learners(trainer::text, ARRAY[learner, admin, trainer, hr, learner_without_sign_in]) = ARRAY[learner];
 ASSERT public.hub_auth_session(learner,old_sid,NULL);
 result := public.hub_issue_recovery(trainer::text,learner,repeat('b',64),true);
 ASSERT result->>'username'=name;
 ASSERT NOT public.hub_auth_session(learner,old_sid,NULL);
 ASSERT NOT public.hub_auth_session(learner,new_sid,1);
 result := public.hub_claim_recovery(lower(name),repeat('a',64),repeat('e',64),claim);
 ASSERT result->>'status'='invalid';
 result := public.hub_claim_recovery(lower(name),repeat('b',64),repeat('e',64),claim);
 ASSERT result->>'status'='claimed';
 ASSERT public.hub_finish_recovery(learner,claim,true);
 ASSERT NOT public.hub_auth_session(learner,old_sid,NULL);
 ASSERT NOT public.hub_auth_session(learner,gen_random_uuid(),0);
 ASSERT public.hub_auth_session(learner,new_sid,1);
 ASSERT public.hub_auth_session(learner,new_sid,NULL);
 ASSERT (SELECT count(*) FROM public.hub_recovery_audit WHERE target_id=learner)=2;
 ASSERT public.hub_claim_own_password_change(learner,1,claim);
 BEGIN
  PERFORM public.hub_issue_recovery(hr::text,learner,repeat('b',64),true);
  RAISE EXCEPTION 'The reset should wait for the ongoing password update';
 EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='HUB_RECOVERY_BUSY';
 END;
 ASSERT public.hub_release_own_password_change(learner,claim);
 INSERT INTO public.hub_trainer_learner_assignments(trainer_identity_id,learner_identity_id,assigned_by_identity_id)
 VALUES(trainer,learner,admin);
 ASSERT public.hub_can_support_learner(trainer,learner);

 document := jsonb_build_object('title','Orientation','titleEs','Orientación','bilingual',true,'modules',jsonb_build_array(
  jsonb_build_object('id',unit,'title','Module','titleEs','Módulo','lessons',jsonb_build_array(
   jsonb_build_object('id',lesson,'title','Checklist','titleEs','Lista','body','Welcome','bodyEs','Bienvenida',
    'required',true,'question','Ready?','questionEs','¿Listo?','options',jsonb_build_array('Yes','No'),
    'optionsEs',jsonb_build_array('Sí','No'),'answer',0)))));
 audience := jsonb_build_object('mode','selected','learnerIds',jsonb_build_array(learner),'cohortIds','[]'::jsonb,'futureMembers',false);
 result := public.hub_studio_command(trainer::text,'create',course,NULL,NULL,document,NULL,NULL,NULL);
 r1 := (result->>'releaseId')::uuid;
 result := public.hub_studio_command(trainer::text,'save',course,r1,1,document,audience,NULL,NULL);
 revision := (result->>'revision')::integer;
 ASSERT revision=2;
 PERFORM public.hub_studio_command(trainer::text,'submit',course,r1,revision,document,NULL,NULL,NULL);
 result := public.hub_studio_command(admin::text,'approve',course,r1,NULL,NULL,NULL,NULL,NULL);
 ASSERT (result->>'assigned')::integer=1;
 result := public.hub_studio_learner(learner::text,NULL);
 ASSERT jsonb_array_length(result)=1;
 ASSERT (result->0->>'bilingual')::boolean;
 ASSERT result->0->'document'->'modules' IS NULL;
 result := public.hub_studio_learning_command(learner::text,r1,lesson,1,'complete');
 ASSERT NOT (result->>'passed')::boolean;
 result := public.hub_studio_learning_command(learner::text,r1,lesson,0,'complete');
 ASSERT (result->>'courseComplete')::boolean;
 PERFORM public.hub_studio_command(trainer::text,'assign',course,NULL,NULL,NULL,audience,NULL,NULL);
 ASSERT (SELECT count(*) FROM public.hub_studio_enrolments WHERE learner_id=learner AND release_id=r1)=1;

 result := public.hub_studio_command(trainer::text,'edit',course,NULL,NULL,NULL,NULL,NULL,NULL);
 r2 := (result->>'releaseId')::uuid;
 ASSERT r1<>r2;
 PERFORM public.hub_studio_command(trainer::text,'submit',course,r2,1,document,NULL,NULL,NULL);
 result := public.hub_studio_command(admin::text,'changes',course,r2,NULL,NULL,NULL,'Shorten the introduction.',NULL);
 ASSERT (result->>'releaseId')::uuid<>r2;
 ASSERT (SELECT live_release_id FROM public.hub_studio_courses WHERE course_id=course)=r1;
 ASSERT (SELECT row_data->>'reviewNote' FROM jsonb_array_elements(public.hub_studio_staff(trainer::text,course)->'courses') AS row_data)='Shorten the introduction.';
 later_release := (result->>'releaseId')::uuid;
 result := public.hub_studio_command(trainer::text,'save',course,later_release,1,document,
  audience||'{"mode":"newHires","learnerIds":[]}'::jsonb,NULL,NULL);
 PERFORM public.hub_studio_command(trainer::text,'submit',course,later_release,(result->>'revision')::integer,document,NULL,NULL,NULL);
 PERFORM public.hub_studio_command(admin::text,'approve',course,later_release,NULL,NULL,NULL,NULL,NULL);
 ASSERT NOT EXISTS (SELECT 1 FROM public.hub_studio_enrolments WHERE learner_id=learner AND release_id=later_release);
 UPDATE public.hub_identities SET studio_new_hire=true WHERE id=learner;
 ASSERT EXISTS (SELECT 1 FROM public.hub_studio_enrolments WHERE learner_id=learner AND release_id=later_release);
 ASSERT EXISTS (SELECT 1 FROM public.hub_studio_enrolments WHERE learner_id=learner AND release_id=r1 AND completed_at IS NOT NULL);
 ASSERT jsonb_array_length(public.hub_studio_learner(learner::text,NULL))=2;
 END; $$;
