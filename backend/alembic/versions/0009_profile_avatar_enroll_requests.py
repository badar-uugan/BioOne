"""Profile picture and B1Attend course enrollment requests

Revision ID: 0009
Revises: 0008

- core.users.avatar: small profile picture as a data URL (validated in the API, 200 KB at most).
- b1attend.enroll_requests: a student asks to join a class; the teacher approves (adds to b1attend.roster) or rejects.
  One row per (course, student), so a second request for the same class cannot be created while one is open.
"""
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
      alter table core.users add column avatar text;
      create table b1attend.enroll_requests (
        id uuid primary key default gen_random_uuid(),
        course_id text not null,
        user_id uuid not null references core.users(id) on delete cascade,
        status text not null default 'pending' check (status in ('pending','approved','rejected')),
        created_at timestamptz not null default now(),
        decided_at timestamptz,
        unique (course_id, user_id)
      );
      create index on b1attend.enroll_requests (course_id, status);
    """)


def downgrade() -> None:
    op.execute("""
      drop table if exists b1attend.enroll_requests;
      alter table core.users drop column if exists avatar;
    """)
