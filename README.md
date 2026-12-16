# Noshaabstudio — Phase 1 Foundation

Noshaabstudio is a bilingual (English/Urdu) YouTube story-production workspace. This repository contains the Phase 1 frontend foundation, not a finished automated video-production or publishing service.

## Included
- Responsive dark-and-gold creator dashboard
- English / Urdu interface toggle
- Story Library with create-draft interaction
- Workflow overview and scaffolded Ideas, Voice, Video, Publisher, Analytics, and Settings areas
- Starter PostgreSQL schema for a separate Noshaabstudio Neon database
- React + TypeScript + Vite
- GitHub Actions build verification and Cloudflare Pages deployment workflow

## Local development
```bash
npm install
npm run dev
``

## Build
```bash
npm run build
``

## Cloudflare Pages
The repository includes `.github/workflows/deploy-cloudflare.yml`. On pushes to `main`, it builds the Vite app and deploys `dist/` to the Cloudflare Pages project `noshaabstudio`.

Add these repository secrets under **Settings → Secrets and variables → Actions**:
- `CLOUDFLARE_API_TOKEN` — token with Cloudflare Pages edit permissions.
- `CLOUDFLARE_ACCOUNT_ID` — your Cloudflare account ID.

No Cloudflare credentials belong in source files. If the secrets are absent, the build runs but deployment is skipped.

## Current limitations
- Authentication and workspace access control are not implemented.
- Story drafts are held in browser memory and are not yet persisted to Neon.
- Voice generation, video rendering, YouTube OAuth, and automatic publishing are not implemented.
- Dashboard metrics are preview data.

## Database
`database/schema.sql` is a starter schema for the separate Noshaabstudio Neon project. Never apply it to OIKOS ERP. Store database credentials only as server-side secrets; do not commit them.
