CREATE TABLE public.hub_learning_resume (
  identity_id uuid NOT NULL REFERENCES public.hub_identities(id) ON DELETE CASCADE,
  kind text NOT NULL,
  scope_id uuid NOT NULL,
  module_id uuid,
  item_id uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (identity_id, kind, scope_id),
  CHECK ((kind = 'module' AND module_id IS NOT NULL) OR (kind = 'studio' AND module_id IS NULL))
);

COMMENT ON COLUMN public.hub_learning_resume.scope_id IS 'Legacy course ID or Studio release ID, according to kind.';
COMMENT ON COLUMN public.hub_learning_resume.item_id IS 'Activity ID or lesson ID, according to kind.';

CREATE INDEX hub_learning_resume_latest_idx ON public.hub_learning_resume (identity_id, updated_at DESC);
ALTER TABLE public.hub_learning_resume ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hub_learning_resume FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.hub_learning_resume TO service_role;
