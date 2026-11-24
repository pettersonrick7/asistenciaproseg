-- Prevent the system from being left without an active administrator.
-- The server action already checks this, but the database remains the final
-- authority for every write path, including the Auth admin API cascades.

create or replace function public.guard_last_active_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.role = 'admin' and old.active = true then
      if not exists (
        select 1
        from public.profiles as profile
        where profile.role = 'admin'
          and profile.active = true
          and profile.id <> old.id
      ) then
        raise exception 'last_active_admin' using errcode = '23514';
      end if;
    end if;

    return old;
  end if;

  if old.role = 'admin'
     and old.active = true
     and (new.role <> 'admin' or new.active = false) then
    if not exists (
      select 1
      from public.profiles as profile
      where profile.role = 'admin'
        and profile.active = true
        and profile.id <> old.id
    ) then
      raise exception 'last_active_admin' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.guard_last_active_admin() from public, anon, authenticated;

create trigger profiles_guard_last_active_admin_update
before update on public.profiles
for each row execute function public.guard_last_active_admin();

create trigger profiles_guard_last_active_admin_delete
before delete on public.profiles
for each row execute function public.guard_last_active_admin();
