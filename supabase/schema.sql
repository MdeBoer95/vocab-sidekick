-- Run this SQL in your Supabase project's SQL Editor to set up Vocab Sidekick sync.

create table if not exists public.vocab_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  word text not null,
  translation text not null default '',
  register text not null default '',
  natural_in_convo boolean not null default true,
  everyday_alternative text not null default '',
  nuance text not null default '',
  other_meanings jsonb not null default '[]'::jsonb,
  relevant_excerpt text not null default '',
  sentence text not null default '',
  sentence_translation text not null default '',
  url text not null default '',
  title text not null default '',
  srs_reps integer not null default 0,
  srs_interval integer not null default 0,
  srs_ease double precision not null default 2.5,
  srs_next_review timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists vocab_entries_user_created_idx
  on public.vocab_entries (user_id, created_at desc);

create index if not exists vocab_entries_user_due_idx
  on public.vocab_entries (user_id, srs_next_review asc nulls first);

alter table public.vocab_entries enable row level security;

grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.vocab_entries to authenticated;

create policy "Users can view their own vocab"
  on public.vocab_entries
  for select
  using (auth.uid() = user_id);

create policy "Users can insert their own vocab"
  on public.vocab_entries
  for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own vocab"
  on public.vocab_entries
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own vocab"
  on public.vocab_entries
  for delete
  using (auth.uid() = user_id);
