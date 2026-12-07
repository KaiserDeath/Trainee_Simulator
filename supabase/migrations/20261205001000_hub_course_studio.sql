-- Studio releases are separate from the legacy simulator course runtime.
CREATE TABLE public.hub_studio_courses (
 course_id uuid PRIMARY KEY REFERENCES public.hub_courses(id),
 live_release_id uuid,
 created_by uuid NOT NULL REFERENCES public.hub_identities(id)
);

CREATE TABLE public.hub_studio_releases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 course_id uuid NOT NULL REFERENCES public.hub_studio_courses(course_id),
 source_id uuid NOT NULL REFERENCES public.hub_content_versions(id),
 companion_id uuid REFERENCES public.hub_content_versions(id),
 number integer NOT NULL,
 revision integer NOT NULL DEFAULT 1,
 predecessor_id uuid REFERENCES public.hub_studio_releases(id),
 followup_id uuid REFERENCES public.hub_studio_releases(id),
 audience jsonb NOT NULL DEFAULT '{"learnerIds":[],"cohortIds":[],"mode":"selected","futureMembers":false}'::jsonb,
 review_note text,
 submitted_by uuid REFERENCES public.hub_identities(id),
 target_snapshot uuid[] NOT NULL DEFAULT '{}',
 preferred_reviewer uuid REFERENCES public.hub_identities(id),
 UNIQUE(course_id, number),
 UNIQUE(id, course_id)
);

ALTER TABLE public.hub_studio_courses ADD FOREIGN KEY (live_release_id, course_id)
 REFERENCES public.hub_studio_releases(id, course_id);

CREATE TABLE public.hub_studio_contributors (
 release_id uuid REFERENCES public.hub_studio_releases(id),
 identity_id uuid REFERENCES public.hub_identities(id),
 PRIMARY KEY (release_id, identity_id)
);

CREATE TABLE public.hub_studio_enrolments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 release_id uuid NOT NULL REFERENCES public.hub_studio_releases(id),
 learner_id uuid NOT NULL REFERENCES public.hub_identities(id),
 required boolean NOT NULL DEFAULT true,
 due_on date,
 assigned_at timestamptz NOT NULL DEFAULT now(),
 studied_at timestamptz,
 completed_at timestamptz,
 completed_lessons uuid[] NOT NULL DEFAULT '{}',
 UNIQUE (learner_id, release_id)
);

CREATE TABLE public.hub_studio_delivery (
 release_id uuid NOT NULL REFERENCES public.hub_studio_releases(id),
 learner_id uuid NOT NULL REFERENCES public.hub_identities(id),
 granted_by uuid NOT NULL REFERENCES public.hub_identities(id),
 due_on date,
 status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','assigned','excluded')),
 PRIMARY KEY(release_id, learner_id)
);

CREATE TABLE public.hub_studio_notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 recipient_id uuid NOT NULL REFERENCES public.hub_identities(id),
 release_id uuid NOT NULL REFERENCES public.hub_studio_releases(id),
 event text NOT NULL CHECK (event IN ('review','published','changes')),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(recipient_id, release_id, event)
);

CREATE TABLE public.hub_studio_audience_rules (
 course_id uuid PRIMARY KEY REFERENCES public.hub_studio_courses(course_id),
 release_id uuid NOT NULL REFERENCES public.hub_studio_releases(id),
 authority_id uuid NOT NULL REFERENCES public.hub_identities(id),
 configuration jsonb NOT NULL
);

ALTER TABLE public.hub_identities ADD COLUMN studio_new_hire boolean NOT NULL DEFAULT false;
ALTER TABLE public.hub_studio_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_studio_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_studio_contributors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_studio_enrolments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_studio_delivery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_studio_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_studio_audience_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hub_studio_courses, public.hub_studio_releases, public.hub_studio_contributors, public.hub_studio_enrolments,
 public.hub_studio_delivery, public.hub_studio_notifications, public.hub_studio_audience_rules FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.hub_studio_draft(p_course uuid, p_actor uuid, p_document jsonb, p_audience jsonb,
 p_predecessor uuid DEFAULT NULL) RETURNS uuid
 LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE next_number integer; source uuid; release uuid;
BEGIN
 SELECT coalesce(max(number),0)+1 INTO next_number FROM public.hub_studio_releases WHERE course_id=p_course;
 INSERT INTO public.hub_content_versions(definition_kind,definition_id,version_number,locale,content,change_rationale,author_identity_id)
 VALUES('course',p_course,next_number,'en',p_document,'Course draft',p_actor) RETURNING id INTO source;
 INSERT INTO public.hub_studio_releases(course_id,source_id,number,audience,predecessor_id)
 VALUES(p_course,source,next_number,coalesce(p_audience,'{"learnerIds":[],"cohortIds":[],"mode":"selected","futureMembers":false}'::jsonb),p_predecessor) RETURNING id INTO release;
 INSERT INTO public.hub_studio_contributors VALUES(release,p_actor);
 INSERT INTO public.hub_content_review_events(content_version_id,actor_identity_id,event_type) VALUES(source,p_actor,'CREATED');
 RETURN release;
