"""B1Care: optional sex on the health profile

Revision ID: 0013
Revises: 0012

Asked, optionally, at registration (male / female / unspecified). Nothing is inferred or filled in for the patient.
"""
from alembic import op

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("alter table b1care.patient_profiles add column sex text check (sex in ('male', 'female', 'unspecified'))")


def downgrade() -> None:
    op.execute("alter table b1care.patient_profiles drop column sex")
