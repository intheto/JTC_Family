-- Single household. Only the local provisioning tool may create the five profiles.
create schema family_private;
create table public.members (
  uid uuid primary key references auth.users(id) on delete cascade,
  slot smallint unique not null check (slot between 0 and 4)
);
alter table public.members enable row level security;
revoke all on public.members from public, anon, authenticated;
grant select on public.members to authenticated;
create policy own_profile on public.members for select to authenticated
  using (uid = (select auth.uid()));

create function family_private.check_account() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.raw_app_meta_data->>'family' is distinct from 'provisioned'
       or new.email is null or new.email !~ '^member[0-4]@family[.]invalid$' then
      raise exception 'Registration closed';
    end if;
  elsif new.email is distinct from old.email then
    raise exception 'Fixed account address';
  end if;
  return new;
end;
$$;
create trigger family_only before insert or update of email on auth.users
for each row execute function family_private.check_account();

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('task','event','memo')),
  title text not null check (char_length(trim(title)) between 1 and 120),
  detail text not null default '' check (char_length(detail) <= 2000),
  day date not null,
  at_time time,
  assignee smallint check (assignee between 0 and 4),
  creator smallint not null check (creator between 0 and 4),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  check (kind <> 'task' or assignee is not null),
  check (kind <> 'memo' or (assignee is null and at_time is null and not done))
);
create index entries_day on public.entries(day);
alter table public.entries enable row level security;
revoke all on public.entries from public, anon, authenticated;
grant select, delete on public.entries to authenticated;
grant insert (kind,title,detail,day,at_time,assignee,creator) on public.entries to authenticated;
grant update (title,detail,day,at_time,assignee,done) on public.entries to authenticated;
create policy family_read on public.entries for select to authenticated
  using (exists (select 1 from public.members));
create policy family_add on public.entries for insert to authenticated
  with check (creator = (select slot from public.members)
    and (creator < 2 or assignee = creator or assignee is null));
create policy family_change on public.entries for update to authenticated
  using ((select slot from public.members) in (0,1,coalesce(assignee,creator)))
  with check ((select slot from public.members) in (0,1,coalesce(assignee,creator)));
create policy family_remove on public.entries for delete to authenticated
  using ((select slot from public.members) in (0,1,creator));
alter publication supabase_realtime add table public.entries;
