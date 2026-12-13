"""B1Care: clinic, doctors, schedules, appointments, medical records, check-in log

Revision ID: 0012
Revises: 0011

Demo healthcare product: patients book a visit, check in at a kiosk with palm / face, a doctor sees the queue and writes a
record. Everything is fictional (BioOne Medical Center and three demo doctors); no real patient data.

- b1care.clinics / departments / doctors / doctor_schedules / visit_types: the demo clinic and its working hours.
- b1care.appointments: one row per booking. Two partial unique indexes make a double booking impossible at database level
  (one doctor cannot have two live appointments at the same time, one patient cannot be in two places at once).
- b1care.patient_profiles: optional health profile; nothing is filled in for the patient.
- b1care.medical_records / prescriptions / record_audit: written by the doctor at the end of a consultation, readable by the
  patient and by a doctor who has a live appointment with that patient. Every change is audited.
- b1care.checkin_logs / access_logs: kiosk decisions and every read of a medical record. No raw biometric data is stored.
Row level security is on with no policy: the API connects as the table owner, any other role sees nothing.
"""
from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None

UP = """
create schema if not exists b1care;

create table b1care.clinics (
  id text primary key, name text not null, address text not null default '', image text not null default '', sort_order int not null default 0
);
create table b1care.departments (
  id text primary key, clinic_id text not null references b1care.clinics(id), name_en text not null, name_mn text not null
);
create table b1care.doctors (
  id text primary key, clinic_id text not null references b1care.clinics(id), department_id text references b1care.departments(id),
  name text not null, specialty_en text not null, specialty_mn text not null, room text not null, sort_order int not null default 0
);
-- weekday: 0 = Monday ... 6 = Sunday. Times are local clinic time (Asia/Ulaanbaatar).
create table b1care.doctor_schedules (
  id serial primary key, doctor_id text not null references b1care.doctors(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6), start_time time not null, end_time time not null,
  slot_minutes int not null default 30 check (slot_minutes between 10 and 120), check (end_time > start_time)
);
create table b1care.visit_types (
  id text primary key, name_en text not null, name_mn text not null, minutes int not null default 30, price bigint not null default 0 check (price >= 0)
);
create table b1care.doctor_visit_types (
  doctor_id text not null references b1care.doctors(id) on delete cascade, type_id text not null references b1care.visit_types(id) on delete cascade,
  primary key (doctor_id, type_id)
);

create table b1care.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references core.users(id) on delete cascade,
  doctor_id text not null references b1care.doctors(id),
  clinic_id text not null references b1care.clinics(id),
  type_id text not null references b1care.visit_types(id),
  starts_at timestamptz not null, ends_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled','checked_in','waiting','in_consultation','completed','cancelled','no_show')),
  complaint text not null default '',
  queue_no int, checkin_method text check (checkin_method in ('palm','face','manual')),
  checked_in_at timestamptz, started_at timestamptz, completed_at timestamptz, cancelled_at timestamptz,
  price bigint not null default 0, payment_ref text,
  created_at timestamptz not null default now()
);
create unique index appointments_doctor_slot on b1care.appointments (doctor_id, starts_at) where status not in ('cancelled','no_show');
create unique index appointments_patient_slot on b1care.appointments (patient_id, starts_at) where status not in ('cancelled','no_show');
create index on b1care.appointments (patient_id, starts_at);
create index on b1care.appointments (clinic_id, starts_at);
create index on b1care.appointments (doctor_id, starts_at);

create table b1care.patient_profiles (
  user_id uuid primary key references core.users(id) on delete cascade,
  blood_type text, allergies text, emergency_name text, emergency_phone text, birth_date date,
  checkin_consent boolean not null default false, consent_at timestamptz, updated_at timestamptz not null default now()
);

create table b1care.medical_records (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique references b1care.appointments(id) on delete cascade,
  patient_id uuid not null references core.users(id) on delete cascade,
  doctor_id text not null references b1care.doctors(id), clinic_id text not null references b1care.clinics(id),
  complaint text not null default '', diagnosis text not null default '', notes text not null default '', followup text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on b1care.medical_records (patient_id, created_at desc);
create table b1care.prescriptions (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references b1care.medical_records(id) on delete cascade,
  medication text not null, dosage text not null default '', instructions text not null default ''
);
create table b1care.record_audit (
  id bigserial primary key, at timestamptz not null default now(), record_id uuid references b1care.medical_records(id) on delete cascade,
  actor_id uuid references core.users(id) on delete set null, action text not null check (action in ('create','update')), detail jsonb not null default '{}'
);

create table b1care.checkin_logs (
  id bigserial primary key, at timestamptz not null default now(), clinic_id text not null references b1care.clinics(id),
  appointment_id uuid references b1care.appointments(id) on delete set null, patient_id uuid references core.users(id) on delete set null,
  method text not null check (method in ('palm','face','manual')),
  decision text not null check (decision in ('granted','denied')),
  reason text, latency_ms int not null default 0
);
create index on b1care.checkin_logs (clinic_id, at desc);
create table b1care.access_logs (
  id bigserial primary key, at timestamptz not null default now(), actor_id uuid references core.users(id) on delete set null,
  role text not null, action text not null, patient_id uuid references core.users(id) on delete set null,
  record_id uuid references b1care.medical_records(id) on delete set null
);
create index on b1care.access_logs (patient_id, at desc);

alter table b1care.clinics enable row level security;
alter table b1care.departments enable row level security;
alter table b1care.doctors enable row level security;
alter table b1care.doctor_schedules enable row level security;
alter table b1care.visit_types enable row level security;
alter table b1care.doctor_visit_types enable row level security;
alter table b1care.appointments enable row level security;
alter table b1care.patient_profiles enable row level security;
alter table b1care.medical_records enable row level security;
alter table b1care.prescriptions enable row level security;
alter table b1care.record_audit enable row level security;
alter table b1care.checkin_logs enable row level security;
alter table b1care.access_logs enable row level security;

insert into b1care.clinics (id, name, address, image) values
  ('clinic-bioone', 'BioOne Medical Center', 'Ulaanbaatar, demo district', '');
insert into b1care.departments (id, clinic_id, name_en, name_mn) values
  ('dep-gp', 'clinic-bioone', 'General practice', 'Ерөнхий мэргэжлийн'),
  ('dep-internal', 'clinic-bioone', 'Internal medicine', 'Дотор'),
  ('dep-eye', 'clinic-bioone', 'Ophthalmology', 'Нүд');
insert into b1care.doctors (id, clinic_id, department_id, name, specialty_en, specialty_mn, room, sort_order) values
  ('doc-gp', 'clinic-bioone', 'dep-gp', 'Dr. Anu Bold', 'General Practitioner', 'Ерөнхий мэргэжлийн эмч', '101', 1),
  ('doc-internal', 'clinic-bioone', 'dep-internal', 'Dr. Temuulen Dorj', 'Internal Medicine Doctor', 'Дотрын эмч', '204', 2),
  ('doc-eye', 'clinic-bioone', 'dep-eye', 'Dr. Saruul Enkh', 'Ophthalmologist', 'Нүдний эмч', '310', 3);
insert into b1care.visit_types (id, name_en, name_mn, minutes, price) values
  ('checkup', 'Check-up visit', 'Ердийн үзлэг', 30, 0),
  ('followup', 'Follow-up visit', 'Давтан үзлэг', 30, 0),
  ('internal', 'Internal medicine consultation', 'Дотрын зөвлөгөө', 30, 0),
  ('eye', 'Eye examination', 'Нүдний үзлэг', 30, 0);
insert into b1care.doctor_visit_types (doctor_id, type_id) values
  ('doc-gp', 'checkup'), ('doc-gp', 'followup'),
  ('doc-internal', 'checkup'), ('doc-internal', 'followup'), ('doc-internal', 'internal'),
  ('doc-eye', 'checkup'), ('doc-eye', 'followup'), ('doc-eye', 'eye');
insert into b1care.doctor_schedules (doctor_id, weekday, start_time, end_time, slot_minutes)
  select d.id, w, t.s, t.e, 30 from b1care.doctors d, generate_series(0, 4) w,
  (values ('09:00'::time, '13:00'::time), ('14:00'::time, '17:00'::time)) as t(s, e);
"""


def upgrade() -> None:
    op.execute(UP)


def downgrade() -> None:
    op.execute("drop schema b1care cascade")
