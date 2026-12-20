create or replace function family_private.check_account() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
       if new.email is null or new.email !~ '^member[0-4]@family[.]invalid$' then
      raise exception 'Registration closed';
    end if;
  elsif new.email is distinct from old.email then
    raise exception 'Fixed account address';
  end if;
  return new;
end;
$$;
