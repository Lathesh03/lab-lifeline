-- Sample rows for `aws amplifygen3 local backend seed`.
-- `deploy` never runs this file. Create the demo users first, with --email-verified:
--   printf %s 'LearnLab-demo-1' | aws amplifygen3 local backend user create --email learner@example.com --name "Demo learner" --email-verified
--   printf %s 'TeachLab-demo-1' | aws amplifygen3 local backend user create --email instructor@example.com --name "Demo instructor" --email-verified
-- On a deployed environment, use `aws amplifygen3 backend user create` and `backend seed`.
-- Passwords are the public demo passwords from the README. They are not AWS secrets.

insert into public.profiles (user_id, display_name, role)
select id, 'Demo learner', 'learner'
from auth."user"
where email = 'learner@example.com'
on conflict (user_id) do update set display_name = excluded.display_name;

insert into public.profiles (user_id, display_name, role)
select id, 'Demo instructor', 'instructor'
from auth."user"
where email = 'instructor@example.com'
on conflict (user_id) do update
  set display_name = excluded.display_name,
      role = 'instructor';

insert into public.error_reports (
  user_id, learner_label, raw_text_scrubbed, topic, category, explanation,
  hint_level_reached, resolved, is_sample, created_at, resolved_at
)
select u.id,
  'Demo learner',
  'An error occurred (UnauthorizedOperation) when calling the RunInstances operation: You are not authorized to perform this operation.',
  'aws',
  'IAM permission denied',
  'AWS refused this call because the identity in use is not allowed to start an instance.',
  1,
  true,
  true,
  timestamptz '2026-12-08 14:54:00+00',
  timestamptz '2026-12-08 15:00:00+00'
from auth."user" u
where u.email = 'learner@example.com'
  and not exists (
    select 1 from public.error_reports r
    where r.is_sample and r.category = 'IAM permission denied' and r.user_id = u.id
  );

insert into public.hint_steps (report_id, level, hint_text)
select r.id, 1, 'Which identity made this call, and which action name is written in the message?'
from public.error_reports r
join auth."user" u on u.id = r.user_id
where u.email = 'learner@example.com'
  and r.is_sample
  and r.category = 'IAM permission denied'
  and not exists (
    select 1 from public.hint_steps h where h.report_id = r.id and h.level = 1
  );

insert into public.error_reports (
  user_id, learner_label, raw_text_scrubbed, topic, category, explanation,
  hint_level_reached, resolved, is_sample, created_at, resolved_at
)
select u.id,
  'Demo learner',
  'bash: ./deploy.sh: Permission denied',
  'linux',
  'Linux file permissions',
  'The shell found the script and refused to run it because of the file mode.',
  2,
  true,
  true,
  timestamptz '2026-12-08 14:49:00+00',
  timestamptz '2026-12-08 15:00:00+00'
from auth."user" u
where u.email = 'learner@example.com'
  and not exists (
    select 1 from public.error_reports r
    where r.is_sample and r.raw_text_scrubbed = 'bash: ./deploy.sh: Permission denied'
  );

insert into public.hint_steps (report_id, level, hint_text)
select r.id, 1, 'The shell refused to run a file. Which file is named, and is this an execute refusal?'
from public.error_reports r
where r.is_sample and r.raw_text_scrubbed = 'bash: ./deploy.sh: Permission denied'
  and not exists (select 1 from public.hint_steps h where h.report_id = r.id and h.level = 1);

insert into public.hint_steps (report_id, level, hint_text)
select r.id, 2, 'Check the owner and mode of that file. Does the user in your prompt own it?'
from public.error_reports r
where r.is_sample and r.raw_text_scrubbed = 'bash: ./deploy.sh: Permission denied'
  and not exists (select 1 from public.hint_steps h where h.report_id = r.id and h.level = 2);

insert into public.error_reports (
  user_id, learner_label, raw_text_scrubbed, topic, category, explanation,
  hint_level_reached, resolved, is_sample, created_at, resolved_at
)
select u.id,
  'Demo learner',
  'Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?',
  'docker',
  'Docker daemon not running',
  'The Docker client could not reach the service that actually runs containers.',
  3,
  true,
  true,
  timestamptz '2026-12-08 14:38:00+00',
  timestamptz '2026-12-08 15:00:00+00'
from auth."user" u
where u.email = 'learner@example.com'
  and not exists (
    select 1 from public.error_reports r
    where r.is_sample and r.category = 'Docker daemon not running' and r.user_id = u.id
  );

insert into public.hint_steps (report_id, level, hint_text)
select r.id, level, hint_text
from public.error_reports r
cross join (
  values
    (1, 'The client could not reach the Docker service. Is that service running on this machine?'),
    (2, 'Check whether your user is allowed to use the Docker socket, and whether the service is started.'),
    (3, 'Look at the service status and the permissions on the socket. Decide whether the service is stopped or your user is not allowed to talk to it before you change anything.')
) as steps(level, hint_text)
where r.is_sample and r.category = 'Docker daemon not running'
  and not exists (
    select 1 from public.hint_steps h where h.report_id = r.id and h.level = steps.level
  );
