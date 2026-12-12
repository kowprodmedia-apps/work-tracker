begin;
create table if not exists public.account_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  workspace jsonb not null check (jsonb_typeof(workspace) = 'object'),
  revision uuid not null default gen_random_uuid()
);
alter table public.account_workspaces enable row level security;
revoke all on public.account_workspaces from public, anon, authenticated;
grant select, insert, update on public.account_workspaces to authenticated;
drop policy if exists "Owner only" on public.account_workspaces;
create policy "Owner only" on public.account_workspaces
  for all to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
commit;
