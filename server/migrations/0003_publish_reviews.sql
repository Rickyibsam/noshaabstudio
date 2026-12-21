-- Approval-gated publishing queue.
-- Apply only to the Noshaab Studio database; never to OIKOS ERP.
CREATE TABLE IF NOT EXISTS public.publish_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  media_asset_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE RESTRICT,
  integration_id uuid NOT NULL REFERENCES public.integrations(id) ON DELETE RESTRICT,
  platform text NOT NULL DEFAULT 'youtube' CHECK (platform IN ('youtube')),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 100),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 5000),
  tags jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(tags) = 'array'),
  category_id text,
  privacy_status text NOT NULL DEFAULT 'private' CHECK (privacy_status IN ('private','unlisted','public')),
  made_for_kids boolean NOT NULL DEFAULT false,
  scheduled_at timestamptz,
  status text NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review','approved','rejected','uploading','uploaded','scheduled','published','failed')),
  approved_by text,
  approved_at timestamptz,
  published_video_id text,
  uploaded_at timestamptz,
  published_url text,
  failure_reason text,
  upload_attempts integer NOT NULL DEFAULT 0 CHECK (upload_attempts >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  CHECK (
    (status NOT IN ('approved','uploading','uploaded','scheduled','published') OR (approved_by IS NOT NULL AND approved_at IS NOT NULL))
  ),
  CHECK (
    (status NOT IN ('uploaded','scheduled','published') OR (published_video_id IS NOT NULL AND published_url IS NOT NULL AND uploaded_at IS NOT NULL))
  )
);

CREATE INDEX IF NOT EXISTS publish_reviews_workspace_status_created_idx
  ON public.publish_reviews(workspace_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS publish_reviews_approved_schedule_idx
  ON public.publish_reviews(scheduled_at)
  WHERE status = 'approved';

CREATE UNIQUE INDEX IF NOT EXISTS publish_reviews_published_video_id_idx
  ON public.publish_reviews(published_video_id)
  WHERE published_video_id IS NOT NULL;
