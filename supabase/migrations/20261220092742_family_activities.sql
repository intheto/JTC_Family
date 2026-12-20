-- Events are managed by adults. A child can mark their own assignment done.
alter table public.entries add column weekly_until date check (weekly_until is null or (kind='event' and weekly_until >= day));
grant insert (weekly_until),update (weekly_until) on public.entries to authenticated;
drop policy family_read on public.entries;
create policy scoped_read on public.entries for select to authenticated
 using ((select slot from public.members) in (0,1,assignee) or
   (assignee is null and exists(select 1 from public.members)));
drop policy family_add on public.entries;
create policy family_add on public.entries for insert to authenticated
 with check (creator=(select slot from public.members) and (creator<2 or kind='memo'));
create function family_private.limit_child_edit() returns trigger language plpgsql set search_path='' as $$
begin
 if (select slot from public.members)>=2 and (old.kind='event' or
    (old.kind='task' and (to_jsonb(new)-'done')<>(to_jsonb(old)-'done'))) then
   raise exception 'Only task completion can change';
 end if;
 return new;
end $$;
create trigger child_edits before update on public.entries for each row execute function family_private.limit_child_edit();

create table public.rates (
 id int primary key check(id=1), earn int not null default 10, game_cost int not null default 10,
 minutes int not null default 20, cash_cost int not null default 30, won int not null default 3000,
 check (least(earn,game_cost,minutes,cash_cost,won)>0 and greatest(earn,game_cost,minutes,cash_cost,won)<=1000000)
);
insert into public.rates(id) values(1);
create table public.books (
 id uuid primary key default gen_random_uuid(), child smallint not null check(child between 2 and 4),
 title text not null check(length(trim(title)) between 1 and 120),
 finished boolean not null default false, report text not null default '' check(length(report)<=5000),
 created_at timestamptz not null default now(), approved_at timestamptz, approved_by smallint, coins int,
 check(report='' or finished)
);
create table public.exchanges (
 id uuid primary key default gen_random_uuid(), child smallint not null check(child between 2 and 4),
 item text not null check(item in ('game','cash')), cost int not null, amount int not null,
 created_at timestamptz not null default now(), state text not null default 'pending' check(state in ('pending','paid','declined')),
 decided_at timestamptz, decided_by smallint
);
create index on public.books(child);
create index on public.exchanges(child);
alter table public.rates enable row level security;
alter table public.books enable row level security;
alter table public.exchanges enable row level security;
revoke all on public.rates, public.books, public.exchanges from anon,authenticated,public;
grant select on public.rates, public.books, public.exchanges to authenticated;
grant update(earn,game_cost,minutes,cash_cost,won) on public.rates to authenticated;
grant insert(child,title),update(finished,report,approved_by),delete on public.books to authenticated;
grant insert(child,item,cost,amount),update(state) on public.exchanges to authenticated;
create policy view_rates on public.rates for select to authenticated using(exists(select 1 from public.members));
create policy set_rates on public.rates for update to authenticated using((select slot from public.members)<2) with check((select slot from public.members)<2);
create policy view_books on public.books for select to authenticated using((select slot from public.members) in (0,1,child));
create policy assign_book on public.books for insert to authenticated with check((select slot from public.members)<2);
create policy remove_book on public.books for delete to authenticated using((select slot from public.members)<2 and not finished);
create policy change_book on public.books for update to authenticated
 using((select slot from public.members) in (0,1,child) and approved_at is null)
 with check((select slot from public.members) in (0,1,child));
create policy view_orders on public.exchanges for select to authenticated using((select slot from public.members) in (0,1,child));
create policy buy on public.exchanges for insert to authenticated with check((select slot from public.members)=child);
create policy settle on public.exchanges for update to authenticated using((select slot from public.members)<2 and state='pending')
 with check((select slot from public.members)<2 and state in ('declined','paid'));

-- One immutable approved row is one credit. Pending orders reserve their cost.
create function family_private.review() returns trigger language plpgsql set search_path='' as $$
declare actor smallint := (select slot from public.members);
begin
 if actor<2 then
   if new.approved_by is distinct from actor or trim(old.report)='' or new.report<>old.report or not new.finished then
     raise exception 'Review requires an existing submission';
   end if;
   new.approved_at:=now();
   new.coins:=(select earn from public.rates);
 elsif new.approved_by is not null or old.report<>'' then
   raise exception 'Submission is locked';
 end if;
 return new;
end $$;
create trigger review before update on public.books for each row execute function family_private.review();

create function family_private.order_coins() returns trigger language plpgsql set search_path='' as $$
declare pricing public.rates; balance bigint;
begin
 if tg_op='INSERT' then
   if new.child is distinct from (select slot from public.members) then raise exception 'Wrong child'; end if;
   perform pg_advisory_xact_lock(8720,new.child::int);
   select * into strict pricing from public.rates;
   if new.cost<>(case when new.item='game' then pricing.game_cost else pricing.cash_cost end)
      or new.amount<>(case when new.item='game' then pricing.minutes else pricing.won end) then
      raise exception 'Rate changed';
   end if;
   balance:=coalesce((select sum(coins) from public.books where child=new.child),0)
    -coalesce((select sum(cost) from public.exchanges where child=new.child and state<>'declined'),0);
   if balance<new.cost then raise exception 'Not enough coins'; end if;
 else
   new.decided_at:=now();
   new.decided_by:=(select slot from public.members);
 end if;
 return new;
end $$;
create trigger exchange before insert or update on public.exchanges for each row execute function family_private.order_coins();
alter publication supabase_realtime add table public.books,public.rates,public.exchanges;
