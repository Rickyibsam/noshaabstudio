# NOSHAAB STUDIO — Rights-First YouTube Growth Rebuild

## Product direction
Replace the old story-first / external-worker automation model with a rights-first YouTube research, repurposing, original-editing, and publishing workspace. Keep the existing production site and API online while the replacement is built and tested on a feature branch.

## Non-negotiable rules
- Never remove, obscure, or bypass Content ID, copyright notices, watermarks, or platform enforcement.
- Never download/re-upload third-party copyrighted videos without documented permission or a valid licence.
- Each source asset must carry a rights record: owner/source URL, licence or permission basis, allowed platforms, attribution text, expiry/territory limits, and proof/notes.
- If rights are unclear, block export and publishing until the user supplies permission or replaces the asset.
- Do not promise rankings, virality, or fast monetization. Optimize for audience fit, original value, retention, and policy compliance.
- Publishing is approval-gated; private/unlisted test first; public publishing requires explicit approval.

## New end-to-end workflow
1. **Discover** — research channels, topics, long-form videos, trend signals, and audience questions. Store source URL, channel, title, published date, and research notes. Discovery does not imply reuse rights.
2. **Rights desk** — classify every candidate as original, public domain, Creative Commons (validate exact licence and attribution), permission granted, or blocked/unknown.
3. **Select & plan** — user selects a video/topic; create a source brief and an original transformation plan (commentary, critique, education, explanation, comparison, or independently scripted summary).
4. **Create long-form** — generate original script/voice/graphics and edit using owned/licensed footage; preserve citations/attribution and rights metadata.
5. **Create Shorts** — select meaningful segments from the user's own finished long-form video or other cleared assets; re-edit vertically with new hook, context, captions, narration and pacing. Do not merely crop and repost another creator's work.
6. **Preflight** — check asset rights, music licence, attribution, claims-risk checklist, aspect ratio, audio, captions, metadata, and duplicate/reused-content risk.
7. **Publish** — upload privately/unlisted for review, show exact preview and metadata, then require owner approval before public release.
8. **Learn** — track impressions, CTR, average view duration, retention, viewed-vs-swiped-away, subscribers, and returning viewers; use findings for next original content.

## MVP screens
- Research Radar
- Source & Rights Library
- Video Brief / Original Script
- Long Video Editor
- Shorts Studio
- Copyright & Policy Preflight
- Publisher & Approval Queue
- Analytics & Experiments
- Settings / Connected Channels

## Engineering priorities
- Retain current authentication and database until replacement migrations are reviewed.
- Add a server-side rights ledger and source-asset records before enabling downloads/imports.
- Add ingestion only for official APIs, user-provided files, or sources with explicit reuse permission; no scraping/download bypass.
- Build a deterministic editing pipeline around FFmpeg for user-owned/licensed assets; separate optional AI generation from core workflow.
- Keep providers optional and free-tier-first; never silently consume paid credits.
- Preserve channel OAuth tokens server-side and least-privilege scopes.
- Add audit logs for rights decisions, approvals, uploads, and takedowns.
- Add tests for blocked assets, licence expiry, attribution, private-first uploads, approval gates, and analytics ingestion.

## Rollout / safety
- Do not delete the existing Render services, Neon database, credentials, or published YouTube videos during rebuild.
- Do not auto-publish or cancel existing channel content as part of code deployment.
- Keep the existing production site available until the new workflow passes build, API, rights-gate, and private-upload tests.
- Cut over only after user review and explicit approval.
