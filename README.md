# Noshaabstudio

Noshaabstudio is a bilingual (English/Urdu) YouTube story-production workspace for developing stories, scripts, narration, videos, and publishing workflows.

## Deployment

The frontend is deployed as a Render Static Site from the `main` branch.

- Build command: `npm install && npm run build`
- Publish directory: `dist`
- Live site: https://noshaabstudio.onrender.com

Render automatically builds and deploys each commit pushed to `main`.

## Local development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Authentication

Neon Managed Auth (Better Auth) is provisioned on the separate Noshaabstudio Neon project. The Vite frontend reads the public Auth URL from `VITE_NEON_AUTH_URL`.

Set this variable in the Render Static Site environment:

- `VITE_NEON_AUTH_URL` — Neon Auth base URL for the Noshaabstudio production branch.

Never put database connection strings, server secrets, or private API keys in `VITE_*` variables or committed source files.

## YouTube publishing requirements

The approval-gated YouTube publishing feature is delivered through a separate database migration and server-side credentials. Before enabling it in production, configure these environment variables on the Render API service:

- `YOUTUBE_CLIENT_ID`
- `YOUTUBE_CLIENT_SECRET`
- `TOKEN_ENCRYPTION_KEY` — 64 hexadecimal characters (32 bytes), matching the key used to encrypt the existing integration credentials.

Apply `server/migrations/0003_publish_reviews.sql` to the Noshaab Studio Neon database only after reviewing the migration. Do not run it against OIKOS ERP. Reconnect YouTube accounts to grant the YouTube Analytics read-only scope. Test with a private/unlisted upload before allowing public publishing. Every upload still requires an explicit workspace-owner approval in Publisher.

## Current capabilities

- Responsive creator dashboard with English/Urdu interface toggle.
- Curated Story Ideas and a template-based Script Writer.
- Story Library with local browser draft create/edit/delete/search.
- Neon Auth sign-up and sign-in foundation.
- Free anonymous cloud AI story-script generation through OVHcloud AI Endpoints (Qwen), with rate-limit handling; no AI API key or paid AI credits are required for this default script-generation path.
- Dedicated Kids & Nursery Rhymes Studio: choose a topic, generate an original age-appropriate script and music brief, build a scene-by-scene storyboard, save the project, and queue visuals, voice, final video and thumbnail jobs. The interface distinguishes previews and queued work from verified generated assets.
- Browser video exports can include a newly synthesized, royalty-free background music bed with selectable playful, lullaby, adventure, or calm moods. This is a simple generated instrumental layer, not a full AI-composed song.
- Optional [MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo)-inspired multi-provider stock-footage path in the Colab worker: Coverr, Pixabay, or Pexels video search with FFmpeg assembly; Coverr and Pixabay keys are alternatives while new Pexels key issuance is paused. The existing Wan GPU path remains the fallback. Free Edge TTS narration is preferred with local eSpeak-NG fallback.
- YouTube OAuth and production publishing still require an approved Google OAuth application; video production workers are not yet independent of the existing optional Kaggle worker.
- YouTube publishing review workflow: select a private media asset and connected channel, prepare metadata, preview the exact video, and submit it for owner approval. The upload route is owner-gated and uses the YouTube resumable upload API.
- YouTube Analytics read-only reporting for the selected connected channel, subject to Google OAuth scope approval and channel reporting availability.
- AI YouTube SEO metadata generation for titles, descriptions, tags, and hashtags, with human review before publishing.
- YouTube Analytics daily channel reports and top-video rankings for the selected channel; reporting data can be delayed and some metrics may be unavailable.
- Scheduled YouTube uploads are created privately and become public at the requested publish time; scheduled requests must be marked Public in the review form.

## Next milestones

- Secure workspace membership and cloud story persistence in Neon.
- Story scene editor and production status workflow.
- Activate and verify a compatible free GPU worker for ComfyUI image generation and Wan 2.1 video generation; complete the downloadable voice and original singing pipeline; verify final MP4 and thumbnail assets.
- YouTube OAuth, publishing, and analytics.

## Database

The Neon project named `Noshaabstudio` is separate from OIKOS ERP. Never apply Noshaabstudio migrations to OIKOS.
