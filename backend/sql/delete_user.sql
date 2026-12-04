-- PERMANENTLY deletes accounts by username (one or many). Cannot be undone.
-- Cascades (migrations 0001-0005): sessions, service memberships, palm/face templates, biometric consents,
-- B1Pay wallet and ledger, B1Attend profile. Security events and payment sessions stay, without the user reference.
-- Same effect as DELETE /api/auth/account.
--
-- Put the usernames in the list (both steps). Run step 1 alone first and check the people, then run step 2 alone.

-- Step 1: preview (read-only). A username that is not listed in the result does not exist.
select u.username, u.full_name, u.created_at::date as registered,
       (select count(*) from core.biometric_templates t where t.user_id = u.id) as biometric_templates,
       (select string_agg(s.service_id, ', ') from core.user_services s where s.user_id = u.id) as services
from core.users u
where u.username = any (array['username1', 'username2', 'username3'])
order by u.username;

-- Step 2: delete (select only this statement and run it)
delete from core.users
where username = any (array['username1', 'username2', 'username3'])
returning username, full_name;
