-- Learners can already delete their own reports. Instructors need the same
-- for a bad demo row, including a leftover paste that still holds a fake key.
-- hint_steps rows go with the report through ON DELETE CASCADE.

create policy "error_reports_delete_instructor" on public.error_reports
  for delete to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
        and p.role = 'instructor'
    )
  );