END; $$;

CREATE FUNCTION public.hub_studio_audience(p_actor uuid,p_config jsonb) RETURNS SETOF uuid
 LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
 WITH people AS (
  SELECT value::uuid target FROM jsonb_array_elements_text(coalesce(p_config->'learnerIds','[]'::jsonb))
  UNION
  SELECT e.identity_id FROM public.hub_cohort_members m JOIN public.hub_enrolments e ON e.id=m.enrolment_id
  JOIN public.hub_cohorts c ON c.id=m.cohort_id
  WHERE (public.hub_has_staff_role(p_actor,'admin') OR c.created_by=p_actor OR
   EXISTS (SELECT 1 FROM public.hub_cohort_support_grants g WHERE g.cohort_id=c.id AND g.trainer_id=p_actor))
  AND m.cohort_id IN (SELECT value::uuid FROM jsonb_array_elements_text(coalesce(p_config->'cohortIds','[]'::jsonb)))
  AND e.status <> 'withdrawn'
 )
 SELECT target FROM people WHERE public.hub_can_support_learner(p_actor,target);
$$;

CREATE FUNCTION public.hub_studio_delivery_run(p_release uuid) RETURNS integer
 LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE delivered integer;
BEGIN
 UPDATE public.hub_studio_delivery d SET status='excluded'
 WHERE release_id=p_release AND status='queued' AND NOT public.hub_can_support_learner(d.granted_by,d.learner_id);
 INSERT INTO public.hub_studio_enrolments AS current_enrolment(release_id,learner_id,required,due_on)
 SELECT release_id,learner_id,true,due_on FROM public.hub_studio_delivery WHERE release_id=p_release AND status='queued'
 ON CONFLICT (learner_id,release_id) DO UPDATE SET required=true,due_on=least(current_enrolment.due_on,EXCLUDED.due_on);
 UPDATE public.hub_studio_delivery SET status='assigned' WHERE release_id=p_release AND status='queued';
 SELECT count(*) INTO delivered FROM public.hub_studio_delivery WHERE release_id=p_release AND status='assigned';
 RETURN delivered;
END; $$;

CREATE FUNCTION public.hub_studio_staff(p_subject text,p_course uuid DEFAULT NULL) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE actor uuid; is_admin boolean; courses jsonb; notices jsonb;
BEGIN
 actor := public.hub_require_active_role(p_subject,ARRAY['admin','trainer']);
 is_admin := public.hub_has_staff_role(actor,'admin');
 SELECT coalesce(jsonb_agg(row),'[]'::jsonb) INTO courses FROM (
  SELECT c.course_id AS id, coalesce(source.content->>'title',course.title) AS title,
   live.number AS "liveNumber", d.id AS "releaseId", v.status AS "draftStatus", d.revision, d.review_note AS "reviewNote",
   CASE WHEN p_course IS NOT NULL THEN coalesce(v.content,source.content) END AS document,
   CASE WHEN p_course IS NOT NULL THEN d.audience END AS audience,
   coalesce(jsonb_array_length(coalesce(v.content,source.content)->'modules'),0) AS "moduleCount",
   coalesce(v.content,source.content)->'minutes' AS minutes,
   coalesce(v.content,source.content)->>'coverAssetId' AS "coverAssetId",
   (SELECT count(*) FROM public.hub_studio_enrolments e WHERE e.release_id=live.id AND public.hub_can_support_learner(actor,e.learner_id)) AS enrolled,
   is_admin AND d.id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hub_studio_contributors s WHERE s.release_id=d.id AND s.identity_id=actor) AS "canApprove",
   CASE WHEN p_course IS NOT NULL THEN d.preferred_reviewer END AS "preferredReviewer",
   CASE WHEN p_course IS NOT NULL THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'label',i.display_name) ORDER BY i.display_name),'[]'::jsonb)
    FROM public.hub_identities i WHERE i.id<>actor AND i.status='active' AND public.hub_has_staff_role(i.id,'admin')
    AND NOT EXISTS(SELECT 1 FROM public.hub_studio_contributors sc WHERE sc.release_id=d.id AND sc.identity_id=i.id)) END AS reviewers
  FROM public.hub_studio_courses c JOIN public.hub_courses course ON course.id=c.course_id
  LEFT JOIN public.hub_studio_releases live ON live.id=c.live_release_id
  LEFT JOIN public.hub_content_versions source ON source.id=live.source_id
  LEFT JOIN LATERAL (
   SELECT r.* FROM public.hub_studio_releases r JOIN public.hub_content_versions x ON x.id=r.source_id
   WHERE r.course_id=c.course_id AND x.status IN ('draft','pending_review') ORDER BY r.number DESC LIMIT 1
  ) d ON true LEFT JOIN public.hub_content_versions v ON v.id=d.source_id
  WHERE (p_course IS NULL OR c.course_id=p_course) ORDER BY course.updated_at DESC LIMIT 200
 ) AS row;
 SELECT coalesce(jsonb_agg(row),'[]'::jsonb) INTO notices FROM (
  SELECT n.id,n.event,c.course_id AS "courseId" FROM public.hub_studio_notifications n
  JOIN public.hub_studio_releases r ON r.id=n.release_id JOIN public.hub_studio_courses c ON c.course_id=r.course_id
  WHERE n.recipient_id=actor ORDER BY n.created_at DESC LIMIT 12
 ) AS row;
 RETURN jsonb_build_object('courses',courses,'notifications',notices,'canReview',is_admin);
