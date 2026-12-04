"""B1ID classroom attendance: teacher/student role, courses, enrollments, class sessions, attendance

Revision ID: 0004
Revises: 0003

Teachers create their own courses; students join with a code. Everything cascades when an account is deleted.
"""
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
      alter table core.users
        add column b1id_role text check (b1id_role in ('teacher','student')),
        add column b1id_student_id text,
        add column b1id_university text,
        add column b1id_program text;

      create table b1id.courses (
        id uuid primary key default gen_random_uuid(),
        teacher_id uuid not null references core.users(id) on delete cascade,
        code text not null,
        title text not null,
        room text,
        schedule text,
        join_code text not null unique,
        created_at timestamptz not null default now()
      );
      create index on b1id.courses (teacher_id);

      create table b1id.enrollments (
        course_id uuid not null references b1id.courses(id) on delete cascade,
        user_id uuid not null references core.users(id) on delete cascade,
        joined_at timestamptz not null default now(),
        primary key (course_id, user_id)
      );
      create index on b1id.enrollments (user_id);

      create table b1id.class_sessions (
        id uuid primary key default gen_random_uuid(),
        course_id uuid not null references b1id.courses(id) on delete cascade,
        opened_at timestamptz not null default now(),
        closed_at timestamptz
      );
      create unique index on b1id.class_sessions (course_id) where closed_at is null;

      create table b1id.attendance (
        session_id uuid not null references b1id.class_sessions(id) on delete cascade,
        user_id uuid not null references core.users(id) on delete cascade,
        status text not null check (status in ('present','late','absent','excused')),
        method text not null check (method in ('palm','face','manual')),
        at timestamptz not null default now(),
        edited boolean not null default false,
        primary key (session_id, user_id)
      );
    """)


def downgrade() -> None:
    op.execute("""
      drop table b1id.attendance;
      drop table b1id.class_sessions;
      drop table b1id.enrollments;
      drop table b1id.courses;
      alter table core.users drop column b1id_role, drop column b1id_student_id,
        drop column b1id_university, drop column b1id_program;
    """)
