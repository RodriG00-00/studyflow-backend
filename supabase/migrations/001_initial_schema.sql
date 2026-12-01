create extension if not exists pgcrypto;

create type public.subject_difficulty as enum ('easy', 'medium', 'hard');
create type public.task_status as enum ('pending', 'in_progress', 'completed');
create type public.task_priority as enum ('low', 'medium', 'high');
create type public.plan_status as enum ('active', 'completed', 'archived');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name varchar(120) not null default '',
  email varchar(255) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name varchar(120) not null,
  description text,
  color varchar(7) not null default '#4F46E5' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  difficulty public.subject_difficulty not null default 'medium',
  weekly_goal_minutes integer not null default 0 check (weekly_goal_minutes between 0 and 10080),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);

create table public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title varchar(150) not null,
  description text,
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  weekly_goal_minutes integer not null check (weekly_goal_minutes between 1 and 10080),
  status public.plan_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid,
  title varchar(180) not null,
  description text,
  status public.task_status not null default 'pending',
  priority public.task_priority not null default 'medium',
  due_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  constraint tasks_subject_owner_fk foreign key (user_id, subject_id) references public.subjects(user_id, id) on delete cascade
);

create table public.study_schedule (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  study_plan_id uuid not null,
  subject_id uuid not null,
  day_of_week integer not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null check (end_time > start_time),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  constraint schedule_plan_owner_fk foreign key (user_id, study_plan_id) references public.study_plans(user_id, id) on delete cascade,
  constraint schedule_subject_owner_fk foreign key (user_id, subject_id) references public.subjects(user_id, id) on delete cascade
);

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null,
  study_plan_id uuid,
  title varchar(150) not null,
  duration_minutes integer not null check (duration_minutes > 0),
  studied_at timestamptz not null default now(),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  constraint session_subject_owner_fk foreign key (user_id, subject_id) references public.subjects(user_id, id) on delete cascade,
  constraint session_plan_owner_fk foreign key (user_id, study_plan_id) references public.study_plans(user_id, id) on delete set null (study_plan_id)
);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), coalesce(new.email, ''))
  on conflict (id) do update set email = excluded.email, full_name = excluded.full_name;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.set_task_completed_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    new.completed_at = now();
  elsif new.status <> 'completed' then
    new.completed_at = null;
  end if;
  return new;
end;
$$;

create trigger set_task_completed_at before insert or update of status on public.tasks
for each row execute procedure public.set_task_completed_at();

create or replace function public.prevent_schedule_overlap()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id is distinct from auth.uid() then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  if exists (
    select 1 from public.study_schedule existing
    where existing.user_id = new.user_id
      and existing.day_of_week = new.day_of_week
      and existing.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
      and existing.start_time < new.end_time
      and existing.end_time > new.start_time
  ) then
    raise exception 'Study schedule intervals cannot overlap.' using errcode = '23P01';
  end if;
  return new;
end;
$$;

create trigger prevent_schedule_overlap before insert or update on public.study_schedule
for each row execute procedure public.prevent_schedule_overlap();

do $$
declare table_name text;
begin
  foreach table_name in array array['profiles', 'subjects', 'tasks', 'study_plans', 'study_schedule', 'study_sessions'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute procedure public.set_updated_at()', table_name);
  end loop;
end;
$$;
