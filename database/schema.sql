-- Noshaabstudio Phase 1 starter schema (PostgreSQL / Neon)
-- Apply only to a NEW Noshaabstudio database. Never run against OIKOS ERP.
create extension if not exists pgcrypto;

create table if not exists workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'My Noshaabstudio Workspace',
  default_language text not null default 'en',
  created_at timestamptz not null default now()
);

create table if not exists stories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  title text not null,
  language text not null check (language in ('en','ur','mixed')),
  story_type text not null default 'original',
  script_json jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','approved','producing','ready','published','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists stories_workspace_created_idx on stories(workspace_id, created_at desc);

create table if not exists production_jobs (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references stories(id) on delete cascade,
  job_type text not null check (job_type in ('voice','visuals','long_video','shorts','thumbnail','publish')),
  status text not null default 'queued' check (status in ('queued','running','failed','completed','cancelled')),
  progress integer not null default 0 check (progress between 0 and 100),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Authentication, tenant isolation policies, and OAuth tokens are intentionally
-- deferred until the chosen auth approach and production secrets are configured.