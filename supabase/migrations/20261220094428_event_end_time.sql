alter table public.entries
  add column end_time time,
  add constraint event_time_range check (
    end_time is null or
    (kind = 'event' and at_time is not null and end_time > at_time)
  );
grant insert (end_time), update (end_time) on public.entries to authenticated;
