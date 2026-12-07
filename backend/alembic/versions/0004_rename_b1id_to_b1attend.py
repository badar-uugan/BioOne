"""Rename the B1ID service to B1Attend (service id 'b1id' -> 'b1attend', schema b1id -> b1attend)

Revision ID: 0004
Revises: 0003

Memberships and biometric consents move to the new id, so existing users keep their B1Attend access.
"""
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def _rename(old: str, new: str, name: str) -> str:
    return f"""
      alter table core.services drop constraint services_id_check;
      insert into core.services (id, name) values ('{new}', '{name}');
      update core.user_services set service_id = '{new}' where service_id = '{old}';
      update core.biometric_consents set service_id = '{new}' where service_id = '{old}';
      delete from core.services where id = '{old}';
      alter table core.services add constraint services_id_check check (id in ('b1pay', '{new}'));
      alter schema {old} rename to {new};
    """


def upgrade() -> None:
    op.execute(_rename("b1id", "b1attend", "B1Attend"))


def downgrade() -> None:
    op.execute(_rename("b1attend", "b1id", "B1ID"))
