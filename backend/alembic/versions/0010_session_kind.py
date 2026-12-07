"""Class session kind: lecture, lab or seminar

Revision ID: 0010
Revises: 0009

A class has lectures, labs and seminars with their own attendance. The teacher picks the kind when opening check-in;
the student's per-class page groups sessions by it.
"""
from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""alter table b1attend.class_sessions
      add column kind text not null default 'lecture' check (kind in ('lecture','lab','seminar'));""")


def downgrade() -> None:
    op.execute("alter table b1attend.class_sessions drop column if exists kind;")
