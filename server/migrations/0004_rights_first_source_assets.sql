-- Rights-first YouTube workflow. Apply only to the Noshaab Studio Neon database.
-- This migration is additive and does not modify existing publishing or media records.

CREATE TABLE IF NOT EXISTS public.source_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  title text NOT NULL,
  source_url text,
  source_channel text,
  source_published_at timestamptz,
  asset_kind text NOT NULL DEFAULT 'video' CHECK (asset_kind IN ('video','audio','image','music','script','other')),
  rights_status text NOT NULL DEFAULT 'unknown'
    CHECK (rights_status IN ('original','public_domain','creative_commons','permission_granted','licensed','blocked','unknown')),
  licence_name text,
  licence_url text,
  permission_evidence_url text,
  attribution_text text,
  allowed_platforms text[] NOT NULL DEFAULT ARRAY['youtube']::text[],
  territory text,
  valid_until timestamptz,
  rights_notes text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (source_url IS NULL OR source_url ~ '^https?://'),
  CHECK (licence_url IS NULL OR licence_url ~ '^https?://'),
  CHECK (permission_evidence_url IS NULL OR permission_evidence_url ~ '^https?://')
);

CREATE INDEX IF NOT EXISTS source_assets_workspace_created_idx
  ON public.source_assets(workspace_id, created_at DESC);
CREATE INDEX IF NOT EXISTS source_assets_rights_status_idx
  ON public.source_assets(workspace_id, rights_status);

CREATE TABLE IF NOT EXISTS public.asset_rights_events (
  id bigserial PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  source_asset_id uuid NOT NULL REFERENCES public.source_assets(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('created','rights_reviewed','rights_changed','blocked','cleared','expired','used_in_export','removed')),
  actor_user_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS asset_rights_events_asset_idx
  ON public.asset_rights_events(workspace_id, source_asset_id, created_at DESC);

-- A source is eligible only when its rights basis is explicit and still valid.
CREATE OR REPLACE FUNCTION public.noshaab_asset_rights_cleared(
  p_workspace_id uuid,
  p_source_asset_id uuid,
  p_platform text DEFAULT 'youtube'
) RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.source_assets a
    WHERE a.id = p_source_asset_id
      AND a.workspace_id = p_workspace_id
      AND a.rights_status IN ('original','public_domain','creative_commons','permission_granted','licensed')
      AND p_platform = ANY(a.allowed_platforms)
      AND (a.valid_until IS NULL OR a.valid_until > now())
      AND (
        (a.rights_status = 'public_domain' OR (a.rights_status = 'original' AND NULLIF(BTRIM(a.source_channel),'') IS NOT NULL))
        OR (a.rights_status = 'creative_commons' AND a.licence_name IS NOT NULL AND a.licence_url IS NOT NULL)
        OR (a.rights_status IN ('permission_granted','licensed') AND (a.permission_evidence_url ~ '^https://' OR a.licence_url ~ '^https://'))
      )
  );
$$;

COMMENT ON TABLE public.source_assets IS 'Rights ledger for source media; discovery does not grant reuse permission.';
COMMENT ON TABLE public.asset_rights_events IS 'Audit trail for rights reviews and asset use.';

ALTER TABLE public.publish_reviews ADD COLUMN IF NOT EXISTS source_asset_id uuid REFERENCES public.source_assets(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS publish_reviews_source_asset_idx ON public.publish_reviews(workspace_id, source_asset_id);
