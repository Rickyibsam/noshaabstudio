-- Backfill legacy media into the rights ledger as UNKNOWN.
-- Existing files remain stored, but downloads stay blocked until a rights review.
INSERT INTO public.source_assets(workspace_id,title,source_channel,asset_kind,rights_status,allowed_platforms,rights_notes,created_by)
SELECT m.workspace_id,
       m.file_name || ' · ' || m.id::text,
       'Legacy media awaiting rights review',
       CASE WHEN m.mime_type LIKE 'video/%' THEN 'video'
            WHEN m.mime_type LIKE 'audio/%' THEN 'audio'
            WHEN m.mime_type LIKE 'image/%' THEN 'image'
            ELSE 'other' END,
       'unknown',
       ARRAY['youtube']::text[],
       'Existing media file. Verify ownership, licence or permission before export or publishing.',
       'migration-0006'
FROM public.media_assets m
WHERE m.source_asset_id IS NULL;

UPDATE public.media_assets m
SET source_asset_id=a.id
FROM public.source_assets a
WHERE m.source_asset_id IS NULL
  AND a.workspace_id=m.workspace_id
  AND a.title=m.file_name || ' · ' || m.id::text
  AND a.created_by='migration-0006';

INSERT INTO public.asset_rights_events(workspace_id,source_asset_id,event_type,details)
SELECT a.workspace_id,a.id,'created',jsonb_build_object('reason','legacy_media_rights_backfill')
FROM public.source_assets a
WHERE a.created_by='migration-0006';