-- Run this in Supabase: SQL Editor → New query → Run

create table if not exists public.tasks (
  id bigint primary key,
  title text not null,
  date text not null,
  done boolean not null default false,
  tags jsonb not null default '[]'::jsonb
);

alter table public.tasks enable row level security;

-- Internal / low-sensitivity shared list: anyone with your anon key can read/write.
-- Tighten later with Supabase Auth if needed.
create policy "tasks_read" on public.tasks for select using (true);
create policy "tasks_insert" on public.tasks for insert with check (true);
create policy "tasks_update" on public.tasks for update using (true) with check (true);
create policy "tasks_delete" on public.tasks for delete using (true);

-- Live updates when a colleague adds/edits/deletes a task (optional but recommended).
alter publication supabase_realtime add table public.tasks;
