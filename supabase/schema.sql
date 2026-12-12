-- Work Tracker V1. Apply to a fresh Supabase project after review.
-- All employees' records are private. Employer access is limited to reports the
-- employee explicitly publishes through the employee-only report update path.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  employer_name text not null default '',
  mileage_rate numeric(8,3) not null default 0.67 check (mileage_rate >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.employer_links (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  employer_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','active','revoked')),
  created_at timestamptz not null default now(),
  unique(employee_id, employer_id)
);

create table if not exists public.work_entries (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  entry_type text not null check (entry_type in ('shift','trip','payment','report')),
  work_date date not null default current_date,
  data jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists work_entries_owner_date on public.work_entries(employee_id, work_date desc);
create index if not exists employer_links_employer_status on public.employer_links(employer_id, status);

alter table public.profiles enable row level security;
alter table public.employer_links enable row level security;
alter table public.work_entries enable row level security;

create policy "profile owner read" on public.profiles for select using (id = auth.uid());
create policy "profile owner insert" on public.profiles for insert with check (id = auth.uid());
create policy "profile owner update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "employee manages employer links" on public.employer_links
  for all using (employee_id = auth.uid()) with check (employee_id = auth.uid());
create policy "employer reads own active links" on public.employer_links
  for select using (employer_id = auth.uid() and status = 'active');

create policy "employee owns all work entries" on public.work_entries
  for all using (employee_id = auth.uid()) with check (employee_id = auth.uid());
create policy "employer reads published reports only" on public.work_entries
  for select using (
    entry_type = 'report' and published_at is not null and exists (
      select 1 from public.employer_links l
      where l.employee_id = work_entries.employee_id
        and l.employer_id = auth.uid()
        and l.status = 'active'
    )
  );

-- Email confirmation and password recovery should be enabled in Supabase Auth.
-- Quick unlock PIN is never sent to Supabase and must be hashed on-device.

-- The project disables automatic Data API grants for newly created tables.
-- Authenticated access is scoped by the row-level policies above.
revoke all on public.profiles, public.employer_links, public.work_entries from anon;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.employer_links, public.work_entries to authenticated;
