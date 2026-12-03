"""b1pay schema: demo wallets, server-side payment sessions and an append-only ledger

Revision ID: 0002
Revises: 0001

Additive only: no existing table or row is changed. Old palm/face templates keep working until their model_name
no longer matches the active engine; they are revoked by re-enrollment, never deleted here.
"""
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

UP = """
-- Demo money in integer minor units (tugrik has none, so 1 = 1 MNT). Never goes below zero.
create table b1pay.wallets (
  user_id uuid primary key references core.users(id) on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  created_at timestamptz not null default now()
);

-- One row per checkout. The server alone decides who was identified and which checks passed.
create table b1pay.payment_sessions (
  id uuid primary key default gen_random_uuid(),
  terminal_id text not null,
  merchant text not null,
  amount bigint not null check (amount > 0),
  currency text not null default 'MNT',
  status text not null default 'created' check (status in
    ('created','palm_identified','verified','processing','paid','failed','cancelled','expired')),
  user_id uuid references core.users(id),
  palm_ok boolean not null default false,
  face_ok boolean not null default false,
  palm_score real,
  face_score real,
  palm_attempts int not null default 0,
  face_attempts int not null default 0,
  failure_reason text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);
create index on b1pay.payment_sessions (terminal_id, created_at desc);

-- Append-only ledger. amount is signed (payment < 0, top-up > 0). One payment per session, enforced by the index.
create table b1pay.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references core.users(id),
  kind text not null check (kind in ('payment','topup')),
  amount bigint not null check (amount <> 0),
  balance_after bigint not null check (balance_after >= 0),
  session_id uuid references b1pay.payment_sessions(id),
  terminal_id text,
  idempotency_key text,
  created_at timestamptz not null default now()
);
create unique index transactions_one_payment_per_session on b1pay.transactions (session_id) where session_id is not null;
create index on b1pay.transactions (user_id, created_at desc);
"""

DOWN = """
drop table if exists b1pay.transactions;
drop table if exists b1pay.payment_sessions;
drop table if exists b1pay.wallets;
"""


def upgrade() -> None:
    op.execute(UP)


def downgrade() -> None:
    op.execute(DOWN)
