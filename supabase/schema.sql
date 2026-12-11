-- Run this script once in the Supabase SQL Editor.

create table if not exists public.pastes (
  id text primary key,
  title text not null default 'Untitled paste',
  content text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  max_views integer not null default 0 check (max_views >= 0),
  views integer not null default 0 check (views >= 0)
);

-- The application accesses this table only from server-side API routes
-- using the Supabase service-role key. Never expose that key in the browser.
alter table public.pastes enable row level security;

revoke all on table public.pastes from anon, authenticated;
grant all on table public.pastes to service_role;

create or replace function public.open_paste(paste_id text)
returns setof public.pastes
language plpgsql
security definer
set search_path = public
as $$
declare
  opened_paste public.pastes;
begin
  -- Update and return in one database operation so concurrent requests
  -- cannot exceed the configured view limit.
  update public.pastes
  set views = views + 1
  where id = paste_id
    and (expires_at is null or expires_at > now())
    and (max_views = 0 or views < max_views)
  returning * into opened_paste;

  if not found then
    return;
  end if;

  return next opened_paste;
end;
$$;

revoke all on function public.open_paste(text) from public, anon, authenticated;
grant execute on function public.open_paste(text) to service_role;
