# Noshaab Studio — Channel Automation Delivery Plan

## Product decisions

- Automation mode: full automation for research, scripting, asset generation, editing, metadata preparation, scheduling preparation, analytics collection, and recommendations.
- Publishing mode: mandatory human review. No platform upload may occur until an authenticated workspace owner explicitly approves the exact media asset, destination account, title, description, visibility, and publish time.
- Preserve the existing application, Neon workspace data, media assets, integrations, and production queue. No destructive schema changes or production database writes are part of this plan.

## Verified baseline on 2026-12-21

- Repository: `Rickyibsam/noshaabstudio`; default branch: `main`.
- Frontend: React + Vite + TypeScript; Render static site.
- Backend: Node.js API on Render, PostgreSQL via Neon, Neon Auth JWT verification.
- Existing features include story ideas, script generation, story library, browser voice preview, browser storyboard render, media library, production queue, and social account connection UI.
- YouTube OAuth callback can store multiple channel accounts with encrypted credentials when server-side OAuth credentials and token encryption are configured.
- Meta Facebook/Instagram OAuth foundation and TikTok basic profile OAuth foundation exist. Bilibili is explicitly blocked pending approved Open Platform credentials.
- Wan 2.1 Colab worker integration exists, but is disabled by default. Live GPU inference and full production upload have not been verified.
- The Kaggle worker already renders multi-shot sequences (3 shots for Shorts, 4 for long-form, and 1 for visuals) and concatenates them into an MP4. Each shot is currently 49 frames at 16 fps, so these are short prototypes (about 9 seconds for Shorts and 12 seconds for long-form), not production-length videos. The backend worker claim list was missing the supported `visuals`, `voice`, and `thumbnail` types; PR #18 expands it. Narration is generated as a separate audio asset and is not yet mixed into the video; subtitles, music/SFX integration, production-length scene planning, and an always-on worker remain incomplete.
- The Publisher and Analytics screens are still placeholders. No complete YouTube upload, scheduling, or analytics-report workflow is currently implemented.
- Current YouTube OAuth scopes include `youtube.readonly` and `youtube.upload`; analytics-specific access and reporting are not implemented.
- An open browser-playback CI PR exists (#11); it must be reconciled with current main before merging. Do not assume it is merged or that its tests passed.

## Required end-to-end workflow

1. Discover topics and keywords; retain source links, timestamps, and research notes.
2. Generate an original script, storyboard, scene prompts, narration, music/SFX brief, subtitles, title, description, tags, chapters, and thumbnail.
3. Render long-form and vertical Shorts; validate container, codec, duration, dimensions, audio, and first/last frame decoding.
4. Store all generated assets in the private workspace media library and link them to the story and production job.
5. Create a publishing review record containing the exact asset, platform, connected account, metadata, visibility, and optional schedule.
6. Keep the record in `pending_review`; no worker may claim or publish it.
7. An authorized workspace owner reviews the video and metadata and explicitly approves or rejects it.
8. Only after approval may a publishing worker upload it. Record platform video ID, URL, status, errors, retry count, and timestamps.
9. Collect permitted channel/video analytics and produce daily/weekly/monthly reports and next-content recommendations.

## Delivery phases and acceptance criteria

### A. Baseline and regression safety
- Reconcile open PR #11 with current main and run build plus real-browser playback tests.
- Add API unit/integration tests for authentication, workspace isolation, OAuth state, queue transitions, and media ownership.
- Verify no existing story, media, integration, or queue feature regresses.

### B. Approval-gated publishing
- Add a workspace-scoped publishing review model and migration.
- Add list/create/reject/approve endpoints with owner-only approval; submitted metadata is immutable so a changed request must be resubmitted.
- Require the approved asset and connected account to belong to the same workspace.
- Freeze or version the metadata that was approved; edits invalidate approval.
- Ensure generic production workers cannot claim publish jobs and cannot bypass the approval state.
- Keep production rollout gated on the migration, OAuth configuration, and a private/unlisted test upload; the feature branch does not change production services.

### C. YouTube publishing
- Implement resumable upload, token refresh, account selection, privacy settings, and scheduled publish time. Idempotency, retry reconciliation, and post-upload processing-state synchronization remain required.
- Store the returned YouTube video ID and URL.
- Never upload without a matching approved review record.
- Test with a private/unlisted test video and a dedicated authorized channel before enabling public publishing.

### D. Analytics and growth intelligence
- Add the required YouTube Analytics API scopes and consent flow. The current branch adds daily channel metrics for views, engaged views, watch time, average view duration/percentage, likes, comments, shares, and subscriber changes; data may lag and some reports can be limited.
- Collect views, watch time, average view duration, impressions/CTR where available, traffic sources, geography, subscriber changes, and Shorts metrics where supported.
- Clearly distinguish unavailable metrics from zero values.
- Generate topic, retention, title, thumbnail, and publishing-time recommendations; never promise virality.

### E. Production and distribution
- Finish richer multi-scene long-form assembly, mix generated narration into video, add subtitles and music/SFX, improve thumbnail generation, and validate MP4 duration/codec/audio/frames before media storage.
- Add a persistent cloud worker and scheduler; free notebook sessions are not an always-on service.
- Complete Facebook/Instagram publishing permissions and workflows; TikTok publishing requires its approved Content Posting API scopes. Bilibili requires platform approval and credentials.
- Add monitoring, failure alerts, rate limits, quota visibility, and operational runbooks.

## Security and release gates

- OAuth secrets, refresh tokens, database URLs, worker tokens, and encryption keys stay server-side and out of Git.
- Use least-privilege OAuth scopes and encrypted token storage.
- Enforce workspace isolation on every account, review, media, and analytics query.
- Use explicit owner approval for every upload; approval is bound to one exact asset and metadata version.
- Do not run production migrations or enable production workers as part of an unreviewed PR.
- No live GPU generation, external upload, or analytics access is reported as successful until it is exercised against an authorized test account and the result is recorded.

## Current implementation status on the feature branch

Implemented in PR #18 (not merged or deployed):
- Workspace-scoped YouTube publishing review schema and authenticated list/create/reject/approve routes.
- Owner-only approval; generic GPU workers cannot claim publishing jobs.
- Encrypted server-side credential decryption, refresh-token renewal, and preservation of an existing refresh token on reconnect.
- Resumable YouTube upload with title, description, tags, category, privacy, made-for-kids declaration, and scheduled publish time.
- Publisher UI with video preview, AI-generated SEO metadata (title, description, tags, hashtags), and review of the exact metadata before approval.
- YouTube Analytics read-only OAuth scope, selected-channel daily and top-video reports, and an analytics dashboard with views, engaged views, watch time, average view duration/percentage, engagement counts, and subscriber changes.
- CI policy tests for review gating, workspace/account binding, selected-channel analytics, OAuth scope formatting, and scheduled publishing.

Not yet verified or complete:
- PR #18 is still a draft. Its migration has not been applied to Neon and no production deployment has been made.
- The live Google OAuth application must be configured/approved for the analytics scope; existing connected accounts may need to reconnect.
- No live YouTube upload or scheduled publication has been tested with an authorized channel.
- Upload idempotency/reconciliation, post-upload processing-state polling, Shorts-specific analytics, and end-to-end API/database integration tests remain pending.
- Wan GPU generation has a multi-shot prototype, but live GPU inference is not verified. Narration is still a separate asset rather than a mixed video track; subtitles/music/SFX, persistent worker scheduling, and other-platform publishing remain separate workstreams.

This document tracks delivery status; passing static CI does not prove that external OAuth, YouTube upload, scheduled publication, or live GPU inference works in production.
