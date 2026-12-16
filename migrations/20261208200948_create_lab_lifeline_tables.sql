-- Lab Lifeline tables, grants, and row level security.
-- Roles live in public.profiles. Amplify tokens cannot carry a custom role claim.
-- Learners read and write only their own reports. Instructors can read every report.

create table public.profiles (
  user_id      text primary key references auth."user"(id) on delete cascade,
  display_name text not null,
  role         text not null default 'learner' check (role in ('learner', 'instructor')),
  created_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "profiles_insert_learner" on public.profiles
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and role = 'learner'
  );

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Role changes are not granted to the signed-in role. Promote an instructor with a
-- database query or seed.sql, which run as the table owner.
grant select, insert on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

create table public.error_reports (
  id                  bigint generated always as identity primary key,
  user_id             text not null default auth.uid() references auth."user"(id) on delete cascade,
  learner_label       text not null,
  raw_text_scrubbed   text not null check (char_length(raw_text_scrubbed) <= 6000),
  topic               text check (topic in ('aws', 'linux', 'docker')),
  category            text not null,
  explanation         text not null,
  hint_level_reached  smallint not null check (hint_level_reached between 1 and 3),
  resolved            boolean not null default false,
  is_sample           boolean not null default false,
  created_at          timestamptz not null default now(),
  resolved_at         timestamptz
);

create index error_reports_user_id_idx on public.error_reports (user_id);
create index error_reports_category_idx on public.error_reports (category);
create index error_reports_created_at_idx on public.error_reports (created_at);

alter table public.error_reports enable row level security;

create policy "error_reports_select" on public.error_reports
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
        and p.role = 'instructor'
    )
  );

create policy "error_reports_insert" on public.error_reports
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      is_sample = false
      or exists (
        select 1 from public.profiles p
        where p.user_id = (select auth.uid())
          and p.role = 'instructor'
      )
    )
  );

create policy "error_reports_update_own" on public.error_reports
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "error_reports_delete_own" on public.error_reports
  for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, delete on public.error_reports to authenticated;
grant update (hint_level_reached, resolved, resolved_at) on public.error_reports to authenticated;

create table public.hint_steps (
  id         bigint generated always as identity primary key,
  report_id  bigint not null references public.error_reports (id) on delete cascade,
  level      smallint not null check (level between 1 and 3),
  hint_text  text not null,
  created_at timestamptz not null default now(),
  unique (report_id, level)
);

create index hint_steps_report_id_idx on public.hint_steps (report_id);

alter table public.hint_steps enable row level security;

create policy "hint_steps_select" on public.hint_steps
  for select to authenticated
  using (
    exists (
      select 1 from public.error_reports r
      where r.id = report_id
        and (
          r.user_id = (select auth.uid())
          or exists (
            select 1 from public.profiles p
            where p.user_id = (select auth.uid())
              and p.role = 'instructor'
          )
        )
    )
  );

create policy "hint_steps_insert_own" on public.hint_steps
  for insert to authenticated
  with check (
    exists (
      select 1 from public.error_reports r
      where r.id = report_id
        and r.user_id = (select auth.uid())
    )
  );

grant select, insert on public.hint_steps to authenticated;
