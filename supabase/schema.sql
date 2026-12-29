-- Run this once in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Sets up private per-user cloud sync for MySpace OS with explicit grants + strict RLS.

create table if not exists public.user_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  workspace jsonb not null default '{}'::jsonb,
  encrypted_vault jsonb,
  updated_at timestamptz not null default now()
);

grant usage on schema public to authenticated;
revoke all on table public.user_workspaces from anon;
grant select, insert, update, delete on table public.user_workspaces to authenticated;

alter table public.user_workspaces enable row level security;

drop policy if exists "Users can read own workspace" on public.user_workspaces;
create policy "Users can read own workspace"
  on public.user_workspaces
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own workspace" on public.user_workspaces;
create policy "Users can insert own workspace"
  on public.user_workspaces
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own workspace" on public.user_workspaces;
create policy "Users can update own workspace"
  on public.user_workspaces
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own workspace" on public.user_workspaces;
create policy "Users can delete own workspace"
  on public.user_workspaces
  for delete
  to authenticated
  using (auth.uid() = user_id);
