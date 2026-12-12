-- 1. Бүх бүртгэлтэй хэрэглэгчийг харах (username-ээ солиод аль нэгийг нь ажиллуул)
select username, full_name, role, status, created_at::date as registered from core.users order by created_at desc;

-- 2. Username-ээр хэрэглэгчийг БҮРМӨСӨН устгах (буцаахгүй, 'username1'-ийг солино)
delete from core.users where username = 'username1' returning username, full_name;

-- 3. Username-ээр хэрэглэгчийг admin болгох ('username1'-ийг солино)
update core.users set role = 'admin' where username = 'username1' returning username, role;

-- 4. Admin эрхийг буцааж энгийн хэрэглэгч болгох ('username1'-ийг солино)
update core.users set role = 'user' where username = 'username1' returning username, role;
