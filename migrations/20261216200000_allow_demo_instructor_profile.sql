-- A fresh preview has no users. The first sign-in with the documented demo
-- password creates instructor@example.com, and that account may store the
-- instructor role. Every other new profile stays a learner.

create policy "profiles_insert_demo_instructor" on public.profiles
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and role = 'instructor'
    and lower((select auth.email())) = 'instructor@example.com'
  );
