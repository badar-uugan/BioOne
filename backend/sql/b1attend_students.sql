-- Students a teacher can add on the B1Attend demo dashboard (same rules as GET /api/b1attend/students/{id}).
-- university: num = МУИС, muls = ХААИС, must = ШУТИС. Read-only.
select
  p.student_id,
  p.university,
  u.full_name,
  p.program,
  bool_or(t.modality = 'palm') as palm,
  bool_or(t.modality = 'face') as face
from b1attend.profiles p
join core.users u on u.id = p.user_id and u.status <> 'suspended'
join core.user_services s on s.user_id = p.user_id and s.service_id = 'b1attend' and s.status = 'active'
left join core.biometric_templates t on t.user_id = p.user_id and t.state = 'active'
group by p.user_id, p.student_id, p.university, u.full_name, p.program
order by u.full_name;
