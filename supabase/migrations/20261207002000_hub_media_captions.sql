CREATE TABLE public.hub_media_captions (
  asset_id uuid NOT NULL REFERENCES public.hub_media_assets(id) ON DELETE CASCADE,
  locale text NOT NULL CHECK (locale IN ('en','es')),
  vtt text NOT NULL CHECK (octet_length(vtt) <= 30000 AND vtt ~ '^WEBVTT([[:space:]]|$)'),
  PRIMARY KEY (asset_id, locale)
);

ALTER TABLE public.hub_media_captions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hub_media_captions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.hub_media_captions TO service_role;

-- Store reviewed caption text with the exact video version in the same registration transaction.
ALTER FUNCTION public.hub_media_command(text,text,uuid,jsonb,text) RENAME TO hub_media_command_before_captions;
REVOKE ALL ON FUNCTION public.hub_media_command_before_captions(text,text,uuid,jsonb,text) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.hub_media_command(p_external_subject text,p_command text,p_asset_id uuid,p_metadata jsonb,p_idempotency_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  caption_tracks jsonb := p_metadata->'captions';
  asset jsonb;
BEGIN
  IF caption_tracks IS NOT NULL THEN
    IF p_command IS DISTINCT FROM 'create' OR coalesce(p_metadata->>'mimeType','') NOT IN ('video/mp4','video/webm')
      OR jsonb_typeof(caption_tracks) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'HUB_INVALID_INPUT';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_each(caption_tracks) AS track(locale, vtt)
      WHERE locale NOT IN ('en','es') OR jsonb_typeof(vtt) IS DISTINCT FROM 'string'
        OR octet_length(vtt #>> '{}') > 30000 OR (vtt #>> '{}') !~ '^WEBVTT([[:space:]]|$)'
    ) THEN
      RAISE EXCEPTION 'HUB_INVALID_INPUT';
    END IF;
  END IF;

  asset := public.hub_media_command_before_captions(p_external_subject,p_command,p_asset_id,p_metadata,p_idempotency_key);

  IF caption_tracks IS NOT NULL THEN
    INSERT INTO public.hub_media_captions(asset_id,locale,vtt)
    SELECT (asset->>'id')::uuid, locale, vtt FROM jsonb_each_text(caption_tracks) AS track(locale,vtt)
    ON CONFLICT (asset_id,locale) DO NOTHING;
  END IF;
  RETURN asset;
END; $$;

REVOKE ALL ON FUNCTION public.hub_media_command(text,text,uuid,jsonb,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hub_media_command(text,text,uuid,jsonb,text) TO service_role;