END; $$;

CREATE FUNCTION public.hub_studio_command(p_subject text,p_command text,p_course uuid,p_release uuid,p_revision integer,
 p_document jsonb,p_audience jsonb,p_note text,p_reviewer uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE actor uuid; c public.hub_studio_courses%ROWTYPE; r public.hub_studio_releases%ROWTYPE;
 v public.hub_content_versions%ROWTYPE; target uuid; next_release uuid; companion uuid; affected integer;
BEGIN
 actor := public.hub_require_active_role(p_subject,CASE WHEN p_command IN ('approve','changes') THEN ARRAY['admin'] ELSE ARRAY['admin','trainer'] END);
 IF p_command='create' THEN
  IF p_course IS NULL OR jsonb_typeof(p_document) <> 'object' THEN RAISE EXCEPTION 'HUB_INVALID_INPUT'; END IF;
  IF EXISTS (SELECT 1 FROM public.hub_courses WHERE id=p_course AND stable_code<>'studio-'||p_course::text) THEN RAISE EXCEPTION 'HUB_ACCESS_DENIED'; END IF;
  INSERT INTO public.hub_courses(id,stable_code,title) VALUES(p_course,'studio-'||p_course::text,p_document->>'title') ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.hub_studio_courses(course_id,created_by) VALUES(p_course,actor) ON CONFLICT DO NOTHING;
  SELECT * INTO c FROM public.hub_studio_courses WHERE course_id=p_course FOR UPDATE;
  IF c.created_by<>actor THEN RAISE EXCEPTION 'HUB_ACCESS_DENIED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.hub_studio_releases WHERE course_id=p_course) THEN
   next_release := public.hub_studio_draft(p_course,actor,p_document,NULL);
  END IF;
  RETURN jsonb_build_object('courseId',p_course,'releaseId',next_release);
 END IF;

 SELECT * INTO c FROM public.hub_studio_courses WHERE course_id=p_course FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'HUB_OBJECT_NOT_FOUND'; END IF;
 IF p_command='edit' THEN
  SELECT r0.id INTO next_release FROM public.hub_studio_releases r0 JOIN public.hub_content_versions x ON x.id=r0.source_id
  WHERE r0.course_id=p_course AND x.status IN ('draft','pending_review') ORDER BY r0.number DESC LIMIT 1;
  IF next_release IS NULL THEN
   SELECT * INTO r FROM public.hub_studio_releases WHERE id=c.live_release_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'HUB_OBJECT_NOT_FOUND'; END IF;
   SELECT * INTO v FROM public.hub_content_versions WHERE id=r.source_id;
   next_release := public.hub_studio_draft(p_course,actor,v.content,r.audience,r.id);
  END IF;
  RETURN jsonb_build_object('courseId',p_course,'releaseId',next_release);
 END IF;

 IF p_command='assign' THEN
  IF c.live_release_id IS NULL OR p_audience->>'mode' <> 'selected' OR (p_audience->>'futureMembers')::boolean THEN RAISE EXCEPTION 'HUB_INVALID_INPUT'; END IF;
  INSERT INTO public.hub_studio_delivery(release_id,learner_id,granted_by,due_on)
  SELECT c.live_release_id,learner,actor,(p_audience->>'dueOn')::date FROM public.hub_studio_audience(actor,p_audience) AS learner
  ON CONFLICT (release_id,learner_id) DO UPDATE SET granted_by=EXCLUDED.granted_by,due_on=EXCLUDED.due_on,status='queued'
  WHERE hub_studio_delivery.status='excluded';
  GET DIAGNOSTICS affected=ROW_COUNT;
  PERFORM public.hub_studio_delivery_run(c.live_release_id);
  RETURN jsonb_build_object('assigned',affected);
 END IF;

 SELECT * INTO r FROM public.hub_studio_releases WHERE id=p_release AND course_id=p_course FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'HUB_OBJECT_NOT_FOUND'; END IF;
 SELECT * INTO v FROM public.hub_content_versions WHERE id=r.source_id;
 IF p_command='save' THEN
  IF v.status<>'draft' OR r.revision<>p_revision THEN RAISE EXCEPTION 'HUB_REVISION_CONFLICT'; END IF;
  UPDATE public.hub_content_versions SET content=p_document WHERE id=v.id;
  UPDATE public.hub_studio_releases SET audience=p_audience,revision=revision+1 WHERE id=r.id;
  UPDATE public.hub_courses SET title=coalesce(nullif(p_document->>'title',''),title),updated_at=now() WHERE id=p_course;
  INSERT INTO public.hub_studio_contributors VALUES(r.id,actor) ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('revision',r.revision+1);
 END IF;

 IF p_command='submit' THEN
  IF v.status='pending_review' THEN RETURN jsonb_build_object('state','pending_review'); END IF;
  IF v.status <> 'draft' OR r.revision<>p_revision THEN RAISE EXCEPTION 'HUB_REVISION_CONFLICT'; END IF;
  IF p_document IS NULL OR p_document IS DISTINCT FROM v.content THEN RAISE EXCEPTION 'HUB_REVISION_CONFLICT'; END IF;
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v.content->'modules') AS m CROSS JOIN LATERAL jsonb_array_elements(m->'lessons') AS l) THEN
   RAISE EXCEPTION 'HUB_STUDIO_EMPTY';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v.content->'modules') AS m CROSS JOIN LATERAL jsonb_array_elements(m->'lessons') AS l
   WHERE l->>'assetId' IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.hub_media_assets a WHERE a.id=(l->>'assetId')::uuid AND a.status='published'))
  THEN RAISE EXCEPTION 'HUB_STUDIO_ASSET_UNAVAILABLE'; END IF;
  IF v.content->>'coverAssetId' IS NOT NULL AND NOT EXISTS (
   SELECT 1 FROM public.hub_media_assets WHERE id=(v.content->>'coverAssetId')::uuid AND status='published' AND mime_type LIKE 'image/%'
  ) THEN RAISE EXCEPTION 'HUB_STUDIO_ASSET_UNAVAILABLE'; END IF;
  INSERT INTO public.hub_studio_contributors VALUES(r.id,actor) ON CONFLICT DO NOTHING;
  IF p_reviewer IS NOT NULL AND (NOT public.hub_has_staff_role(p_reviewer,'admin')
     OR EXISTS (SELECT 1 FROM public.hub_studio_contributors WHERE release_id=r.id AND identity_id=p_reviewer)) THEN
   RAISE EXCEPTION 'HUB_SEPARATE_APPROVER_REQUIRED';
  END IF;
  IF coalesce((v.content->>'bilingual')::boolean,false) THEN
   INSERT INTO public.hub_content_versions(definition_kind,definition_id,version_number,locale,content,change_rationale,author_identity_id,status,submitted_at)
   VALUES('course',p_course,r.number,'es',jsonb_build_object('sourceVersionId',v.id,
    'sourceFingerprint',encode(extensions.digest(v.content::text,'sha256'),'hex')),'Course language companion',v.author_identity_id,'pending_review',now())
   RETURNING id INTO companion;
   INSERT INTO public.hub_content_review_events(content_version_id,actor_identity_id,event_type) VALUES(companion,actor,'SUBMITTED');
  END IF;
  UPDATE public.hub_studio_releases SET companion_id=companion,preferred_reviewer=p_reviewer,submitted_by=actor,
   target_snapshot=ARRAY(SELECT public.hub_studio_audience(actor,r.audience)) WHERE id=r.id;
  UPDATE public.hub_content_versions SET status='pending_review',submitted_at=now() WHERE id=v.id;
  INSERT INTO public.hub_content_review_events(content_version_id,actor_identity_id,event_type) VALUES(v.id,actor,'SUBMITTED');
  INSERT INTO public.hub_studio_notifications(recipient_id,release_id,event)
  SELECT i.id,r.id,'review' FROM public.hub_identities i WHERE i.status='active' AND public.hub_has_staff_role(i.id,'admin')
  AND NOT EXISTS (SELECT 1 FROM public.hub_studio_contributors WHERE release_id=r.id AND identity_id=i.id)
  ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('state','pending_review');
 END IF;

 IF p_command NOT IN ('approve','changes') THEN RAISE EXCEPTION 'HUB_INVALID_INPUT'; END IF;
 IF EXISTS (SELECT 1 FROM public.hub_studio_contributors WHERE release_id=r.id AND identity_id=actor) THEN
  RAISE EXCEPTION 'HUB_SEPARATE_APPROVER_REQUIRED';
 END IF;
 IF p_command='changes' AND r.followup_id IS NOT NULL THEN RETURN jsonb_build_object('releaseId',r.followup_id); END IF;
 IF p_command='approve' AND c.live_release_id=r.id THEN RETURN jsonb_build_object('state','published'); END IF;
 IF v.status <> 'pending_review' THEN RAISE EXCEPTION 'HUB_REVISION_CONFLICT'; END IF;

 IF p_command='changes' THEN
  IF btrim(coalesce(p_note,''))='' THEN RAISE EXCEPTION 'HUB_INVALID_INPUT'; END IF;
  UPDATE public.hub_content_versions SET status='rejected',reviewed_by_identity_id=actor,reviewed_at=now() WHERE id IN (v.id,r.companion_id);
  next_release := public.hub_studio_draft(p_course,v.author_identity_id,v.content,r.audience,r.id);
  INSERT INTO public.hub_studio_contributors
  SELECT next_release,identity_id FROM public.hub_studio_contributors WHERE release_id=r.id ON CONFLICT DO NOTHING;
  UPDATE public.hub_studio_releases SET followup_id=next_release,review_note=p_note WHERE id=r.id;
  UPDATE public.hub_studio_releases SET review_note=p_note WHERE id=next_release;
  INSERT INTO public.hub_content_review_events(content_version_id,actor_identity_id,event_type,rationale)
  SELECT id,actor,'REJECTED',p_note FROM public.hub_content_versions WHERE id IN (v.id,r.companion_id);
  INSERT INTO public.hub_studio_notifications(recipient_id,release_id,event) VALUES(v.author_identity_id,next_release,'changes');
  RETURN jsonb_build_object('releaseId',next_release);
 END IF;

 UPDATE public.hub_content_versions SET status='archived'
 WHERE definition_kind='course' AND definition_id=p_course AND status='published';
 IF r.companion_id IS NOT NULL THEN
  UPDATE public.hub_content_versions SET status='published',reviewed_by_identity_id=actor,reviewed_at=now(),published_at=now()
  WHERE id=r.companion_id AND content->>'sourceVersionId'=v.id::text
   AND content->>'sourceFingerprint'=encode(extensions.digest(v.content::text,'sha256'),'hex');
  IF NOT FOUND THEN RAISE EXCEPTION 'HUB_TRANSLATION_INVALID'; END IF;
 END IF;
 UPDATE public.hub_content_versions SET status='published',reviewed_by_identity_id=actor,reviewed_at=now(),published_at=now() WHERE id=v.id;
 UPDATE public.hub_studio_courses SET live_release_id=r.id WHERE course_id=p_course;
 UPDATE public.hub_courses SET publication_status='published',title=v.content->>'title',updated_at=now() WHERE id=p_course;
 INSERT INTO public.hub_content_review_events(content_version_id,actor_identity_id,event_type,rationale)
 SELECT id,actor,'APPROVED',p_note FROM public.hub_content_versions WHERE id IN (v.id,r.companion_id);
 DELETE FROM public.hub_studio_audience_rules WHERE course_id=p_course;
 IF r.audience->>'mode' IN ('newHires','optional') OR coalesce((r.audience->>'futureMembers')::boolean,false) THEN
  INSERT INTO public.hub_studio_audience_rules VALUES(p_course,r.id,
   CASE WHEN r.audience->>'mode'='newHires' THEN actor ELSE r.submitted_by END,
   r.audience||jsonb_build_object('frozenTargets',to_jsonb(r.target_snapshot)));
 END IF;
 IF r.audience->>'mode'='selected' THEN
  INSERT INTO public.hub_studio_delivery(release_id,learner_id,granted_by,due_on)
  SELECT r.id,learner,r.submitted_by,(r.audience->>'dueOn')::date FROM unnest(r.target_snapshot) AS learner
  ON CONFLICT DO NOTHING;
  affected := public.hub_studio_delivery_run(r.id);
 END IF;
 INSERT INTO public.hub_studio_notifications(recipient_id,release_id,event) VALUES(v.author_identity_id,r.id,'published');
 RETURN jsonb_build_object('state','published','assigned',coalesce(affected,0),
  'excluded',(SELECT count(*) FROM public.hub_studio_delivery WHERE release_id=r.id AND status='excluded'));
