"""B1Pass and B1Care become memberships

Revision ID: 0014
Revises: 0013

core.services gets b1pass and b1care so an account can have them as explicit memberships (registration and later
activation from the profile). They add no biometric consent of their own: palm and face search for both still run
on the B1Pay consent, so both memberships require an active B1Pay membership (enforced in the API).
"""
from alembic import op

revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
      alter table core.services drop constraint services_id_check;
      alter table core.services add constraint services_id_check check (id in ('b1pay','b1attend','b1pass','b1care'));
      insert into core.services (id, name) values ('b1pass','B1Pass'), ('b1care','B1Care') on conflict do nothing;
    """)


def downgrade() -> None:
    op.execute("""
      delete from core.user_services where service_id in ('b1pass','b1care');
      delete from core.services where id in ('b1pass','b1care');
      alter table core.services drop constraint services_id_check;
      alter table core.services add constraint services_id_check check (id in ('b1pay','b1attend'));
    """)
