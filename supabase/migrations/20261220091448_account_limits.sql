create table public.directory (
  slot smallint primary key references public.members(slot) on delete cascade,
  display_name text not null
);
alter table public.directory enable row level security;
revoke all on public.directory from public, anon, authenticated;
grant select on public.directory to authenticated;
create policy read_names on public.directory for select to authenticated
using (exists(select 1 from public.members));

create table family_private.attempts (
  slot smallint primary key check(slot between 0 and 4),
  started timestamptz not null, tries integer not null
);
grant usage on schema family_private to service_role;
grant select,insert,update,delete on family_private.attempts to service_role;
create function public.reserve_attempt(account smallint, reset_count boolean default false)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
  if reset_count then
    delete from family_private.attempts where slot=account;
    return true;
  end if;
  insert into family_private.attempts as a values (account,now(),1)
    on conflict (slot) do update set
      tries = case when a.started < now()-interval '30 minutes' then 1 else a.tries+1 end,
      started = case when a.started < now()-interval '30 minutes' then now() else a.started end
    returning tries into n;
  return n <= 5;
end;
$$;
revoke execute on function public.reserve_attempt(smallint,boolean) from public, anon, authenticated;
grant execute on function public.reserve_attempt(smallint,boolean) to service_role;
