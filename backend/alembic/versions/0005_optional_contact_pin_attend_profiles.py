"""Phone and email optional; B1Pay wallet PIN; B1Attend student profiles

Revision ID: 0005
Revises: 0004

- core.users.phone / email become nullable: registration asks for neither for now. Unique constraints stay, and
  Postgres allows any number of NULLs, so existing accounts are unaffected.
- b1pay.wallets.pin_hash: Argon2 hash of the 4-digit PIN set at registration. Asked at the POS for large payments.
- b1pay.payment_sessions.pin_attempts: wrong PINs per checkout, so a PIN cannot be guessed at one terminal.
- b1attend.profiles: university, student ID and program typed at registration, so a teacher can add a registered
  student to a class by student ID.
"""
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None

UP = """
alter table core.users alter column phone drop not null, alter column email drop not null;

alter table b1pay.wallets add column pin_hash text;
alter table b1pay.payment_sessions add column pin_attempts int not null default 0;

create table b1attend.profiles (
  user_id uuid primary key references core.users(id) on delete cascade,
  university text not null,
  student_id text not null,
  program text not null,
  created_at timestamptz not null default now(),
  unique (university, student_id)
);
"""

DOWN = """
drop table if exists b1attend.profiles;
alter table b1pay.payment_sessions drop column if exists pin_attempts;
alter table b1pay.wallets drop column if exists pin_hash;
-- Fails if accounts without phone or email exist: they must be completed or removed first.
alter table core.users alter column phone set not null, alter column email set not null;
"""


def upgrade() -> None:
    op.execute(UP)


def downgrade() -> None:
    op.execute(DOWN)
