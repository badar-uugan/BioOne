"""B1Pay: demo merchants, payment_security, richer ledger

Revision ID: 0008
Revises: 0007

- b1pay.merchants: fictional demo merchants (not integrations). `slug` is a stable key the UI maps to an icon.
  `category` holds a stable key (coffee, grocery, restaurant, retail, service, other), the UI translates it.
- b1pay.payment_security: per-user PIN hash, biometric-payment switch and PIN lockout. The PIN moves here from
  wallets.pin_hash (the old column is kept, unused, so this migration never destroys data).
- b1pay.wallets: public id, currency, updated_at.
- b1pay.transactions: kind -> transaction_type, plus wallet, merchant snapshot (name and category are copied so a
  custom "Other" merchant still shows on the history), how the payment was verified, status and completion time.
- b1pay.payment_sessions: merchant_id and merchant_category.
Row level security is switched on for the new tables with no policy: the API connects as the table owner, which
bypasses it, and any other role (for example Supabase's anon key) sees nothing.
"""
from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None

UP = """
create table b1pay.merchants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  category text not null check (category in ('coffee','grocery','restaurant','retail','service','other')),
  logo_url text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into b1pay.merchants (slug, name, category, sort_order) values
  ('cu', 'CU', 'grocery', 1),
  ('gs25', 'GS25', 'grocery', 2),
  ('campus-cafe', 'Tom N Toms', 'coffee', 3),
  ('restaurant', 'Ресторан', 'restaurant', 4),
  ('department-store', 'Их дэлгүүр', 'retail', 5),
  ('other', 'Бусад', 'other', 6);

alter table b1pay.wallets
  add column id uuid not null default gen_random_uuid() unique,
  add column currency text not null default 'MNT',
  add column updated_at timestamptz not null default now();

create table b1pay.payment_security (
  user_id uuid primary key references core.users(id) on delete cascade,
  pin_hash text,
  biometric_payment_enabled boolean not null default true,
  failed_pin_attempts int not null default 0 check (failed_pin_attempts >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
insert into b1pay.payment_security (user_id, pin_hash) select user_id, pin_hash from b1pay.wallets;

alter table b1pay.payment_sessions
  add column merchant_id uuid references b1pay.merchants(id),
  add column merchant_category text;

alter table b1pay.transactions rename column kind to transaction_type;
alter table b1pay.transactions
  add column wallet_id uuid references b1pay.wallets(id) on delete cascade,
  add column merchant_id uuid references b1pay.merchants(id),
  add column merchant_name text,
  add column merchant_category text,
  add column authentication_method text,
  add column palm_verified boolean not null default false,
  add column face_verified boolean not null default false,
  add column pin_verified boolean not null default false,
  add column status text not null default 'completed' check (status in ('completed','failed','cancelled')),
  add column completed_at timestamptz;
update b1pay.transactions t set wallet_id = w.id from b1pay.wallets w where w.user_id = t.user_id;
update b1pay.transactions t set merchant_name = s.merchant, merchant_category = 'coffee', palm_verified = true,
  face_verified = true, authentication_method = 'palm_face'
  from b1pay.payment_sessions s where s.id = t.session_id and t.transaction_type = 'payment';
update b1pay.transactions set authentication_method = case when idempotency_key = 'welcome' then 'system' else 'account_session' end
  where transaction_type = 'topup';
update b1pay.transactions set completed_at = created_at;
create index on b1pay.transactions (merchant_id, created_at desc);

alter table b1pay.merchants enable row level security;
alter table b1pay.payment_security enable row level security;
"""

DOWN = """
alter table b1pay.transactions
  drop column if exists completed_at, drop column if exists status, drop column if exists pin_verified,
  drop column if exists face_verified, drop column if exists palm_verified, drop column if exists authentication_method,
  drop column if exists merchant_category, drop column if exists merchant_name, drop column if exists merchant_id,
  drop column if exists wallet_id;
alter table b1pay.transactions rename column transaction_type to kind;
alter table b1pay.payment_sessions drop column if exists merchant_category, drop column if exists merchant_id;
-- The PIN is copied back so a downgrade keeps working PINs.
update b1pay.wallets w set pin_hash = p.pin_hash from b1pay.payment_security p where p.user_id = w.user_id;
drop table if exists b1pay.payment_security;
alter table b1pay.wallets drop column if exists updated_at, drop column if exists currency, drop column if exists id;
drop table if exists b1pay.merchants;
"""


def upgrade() -> None:
    op.execute(UP)


def downgrade() -> None:
    op.execute(DOWN)
