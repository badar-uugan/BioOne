-- =====================================================================================================
-- BioOne -> Supabase: Alembic 0008 (B1Pay merchants, payment_security, ledger) migration
-- =====================================================================================================
-- Энэ файл нь backend/alembic/versions/0008_pay_merchants_security_ledger.py-тай яг ижил өөрчлөлтийг
-- Supabase-ийн SQL Editor дээр гараар ажиллуулах хэлбэрээр бичсэн болно.
--
-- АНХААР:
--  * Local Postgres дээр 0008 аль хэдийн хийгдсэн. Supabase (hosted) дээр ХИЙГДЭЭГҮЙ гэж үзсэн.
--  * Доорх АЛХАМ 0-ийг эхлээд ГАНЦААРАА ажиллуулж, хариуг шалга. Зөвхөн "0007" гарвал дараагийн алхам руу оч.
--  * АЛХАМ 1-ийг НЭГ УДАА л ажиллуулна (давтан ажиллуулбал хамгаалалт алдаа заагаад зогсооно).
--  * Одоо байгаа өгөгдөл устахгүй: зөвхөн шинэ хүснэгт/багана нэмж, хуучин мөрүүдийг шинэчилнэ.
--  * Хуучин wallets.pin_hash багана устахгүй (ашиглагдахгүй хэвээр үлдэнэ).
-- =====================================================================================================


-- =====================================================================================================
-- АЛХАМ 0: Одоогийн байдлыг шалгах (зөвхөн унших, юуг ч өөрчлөхгүй). Эхлээд үүнийг ганцаараа ажиллуул.
-- =====================================================================================================

-- 0.1  Alembic-ийн одоогийн хувилбар. "0007" гарвал 0008 хийх хэрэгтэй. "0008" гарвал аль хэдийн хийгдсэн.
--      Хүснэгт олдохгүй гэсэн алдаа гарвал Supabase-ийн DB-г alembic-аар үүсгээгүй гэсэн үг (доорх тэмдэглэлийг үз).
select version_num from alembic_version;

-- 0.2  0008-ийн объектууд байгаа эсэх: merchants / payment_security хүснэгтүүд. Хоёулаа null байвал хийгдээгүй.
select to_regclass('b1pay.merchants')        as merchants_table,
       to_regclass('b1pay.payment_security') as payment_security_table;


-- =====================================================================================================
-- АЛХАМ 1: 0008 migration. Доорх BEGIN-ээс COMMIT хүртэлх БҮХЭЛ блокийг сонгоод нэг дор ажиллуул.
-- Аль нэг мөр алдаатай бол ROLLBACK болж юу ч өөрчлөгдөхгүй (transaction).
-- =====================================================================================================
begin;

-- 1.0  Хамгаалалт: зөвхөн хувилбар нь яг 0007 үед үргэлжилнэ. Өөр бол алдаа заагаад бүгдийг цуцална.
do $$
begin
  if (select version_num from alembic_version) <> '0007' then
    raise exception 'alembic_version нь 0007 биш байна. 0008-ийг ажиллуулахгүй.';
  end if;
end $$;

-- 1.1  Demo дэлгүүрүүд (бодит компанитай ямар ч холбоогүй, зөвхөн жишээ).
--      slug нь UI-д дүрс сонгоход ашиглагдах тогтмол түлхүүр. category нь тогтмол жагсаалтаас сонгогдоно.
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

-- 1.2  Анхны 6 дэлгүүрийг нэмнэ (CU, GS25, Tom N Toms, Ресторан, Их дэлгүүр, Бусад).
insert into b1pay.merchants (slug, name, category, sort_order) values
  ('cu', 'CU', 'grocery', 1),
  ('gs25', 'GS25', 'grocery', 2),
  ('campus-cafe', 'Tom N Toms', 'coffee', 3),
  ('restaurant', 'Ресторан', 'restaurant', 4),
  ('department-store', 'Их дэлгүүр', 'retail', 5),
  ('other', 'Бусад', 'other', 6);

-- 1.3  Хэтэвчинд нийтийн id, валют, шинэчлэгдсэн цаг нэмнэ. Хуучин хэтэвчүүд автоматаар id авна, валют нь MNT.
alter table b1pay.wallets
  add column id uuid not null default gen_random_uuid() unique,
  add column currency text not null default 'MNT',
  add column updated_at timestamptz not null default now();

