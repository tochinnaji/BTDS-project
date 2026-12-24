import { pool } from './db.js'

await pool.query(`
  create table if not exists api_keys (
    id uuid primary key default gen_random_uuid(),
    app_id uuid not null references apps(id) on delete cascade,
    name text not null,
    key_prefix text not null,
    key_hash text not null unique,
    last_used_at timestamptz,
    revoked_at timestamptz,
    created_at timestamptz not null default now()
  )
`)

await pool.query('alter table endpoints add column if not exists deleted_at timestamptz')
await pool.query(`
  create table if not exists users (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    email text not null unique,
    password_hash text not null,
    created_at timestamptz not null default now()
  )
`)
await pool.query(`
  create table if not exists sessions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    token_hash text not null unique,
    expires_at timestamptz not null,
    created_at timestamptz not null default now()
  )
`)
await pool.query('alter table apps add column if not exists owner_id uuid references users(id) on delete cascade')
await pool.query('alter table api_keys add column if not exists rotation_started_at timestamptz')
await pool.query('alter table api_keys add column if not exists replaced_by_id uuid references api_keys(id)')
await pool.query(`
  create table if not exists password_resets (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    token_hash text not null unique,
    expires_at timestamptz not null,
    created_at timestamptz not null default now()
  )
`)
await pool.query(`
  create table if not exists workspace_members (
    id uuid primary key default gen_random_uuid(),
    app_id uuid not null references apps(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    role text not null check (role in ('admin', 'developer', 'viewer')),
    created_at timestamptz not null default now(),
    unique (app_id, user_id)
  )
`)
await pool.query(`
  create table if not exists workspace_invitations (
    id uuid primary key default gen_random_uuid(),
    app_id uuid not null references apps(id) on delete cascade,
    email text not null,
    role text not null check (role in ('admin', 'developer', 'viewer')),
    token_hash text not null unique,
    invited_by uuid not null references users(id) on delete cascade,
    expires_at timestamptz not null,
    accepted_at timestamptz,
    created_at timestamptz not null default now()
  )
`)
await pool.query(`
  create table if not exists security_alerts (
    id uuid primary key default gen_random_uuid(),
    app_id uuid not null references apps(id) on delete cascade,
    type text not null,
    title text not null,
    detail text not null,
    created_at timestamptz not null default now()
  )
`)
await pool.query(`
  create table if not exists delivery_attempts (
    id uuid primary key default gen_random_uuid(),
    delivery_id uuid not null references deliveries(id) on delete cascade,
    attempt_number integer not null,
    status text not null check (status in ('delivered', 'pending', 'failed')),
    response_status integer,
    response_body text,
    created_at timestamptz not null default now(),
    unique (delivery_id, attempt_number)
  )
`)
await pool.query('create index if not exists apps_owner_id_idx on apps(owner_id)')
await pool.query('create index if not exists sessions_token_hash_idx on sessions(token_hash)')
await pool.query('create index if not exists security_alerts_app_id_idx on security_alerts(app_id, created_at desc)')
await pool.query('create index if not exists delivery_attempts_delivery_id_idx on delivery_attempts(delivery_id, created_at desc)')

// Webhookly uses its Express API and a direct server-side database connection.
// Do not expose workspace, delivery, or credential data through Supabase's public Data API.
const privateTables = [
  'apps', 'events', 'endpoints', 'deliveries', 'api_keys', 'users', 'sessions',
  'password_resets', 'workspace_members', 'workspace_invitations', 'security_alerts', 'delivery_attempts',
]
for (const table of privateTables) {
  await pool.query(`alter table if exists public.${table} enable row level security`)
  await pool.query(`revoke all privileges on table public.${table} from anon, authenticated`)
}

console.log('Database migrations and public Data API protections are ready.')
await pool.end()
