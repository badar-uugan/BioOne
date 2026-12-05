"""Admin role, runtime biometric thresholds, per-sample palm vectors

Revision ID: 0007
Revises: 0006

- core.users.role: 'user' (default) or 'admin'. Nobody becomes an admin by registering: use `python -m app.create_admin`.
- core.app_settings: key/value overrides an admin can change at runtime (palm thresholds). Env/defaults apply when unset.
- core.biometric_templates.samples: the individual enrollment vectors (jsonb), so verification can take the best of the
  mean template and the samples. Old templates have none and keep matching on the mean only.
"""
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None

UP = """
alter table core.users add column role text not null default 'user' check (role in ('user','admin'));
create table core.app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references core.users(id) on delete set null
);
alter table core.biometric_templates add column samples jsonb;
"""

DOWN = """
alter table core.biometric_templates drop column if exists samples;
drop table if exists core.app_settings;
alter table core.users drop column if exists role;
"""


def upgrade() -> None:
    op.execute(UP)


def downgrade() -> None:
    op.execute(DOWN)
