"""Let account deletion remove a user's demo ledger and detach their payment sessions

Revision ID: 0003
Revises: 0002

Users must be able to erase their data. The money is fictional, so the ledger rows are deleted with the account;
payment sessions are kept without the user reference (amount, terminal and status only).
"""
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
      alter table b1pay.transactions drop constraint transactions_user_id_fkey,
        add constraint transactions_user_id_fkey foreign key (user_id) references core.users(id) on delete cascade;
      alter table b1pay.payment_sessions drop constraint payment_sessions_user_id_fkey,
        add constraint payment_sessions_user_id_fkey foreign key (user_id) references core.users(id) on delete set null;
    """)


def downgrade() -> None:
    op.execute("""
      alter table b1pay.transactions drop constraint transactions_user_id_fkey,
        add constraint transactions_user_id_fkey foreign key (user_id) references core.users(id);
      alter table b1pay.payment_sessions drop constraint payment_sessions_user_id_fkey,
        add constraint payment_sessions_user_id_fkey foreign key (user_id) references core.users(id);
    """)