END; $$;


CREATE FUNCTION public.hub_studio_optional(p_learner uuid,p_release uuid) RETURNS boolean
 LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
 SELECT EXISTS (SELECT 1 FROM public.hub_studio_audience_rules rule
  WHERE rule.release_id=p_release AND rule.configuration->>'mode'='optional'
  AND (coalesce((rule.configuration->>'allLearners')::boolean,false)
   OR rule.configuration->'frozenTargets' ? p_learner::text
   OR (coalesce((rule.configuration->>'futureMembers')::boolean,false) AND
       p_learner IN (SELECT public.hub_studio_audience(rule.authority_id,rule.configuration)))));
$$;

CREATE FUNCTION public.hub_studio_learner(p_subject text,p_release uuid DEFAULT NULL) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE learner uuid; result jsonb;
BEGIN
 learner := public.hub_require_active_role(p_subject,ARRAY['postulante']);
 SELECT coalesce(jsonb_agg(entry),'[]'::jsonb) INTO result FROM (
  SELECT r.course_id AS "courseId",r.id AS "releaseId", r.number AS "version",
   e.id AS "enrolmentId",e.required,e.studied_at AS "studiedAt",e.completed_at AS "completedAt",
   coalesce(e.completed_lessons,'{}') AS "completedLessons",
   r.companion_id IS NOT NULL AS bilingual,
   (SELECT count(*) FROM jsonb_array_elements(v.content->'modules') AS m CROSS JOIN LATERAL jsonb_array_elements(m->'lessons') AS l
    WHERE coalesce((l->>'required')::boolean,true)) AS "requiredLessons",
   (SELECT count(*) FROM jsonb_array_elements(v.content->'modules') AS m CROSS JOIN LATERAL jsonb_array_elements(m->'lessons') AS l
    WHERE coalesce((l->>'required')::boolean,true) AND (l->>'id')::uuid=ANY(e.completed_lessons)) AS "completedRequired",
   CASE WHEN p_release IS NOT NULL AND e.id IS NOT NULL THEN v.content
    ELSE v.content-'modules' END AS document
  FROM public.hub_studio_releases r JOIN public.hub_content_versions v ON v.id=r.source_id
  LEFT JOIN public.hub_studio_enrolments e ON e.release_id=r.id AND e.learner_id=learner
  WHERE (p_release IS NULL OR r.id=p_release) AND (e.id IS NOT NULL OR (v.status='published' AND public.hub_studio_optional(learner,r.id)))
  ORDER BY e.studied_at DESC NULLS LAST,r.number DESC LIMIT 200
 ) AS entry;
 RETURN result;
