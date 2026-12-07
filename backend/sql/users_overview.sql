-- All BioOne accounts: services, B1Attend student profile and which biometrics are enrolled. Read-only.
select
  u.username,
  u.full_name,
  p.university,
  p.student_id,
  p.program,
  coalesce(string_agg(distinct s.service_id, ', ') filter (where s.status = 'active'), '—') as services,
  bool_or(t.modality = 'palm') as palm_enrolled,
  bool_or(t.modality = 'face') as face_enrolled,
  u.created_at::date as registered
from core.users u
left join b1attend.profiles p on p.user_id = u.id
left join core.user_services s on s.user_id = u.id
left join core.biometric_templates t on t.user_id = u.id and t.state = 'active'
group by u.id, p.university, p.student_id, p.program
order by u.created_at desc;
