# Noshaabstudio — Phase 1 Foundation

Noshaabstudio is a bilingual (English/Urdu) YouTube story-production workspace. This repository contains the Phase 1 frontend foundation, not a finished automated video-production or publishing service.

## Included
- Responsive dark-and-gold dashboard
- English / Urdu interface toggle
- Story Library draft interaction
- Workflow overview and placeholder areas for ideas, voice, video, publishing, analytics, and settings
- Starter PostgreSQL schema for workspaces, stories, production jobs, members, and integrations
- Vite + React + TypeScript
- Cloudflare Pages configuration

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
- Framework: Vite
- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: `/`

## Current limitations
- Authentication is not implemented.
- Story drafts are not yet persisted to Neon.
- Voice generation, video rendering, YouTube OAuth, and automatic publishing are not implemented.
- Dashboard metrics are preview data.

## Backend
The separate Noshaabstudio Neon project has a starter PostgreSQL schema. Do not reuse or modify the OIKOS ERP database for this project. Database credentials must be stored as server-side secrets and must never be committed.
