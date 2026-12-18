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

## Current capabilities

- Responsive creator dashboard with English/Urdu interface toggle.
- Curated Story Ideas and a template-based Script Writer.
- Story Library with local browser draft create/edit/delete/search.
- Neon Auth sign-up and sign-in foundation.
- Free anonymous cloud AI story-script generation through OVHcloud AI Endpoints (Qwen), with rate-limit handling; no AI API key or paid AI credits are required for this default script-generation path.
- Dedicated original Kids Poems / nursery-rhyme writing mode with age-appropriate verses, repeating choruses, scene prompts, and original music briefs.
- Browser video exports can include a newly synthesized, royalty-free background music bed with selectable playful, lullaby, adventure, or calm moods. This is a simple generated instrumental layer, not a full AI-composed song.
- YouTube OAuth and production publishing still require an approved Google OAuth application; video production workers are not yet independent of the existing optional Kaggle worker.

## Next milestones

- Secure workspace membership and cloud story persistence in Neon.
- Story scene editor and production status workflow.
- AI voice generation and video rendering integrations.
- YouTube OAuth, publishing, and analytics.

## Database

The Neon project named `Noshaabstudio` is separate from OIKOS ERP. Never apply Noshaabstudio migrations to OIKOS.
