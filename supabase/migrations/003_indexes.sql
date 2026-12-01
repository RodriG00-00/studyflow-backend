create index subjects_user_created_idx on public.subjects (user_id, created_at desc);
create index tasks_user_status_due_idx on public.tasks (user_id, status, due_date);
create index tasks_user_subject_idx on public.tasks (user_id, subject_id);
create index plans_user_status_idx on public.study_plans (user_id, status);
create index schedule_user_day_time_idx on public.study_schedule (user_id, day_of_week, start_time);
create index sessions_user_studied_at_idx on public.study_sessions (user_id, studied_at desc);
create index sessions_user_subject_idx on public.study_sessions (user_id, subject_id, studied_at desc);