-- 1.4  Төлбөрийн аюулгүй байдлын хүснэгт: хэрэглэгч бүрийн PIN (хэш), биометрээр төлөх асуулт, PIN-ийн түгжээ.
create table b1pay.payment_security (
  user_id uuid primary key references core.users(id) on delete cascade,
  pin_hash text,
  biometric_payment_enabled boolean not null default true,
  failed_pin_attempts int not null default 0 check (failed_pin_attempts >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

-- 1.5  Хуучин wallets.pin_hash дахь PIN-үүдийг шинэ хүснэгт рүү хуулна (PIN алдагдахгүй).
insert into b1pay.payment_security (user_id, pin_hash) select user_id, pin_hash from b1pay.wallets;

-- 1.6  Төлбөрийн session дээр аль дэлгүүрт төлж байгааг тэмдэглэх баганууд.
alter table b1pay.payment_sessions
  add column merchant_id uuid references b1pay.merchants(id),
  add column merchant_category text;

-- 1.7  Гүйлгээний хүснэгт: kind баганын нэрийг transaction_type болгож, нэмэлт мэдээлэл (хэтэвч, дэлгүүрийн
--      хуулбар, ямар аргаар баталгаажсан, төлөв, дууссан цаг) нэмнэ.
--      Дэлгүүрийн нэр/ангиллыг хуулж хадгалдаг тул "Бусад" гэх мэт дэлгүүр түүхэнд зөв харагдана.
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

-- 1.8  Хуучин гүйлгээнүүдийг шинэ баганад тааруулж бөглөнө.
--      a) Гүйлгээ бүрийг өөрийн хэтэвчтэй холбоно.
update b1pay.transactions t set wallet_id = w.id from b1pay.wallets w where w.user_id = t.user_id;
--      b) Хуучин төлбөрүүд: дэлгүүрийн нэрийг session-ээс авч, ангилал нь 'coffee', алган болон нүүрээр баталгаажсан гэж тэмдэглэнэ.
update b1pay.transactions t set merchant_name = s.merchant, merchant_category = 'coffee', palm_verified = true,
  face_verified = true, authentication_method = 'palm_face'
  from b1pay.payment_sessions s where s.id = t.session_id and t.transaction_type = 'payment';
--      c) Цэнэглэлтүүд: анхны "welcome" бонус нь 'system', бусад нь нэвтэрсэн session-ээр хийгдсэн.
update b1pay.transactions set authentication_method = case when idempotency_key = 'welcome' then 'system' else 'account_session' end
  where transaction_type = 'topup';
--      d) Дууссан цаг = үүссэн цаг.
update b1pay.transactions set completed_at = created_at;

-- 1.9  Дэлгүүрээр шүүж, хамгийн сүүлийн гүйлгээг хурдан авах индекс.
create index on b1pay.transactions (merchant_id, created_at desc);

-- 1.10 Row level security: шинэ хүснэгтүүдэд идэвхжүүлнэ, policy НЭМЭХГҮЙ.
--      Backend хүснэгтийн эзэн (owner) эрхээр холбогддог тул RLS-ийг тойрно. Бусад эрх (Supabase-ийн
--      anon / authenticated түлхүүр) юу ч харахгүй. Энэ нь зориуд хийсэн хамгаалалт.
alter table b1pay.merchants enable row level security;
alter table b1pay.payment_security enable row level security;

-- 1.11 Alembic-д 0008 хийгдсэн гэж тэмдэглэнэ, ингэснээр дараа нь `alembic upgrade head` дахин ажиллахгүй.
update alembic_version set version_num = '0008' where version_num = '0007';

commit;


-- =====================================================================================================
-- АЛХАМ 2: Шалгалт (зөвхөн унших). АЛХАМ 1 амжилттай болсны дараа ажиллуул.
-- =====================================================================================================

-- 2.1  Хувилбар "0008" болсон эсэх.
select version_num from alembic_version;

-- 2.2  6 дэлгүүр орсон эсэх.
select slug, name, category, sort_order from b1pay.merchants order by sort_order;

-- 2.3  Хэтэвч бүрт payment_security мөр үүссэн эсэх. missing = 0 байх ёстой.
select (select count(*) from b1pay.wallets) as wallets,
       (select count(*) from b1pay.payment_security) as payment_security_rows,
       (select count(*) from b1pay.wallets w
         where not exists (select 1 from b1pay.payment_security p where p.user_id = w.user_id)) as missing;

-- 2.4  Хуучин гүйлгээнүүд бүгд хэтэвчтэй холбогдсон эсэх. without_wallet = 0 байх ёстой.
select count(*) as transactions,
       count(*) filter (where wallet_id is null) as without_wallet
from b1pay.transactions;


-- =====================================================================================================
-- ТЭМДЭГЛЭЛ (Supabase DB нь alembic-аар үүсээгүй, alembic_version хүснэгтгүй бол)
-- =====================================================================================================
-- АЛХАМ 0.1 "relation alembic_version does not exist" гэвэл энэ файлыг ГАРААР ажиллуулж болохгүй,
-- учир нь 0001-0007 ч дутуу байж магадгүй. Тэр үед backend хавтсанд DATABASE_URL-ийг Supabase руу заагаад:
--     uv run alembic upgrade head
-- гэж ажиллуулбал 0001-ээс 0008 хүртэл бүгдийг дараалуулан хийнэ. Хүсвэл надад хэл, тусад нь бэлтгэж өгье.