END; $$;

CREATE FUNCTION public.hub_studio_learning_command(p_subject text,p_release uuid,p_lesson uuid,p_choice integer,p_command text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE learner uuid; enrolment public.hub_studio_enrolments%ROWTYPE; document jsonb; lesson jsonb;
 required_lessons uuid[];
BEGIN
 learner := public.hub_require_active_role(p_subject,ARRAY['postulante']);
 SELECT * INTO enrolment FROM public.hub_studio_enrolments WHERE release_id=p_release AND learner_id=learner FOR UPDATE;
 IF NOT FOUND THEN
  IF p_command<>'start' OR NOT public.hub_studio_optional(learner,p_release) THEN RAISE EXCEPTION 'HUB_OBJECT_NOT_FOUND'; END IF;
  INSERT INTO public.hub_studio_enrolments(release_id,learner_id,required,studied_at)
  VALUES(p_release,learner,false,now()) ON CONFLICT (learner_id,release_id) DO UPDATE SET studied_at=now()
  RETURNING * INTO enrolment;
 END IF;
 IF p_command='start' THEN
  UPDATE public.hub_studio_enrolments SET studied_at=now() WHERE id=enrolment.id;
  RETURN jsonb_build_object('enrolmentId',enrolment.id);
 END IF;
 IF p_command<>'complete' THEN RAISE EXCEPTION 'HUB_INVALID_INPUT'; END IF;
 SELECT v.content INTO document FROM public.hub_studio_releases r
 JOIN public.hub_content_versions v ON v.id=r.source_id WHERE r.id=p_release;
 SELECT l INTO lesson FROM jsonb_array_elements(document->'modules') AS m
 CROSS JOIN LATERAL jsonb_array_elements(m->'lessons') AS l WHERE l->>'id'=p_lesson::text;
 IF lesson IS NULL THEN RAISE EXCEPTION 'HUB_OBJECT_NOT_FOUND'; END IF;
 IF nullif(lesson->>'question','') IS NOT NULL AND (lesson->>'answer')::integer IS DISTINCT FROM p_choice THEN
  RETURN jsonb_build_object('passed',false);
 END IF;
 SELECT coalesce(array_agg((l->>'id')::uuid),'{}') INTO required_lessons FROM jsonb_array_elements(document->'modules') AS m
 CROSS JOIN LATERAL jsonb_array_elements(m->'lessons') AS l WHERE coalesce((l->>'required')::boolean,true);
 IF NOT p_lesson=ANY(enrolment.completed_lessons) THEN enrolment.completed_lessons:=array_append(enrolment.completed_lessons,p_lesson); END IF;
 UPDATE public.hub_studio_enrolments SET completed_lessons=enrolment.completed_lessons,studied_at=now(),
  completed_at=coalesce(completed_at, CASE WHEN required_lessons<@enrolment.completed_lessons THEN now() END) WHERE id=enrolment.id;
 RETURN jsonb_build_object('passed',true,'courseComplete',required_lessons<@enrolment.completed_lessons);
END; $$;

CREATE FUNCTION public.hub_studio_new_hire() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
 IF NEW.studio_new_hire AND NEW.status='active' AND (NOT OLD.studio_new_hire OR OLD.status<>'active')
 AND public.hub_is_active_learner(NEW.id) THEN
  INSERT INTO public.hub_studio_enrolments(release_id,learner_id)
  SELECT release_id,NEW.id FROM public.hub_studio_audience_rules WHERE configuration->>'mode'='newHires'
  ON CONFLICT (learner_id,release_id) DO UPDATE SET required=true;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER hub_studio_assign_new_hire AFTER UPDATE OF studio_new_hire,status ON public.hub_identities
 FOR EACH ROW EXECUTE FUNCTION public.hub_studio_new_hire();

CREATE FUNCTION public.hub_studio_follow_cohort() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE learner uuid;
BEGIN
 SELECT identity_id INTO learner FROM public.hub_enrolments WHERE id=NEW.enrolment_id AND status<>'withdrawn';
 IF learner IS NOT NULL THEN
  INSERT INTO public.hub_studio_enrolments(release_id,learner_id,due_on)
  SELECT release_id,learner,(configuration->>'dueOn')::date FROM public.hub_studio_audience_rules
  WHERE configuration->>'mode'='selected' AND (configuration->>'futureMembers')::boolean
  AND configuration->'cohortIds' ? NEW.cohort_id::text AND public.hub_can_support_learner(authority_id,learner)
  ON CONFLICT (learner_id,release_id) DO UPDATE SET required=true;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER hub_studio_follow_cohort_member AFTER INSERT ON public.hub_cohort_members
 FOR EACH ROW EXECUTE FUNCTION public.hub_studio_follow_cohort();

CREATE FUNCTION public.hub_studio_assignment_report(p_subject text,p_after uuid DEFAULT NULL) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE actor uuid; result jsonb;
BEGIN
 actor := public.hub_require_active_role(p_subject,ARRAY['admin','trainer']);
 WITH matches AS (
  SELECT e.id,i.display_name AS "learnerName",r.course_id AS "courseId",v.content->>'title' AS "courseTitle",
   r.number AS "version",CASE WHEN e.completed_at IS NOT NULL THEN 'completed'
    WHEN e.due_on<CURRENT_DATE THEN 'overdue' WHEN e.studied_at IS NOT NULL THEN 'in_progress' ELSE 'assigned' END AS status,
   e.completed_at AS "completedAt",e.due_on AS "dueOn"
  FROM public.hub_studio_enrolments e JOIN public.hub_studio_releases r ON r.id=e.release_id
  JOIN public.hub_content_versions v ON v.id=r.source_id JOIN public.hub_identities i ON i.id=e.learner_id
  WHERE (p_after IS NULL OR e.id>p_after) AND public.hub_can_support_learner(actor,e.learner_id)
  ORDER BY e.id LIMIT 51
 )
 SELECT jsonb_build_object('assignments',coalesce((SELECT jsonb_agg(entry) FROM (SELECT * FROM matches LIMIT 50) AS entry),'[]'::jsonb),
  'nextCursor',CASE WHEN (SELECT count(*) FROM matches)>50 THEN (SELECT id FROM matches ORDER BY id OFFSET 49 LIMIT 1) END,
  'excluded',coalesce((SELECT jsonb_agg(entry) FROM (
   SELECT d.release_id AS "releaseId",r.course_id AS "courseId",v.content->>'title' AS "courseTitle"
   FROM public.hub_studio_delivery d JOIN public.hub_studio_releases r ON r.id=d.release_id
   JOIN public.hub_content_versions v ON v.id=r.source_id
   WHERE d.status='excluded' AND (d.granted_by=actor OR public.hub_has_staff_role(actor,'admin')) LIMIT 50
  ) AS entry),'[]'::jsonb)) INTO result;
 RETURN result;
END; $$;

CREATE FUNCTION public.hub_studio_audience_options(p_subject text,p_search text DEFAULT '',p_selected uuid[] DEFAULT '{}') RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE actor uuid; people jsonb; cohorts jsonb; reviewers jsonb;
BEGIN
 actor := public.hub_require_active_role(p_subject,ARRAY['admin','trainer']);
 SELECT coalesce(jsonb_agg(entry),'[]'::jsonb) INTO people FROM (
  SELECT id,display_name AS label FROM public.hub_identities i WHERE public.hub_can_support_learner(actor,i.id)
  AND (p_search='' OR id=ANY(p_selected) OR position(lower(p_search) in lower(coalesce(display_name,'')||' '||coalesce(username,'')))>0)
  ORDER BY (id=ANY(p_selected)) DESC,display_name LIMIT 140
 ) AS entry;
 SELECT coalesce(jsonb_agg(entry),'[]'::jsonb) INTO cohorts FROM (
  SELECT id,title AS label FROM public.hub_cohorts c
  WHERE (public.hub_has_staff_role(actor,'admin') OR c.created_by=actor OR
   EXISTS(SELECT 1 FROM public.hub_cohort_support_grants g WHERE g.cohort_id=c.id AND g.trainer_id=actor))
  AND (p_search='' OR id=ANY(p_selected) OR position(lower(p_search) in lower(title))>0) ORDER BY (id=ANY(p_selected)) DESC,title LIMIT 50
 ) AS entry;
 SELECT coalesce(jsonb_agg(entry),'[]'::jsonb) INTO reviewers FROM (
  SELECT id,display_name AS label FROM public.hub_identities i WHERE id<>actor
   AND status='active' AND public.hub_has_staff_role(i.id,'admin') ORDER BY display_name LIMIT 40
 ) AS entry;
 RETURN jsonb_build_object('people',people,'cohorts',cohorts,'reviewers',reviewers,'administrator',public.hub_has_staff_role(actor,'admin'));
END; $$;

REVOKE EXECUTE ON FUNCTION public.hub_studio_draft(uuid,uuid,jsonb,jsonb,uuid), public.hub_studio_audience(uuid,jsonb),
 public.hub_studio_delivery_run(uuid), public.hub_studio_staff(text,uuid),
 public.hub_studio_command(text,text,uuid,uuid,integer,jsonb,jsonb,text,uuid), public.hub_studio_optional(uuid,uuid),
 public.hub_studio_learner(text,uuid), public.hub_studio_learning_command(text,uuid,uuid,integer,text), public.hub_studio_new_hire(),
 public.hub_studio_follow_cohort(), public.hub_studio_assignment_report(text,uuid), public.hub_studio_audience_options(text,text,uuid[])
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.hub_studio_staff(text,uuid), public.hub_studio_command(text,text,uuid,uuid,integer,jsonb,jsonb,text,uuid),
 public.hub_studio_learner(text,uuid), public.hub_studio_learning_command(text,uuid,uuid,integer,text),
 public.hub_studio_assignment_report(text,uuid), public.hub_studio_audience_options(text,text,uuid[]) TO service_role;


CREATE FUNCTION public.hub_studio_media_access(p_subject text,p_asset uuid) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE learner uuid; asset public.hub_media_assets%ROWTYPE;
BEGIN
 learner := public.hub_require_active_role(p_subject,ARRAY['postulante']);
 SELECT * INTO asset FROM public.hub_media_assets WHERE id=p_asset AND status IN ('published','retired');
 IF NOT FOUND OR NOT EXISTS (
  SELECT 1 FROM public.hub_studio_enrolments e JOIN public.hub_studio_releases r ON r.id=e.release_id
  JOIN public.hub_content_versions v ON v.id=r.source_id
  CROSS JOIN LATERAL jsonb_array_elements(v.content->'modules') AS m
  CROSS JOIN LATERAL jsonb_array_elements(m->'lessons') AS l
  WHERE e.learner_id=learner AND (l->>'assetId'=p_asset::text OR v.content->>'coverAssetId'=p_asset::text)
 ) THEN RAISE EXCEPTION 'HUB_OBJECT_NOT_FOUND'; END IF;
 RETURN to_jsonb(asset);
END; $$;

REVOKE EXECUTE ON FUNCTION public.hub_studio_media_access(text,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.hub_studio_media_access(text,uuid) TO service_role;


CREATE FUNCTION public.hub_studio_audience_preview(p_subject text,p_configuration jsonb) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE actor uuid;
BEGIN
 actor := public.hub_require_active_role(p_subject,ARRAY['admin','trainer']);
 RETURN jsonb_build_object('count',(SELECT count(*) FROM public.hub_studio_audience(actor,p_configuration)));
END; $$;
REVOKE EXECUTE ON FUNCTION public.hub_studio_audience_preview(text,jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.hub_studio_audience_preview(text,jsonb) TO service_role;
