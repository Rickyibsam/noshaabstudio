/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_NEON_AUTH_URL: string;
  readonly VITE_NEON_STORIES_API_URL: string;
  readonly VITE_NEON_AI_API_URL: string;\n  readonly VITE_E2E_AUTH_BYPASS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
