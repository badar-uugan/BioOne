"""core schema: accounts, services, memberships, biometric templates and consents

Revision ID: 0001
Revises:
"""
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

UP = """
create schema if not exists core;
create schema if not exists b1pay;
create schema if not exists b1id;

create table core.users (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null unique,
  email text not null unique,
  username text not null unique,
  password_hash text not null,
  contact_verified_at timestamptz,
  status text not null default 'pending' check (status in ('pending','active','suspended')),
  created_at timestamptz not null default now()
);

create table core.services (
  id text primary key check (id in ('b1pay','b1id')),
  name text not null
);
insert into core.services (id, name) values ('b1pay','B1Pay'), ('b1id','B1ID');

-- Membership is explicit: a row exists only after the user activates that service.
create table core.user_services (
  user_id uuid not null references core.users(id) on delete cascade,
  service_id text not null references core.services(id),
  status text not null default 'active' check (status in ('active','disabled')),
  activated_at timestamptz not null default now(),
  primary key (user_id, service_id)
);

-- Templates only. Raw images are never stored. embedding is a placeholder until pgvector is installed.
create table core.biometric_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references core.users(id) on delete cascade,
  modality text not null check (modality in ('palm','face')),
  model_name text not null,
  model_version text not null,
  embedding real[] not null,
  quality real,
  state text not null default 'active' check (state in ('active','revoked')),
  created_at timestamptz not null default now()
);
create index on core.biometric_templates (user_id, modality) where state = 'active';

create table core.biometric_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references core.users(id) on delete cascade,
  service_id text not null references core.services(id),
  modality text not null check (modality in ('palm','face')),
  consent_version text not null,
  status text not null check (status in ('granted','revoked')),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index on core.biometric_consents (user_id, service_id, modality);

create table core.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references core.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create table core.security_events (
  id bigserial primary key,
  user_id uuid references core.users(id) on delete set null,
  event text not null,
  outcome text not null check (outcome in ('success','failure')),
  detail jsonb not null default '{}',  -- never raw biometrics, secrets or OTPs
  created_at timestamptz not null default now()
);
"""

DOWN = """
drop schema if exists b1id cascade;
drop schema if exists b1pay cascade;
drop schema if exists core cascade;
"""


def upgrade() -> None:
    op.execute(UP)


def downgrade() -> None:
    op.execute(DOWN)
