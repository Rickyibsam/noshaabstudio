-- Link every generated media file to a rights ledger entry.
-- New generated outputs start as unknown and cannot be downloaded until reviewed.
ALTER TABLE public.media_assets
  ADD COLUMN IF NOT EXISTS source_asset_id uuid
  REFERENCES public.source_assets(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS media_assets_source_asset_idx
  ON public.media_assets(workspace_id, source_asset_id);