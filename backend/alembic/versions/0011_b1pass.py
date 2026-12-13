"""B1Pass: organizations, events, ticket types, passes and gate entries

Revision ID: 0011
Revises: 0010

Passes used to live only in the buyer's browser. They now live here, so an organizer sees every real buyer and the
gate can check a pass on the server in one database transaction.

- b1pass.organizations / events / pass_types: the six demo venues (partners of the demo only, no integration with any
  business, events are fictional). Event windows are deliberately long so the demo does not go stale in a day.
- b1pass.passes: one row per ticket or membership a customer bought. `tx_id` is the B1Pay transaction that paid for it,
  unique, so one payment can never issue two passes. `used_at` marks a one-time ticket as spent.
- b1pass.entries: every gate decision, granted or denied (denied unknown faces have no pass or user).
Row level security is on with no policy: the API connects as the table owner, any other role sees nothing.
"""
from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None

UP = """
create schema if not exists b1pass;

create table b1pass.organizations (
  id text primary key,
  name text not null,
  manager text not null,
  category text not null,
  image text,
  sort_order int not null default 0
);
create table b1pass.events (
  id text primary key,
  org_id text not null references b1pass.organizations(id),
  title text not null,
  category text not null,
  kind text not null check (kind in ('event','membership')),
  image text,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  venue text not null,
  blurb text not null,
  sort_order int not null default 0
);
create table b1pass.pass_types (
  id text primary key,
  event_id text not null references b1pass.events(id),
  name text not null,
  level text not null check (level in ('general','vip','membership')),
  price bigint not null check (price > 0),
  quantity int not null check (quantity > 0),
  days int check (days is null or days > 0),
  sort_order int not null default 0
);
create table b1pass.passes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  user_id uuid not null references core.users(id) on delete cascade,
  event_id text not null references b1pass.events(id),
  type_id text not null references b1pass.pass_types(id),
  org_id text not null references b1pass.organizations(id),
  paid bigint not null check (paid > 0),
  ref text not null,
  tx_id uuid unique references b1pay.transactions(id) on delete set null,
  bought_at timestamptz not null default now(),
  valid_from timestamptz not null,
  valid_until timestamptz not null,
  seat text not null,
  cancelled boolean not null default false,
  used_at timestamptz
);
create index on b1pass.passes (event_id) where not cancelled;
create index on b1pass.passes (user_id, bought_at desc);
create index on b1pass.passes (type_id) where not cancelled;
create table b1pass.entries (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  event_id text not null references b1pass.events(id),
  org_id text not null references b1pass.organizations(id),
  pass_id uuid references b1pass.passes(id) on delete set null,
  user_id uuid references core.users(id) on delete set null,
  gate text not null check (gate in ('general','vip','membership')),
  decision text not null check (decision in ('granted','denied')),
  reason text check (reason in ('unknown','face','no_pass','used','expired','wrong_gate','cancelled','upcoming')),
  method text not null check (method in ('palm','face','manual')),
  latency_ms int not null default 0
);
create index on b1pass.entries (org_id, at desc);
create index on b1pass.entries (event_id, at desc);

alter table b1pass.organizations enable row level security;
alter table b1pass.events enable row level security;
alter table b1pass.pass_types enable row level security;
alter table b1pass.passes enable row level security;
alter table b1pass.entries enable row level security;

insert into b1pass.organizations (id, name, manager, category, image, sort_order) values
  ('org-arena', 'M bank arena', 'Arena Manager', 'sports', '/b1pass/mbank-arena.jpg', 1),
  ('org-sport', 'UG Sport', 'Fitness Club Manager', 'fitness', '/b1pass/ug-sport.jpg', 2),
  ('org-cinema', 'Өргөө кино театр', 'Cinema Manager', 'cinema', '/b1pass/urgoo-cinema.jpg', 3),
  ('org-festival', 'Playtime Festival', 'Music Festival Organizer', 'concert', '/b1pass/playtime-festival.jpg', 4),
  ('org-mesa', 'MESA E-sports', 'Gaming Event Organizer', 'esports', '/b1pass/mesa-esports.jpg', 5),
  ('org-library', 'МУИС-ийн номын сан', 'Library Manager', 'library', '/b1pass/muis-library.jpg', 6);

insert into b1pass.events (id, org_id, title, category, kind, image, starts_at, ends_at, venue, blurb, sort_order) values
  ('ev-arena', 'org-arena', 'Basketball league game', 'sports', 'event', '/b1pass/mbank-arena.jpg',
   now() - interval '1 hour', now() + interval '30 days', 'M bank arena',
   'A top-league basketball game with a seat number on your pass. Walk in with your palm.', 1),
  ('ev-sport', 'org-sport', 'UG Sport membership', 'fitness', 'membership', '/b1pass/ug-sport.jpg',
   now() - interval '60 days', now() + interval '365 days', 'UG Sport',
   'Fitness, pool and monthly membership. The door checks your palm and the membership.', 2),
  ('ev-cinema', 'org-cinema', 'Evening film', 'cinema', 'event', '/b1pass/urgoo-cinema.jpg',
   now() + interval '1 hour', now() + interval '30 days', 'Өргөө кино театр',
   'Film, time and seat number on one pass. No paper ticket.', 3),
  ('ev-festival', 'org-festival', 'Playtime Festival', 'concert', 'event', '/b1pass/playtime-festival.jpg',
   now() + interval '10 days 8 hours', now() + interval '12 days 14 hours', 'Playtime Festival grounds',
   'A festival weekend. One day or the full festival, with a VIP area.', 4),
  ('ev-mesa', 'org-mesa', 'CS2 tournament', 'esports', 'event', '/b1pass/mesa-esports.jpg',
   now() - interval '1 hour', now() + interval '30 days', 'MESA E-sports',
   'A CS2 tournament: spectator and VIP tickets entered by palm or face.', 5),
  ('ev-library', 'org-library', 'Library student pass', 'library', 'membership', '/b1pass/muis-library.jpg',
   now() - interval '30 days', now() + interval '365 days', 'МУИС-ийн номын сан',
   'A digital student card and library access for a term.', 6);

insert into b1pass.pass_types (id, event_id, name, level, price, quantity, days, sort_order) values
  ('arena-general', 'ev-arena', 'General seat', 'general', 30000, 400, null, 1),
  ('arena-vip', 'ev-arena', 'VIP seat', 'vip', 120000, 60, null, 2),
  ('sport-monthly', 'ev-sport', 'Monthly Membership', 'membership', 99000, 200, 30, 1),
  ('sport-premium', 'ev-sport', 'Premium Membership', 'membership', 180000, 80, 30, 2),
  ('cinema-standard', 'ev-cinema', 'Standard seat', 'general', 15000, 150, null, 1),
  ('cinema-vip', 'ev-cinema', 'VIP seat', 'vip', 30000, 30, null, 2),
  ('fest-day', 'ev-festival', 'One Day Pass', 'general', 50000, 800, null, 1),
  ('fest-full', 'ev-festival', 'Full Festival Pass', 'general', 120000, 500, null, 2),
  ('fest-vip', 'ev-festival', 'VIP', 'vip', 150000, 120, null, 3),
  ('mesa-general', 'ev-mesa', 'Spectator', 'general', 25000, 300, null, 1),
  ('mesa-vip', 'ev-mesa', 'VIP', 'vip', 80000, 60, null, 2),
  ('lib-student', 'ev-library', 'Student Pass', 'membership', 5000, 1000, 120, 1);
"""

DOWN = """
drop schema if exists b1pass cascade;
"""


def upgrade() -> None:
    op.execute(UP)


def downgrade() -> None:
    op.execute(DOWN)
