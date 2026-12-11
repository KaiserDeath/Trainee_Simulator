-- An empty roster leaves the account-restricted Studio pilot closed.
ALTER TABLE public.hub_identities ADD COLUMN studio_pilot boolean NOT NULL DEFAULT false;

CREATE FUNCTION public.hub_studio_pilot_scope(p_subject text, p_course uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  actor uuid;
BEGIN
  actor := public.hub_require_active_role(p_subject, ARRAY['admin','trainer']);
  IF NOT EXISTS (SELECT 1 FROM public.hub_identities WHERE id=actor AND studio_pilot) THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object(
    'reviewers', ARRAY(SELECT i.id FROM public.hub_identities i
      WHERE i.studio_pilot AND i.status='active' AND public.hub_has_staff_role(i.id,'admin')),
    'courses', ARRAY(SELECT c.course_id FROM public.hub_studio_courses c
      JOIN public.hub_identities i ON i.id=c.created_by
      WHERE i.studio_pilot AND (p_course IS NULL OR c.course_id=p_course))
  );
END;
$$;
REVOKE ALL ON FUNCTION public.hub_studio_pilot_scope(text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hub_studio_pilot_scope(text,uuid) TO service_role;

CREATE FUNCTION public.hub_studio_limit_pilot_review_notifications()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW.event='review' AND EXISTS (
    SELECT 1 FROM public.hub_studio_releases r
    JOIN public.hub_identities i ON i.id=r.submitted_by
    WHERE r.id=NEW.release_id AND i.studio_pilot
  ) AND NOT EXISTS (
    SELECT 1 FROM public.hub_identities WHERE id=NEW.recipient_id AND studio_pilot
  ) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.hub_studio_limit_pilot_review_notifications() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER hub_studio_pilot_review_notifications BEFORE INSERT ON public.hub_studio_notifications
FOR EACH ROW EXECUTE FUNCTION public.hub_studio_limit_pilot_review_notifications();
