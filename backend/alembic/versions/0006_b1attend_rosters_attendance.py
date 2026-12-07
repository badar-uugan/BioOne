"""B1Attend on the server: class rosters, class sessions and attendance records

Revision ID: 0006
Revises: 0005

Until now rosters and attendance lived in the teacher's browser, so a student signing in on their own device saw
nothing. Courses and teachers are still the fictional demo list in the frontend; course_id is that list's id.
"""
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None

UP = """
create table b1attend.roster (
  course_id text not null,
  user_id uuid not null references core.users(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (course_id, user_id)
);
create index on b1attend.roster (user_id);

create table b1attend.class_sessions (
  id uuid primary key default gen_random_uuid(),
  course_id text not null,
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);
-- At most one open check-in per class.
create unique index class_sessions_one_open on b1attend.class_sessions (course_id) where closed_at is null;

create table b1attend.attendance (
  session_id uuid not null references b1attend.class_sessions(id) on delete cascade,
  user_id uuid not null references core.users(id) on delete cascade,
  status text not null check (status in ('present','late','absent','excused')),
  method text not null check (method in ('palm','face','manual')),
  score real,
  edited boolean not null default false,
  at timestamptz not null default now(),
  primary key (session_id, user_id)
);
create index on b1attend.attendance (user_id);
"""

DOWN = """
drop table if exists b1attend.attendance;
drop table if exists b1attend.class_sessions;
drop table if exists b1attend.roster;
"""


def upgrade() -> None:
    op.execute(UP)


def downgrade() -> None:
    op.execute(DOWN)
