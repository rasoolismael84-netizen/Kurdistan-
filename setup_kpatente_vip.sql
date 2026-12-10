-- Kurdistan patente: secure VIP code system for Supabase
-- 1) Enable Anonymous Sign-Ins in Supabase Dashboard > Authentication > Providers.
-- 2) Create your admin account in Authentication > Users, then copy its UUID.
-- 3) Run this SQL, replacing ADMIN_AUTH_USER_UUID below with that UUID.

create extension if not exists pgcrypto;

create table if not exists public.kp_admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.kp_vip_codes (
  code text primary key,
  days integer not null check (days between 1 and 3650),
  created_at timestamptz not null default now(),
  used_by uuid references auth.users(id) on delete set null,
  used_at timestamptz
);

create table if not exists public.kp_vip_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table if not exists public.kp_app_settings (
  id boolean primary key default true check (id),
  vip_global_open boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.kp_app_settings (id, vip_global_open)
values (true, false) on conflict (id) do nothing;

alter table public.kp_admin_users enable row level security;
alter table public.kp_vip_codes enable row level security;
alter table public.kp_vip_subscriptions enable row level security;
alter table public.kp_app_settings enable row level security;

-- No direct table access for anon/authenticated clients. All operations go through RPCs.
revoke all on public.kp_admin_users, public.kp_vip_codes,
  public.kp_vip_subscriptions, public.kp_app_settings from anon, authenticated;

grant usage on schema public to anon, authenticated;

create or replace function public.kp_is_admin()
returns boolean
language sql stable security definer
set search_path = public, auth
as $$
  select exists (select 1 from public.kp_admin_users a where a.user_id = auth.uid());
$$;

create or replace function public.kp_get_vip_status()
returns jsonb
language plpgsql stable security definer
set search_path = public, auth
as $$
declare
  v_global boolean := false;
  v_exp timestamptz;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select vip_global_open into v_global from public.kp_app_settings where id = true;
  select expires_at into v_exp from public.kp_vip_subscriptions where user_id = v_uid;
  return jsonb_build_object(
    'global_open', coalesce(v_global,false),
    'active', coalesce(v_global,false) or (v_exp is not null and v_exp > now()),
    'expires_at', v_exp,
    'days_left', case when v_exp is null or v_exp <= now() then 0 else ceil(extract(epoch from (v_exp-now()))/86400)::integer end
  );
end;
$$;

create or replace function public.kp_redeem_vip_code(p_code text)
returns jsonb
language plpgsql security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_days integer;
  v_exp timestamptz;
  v_code text := upper(trim(coalesce(p_code,'')));
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if v_code = '' then raise exception 'Enter a VIP code'; end if;
  select days into v_days from public.kp_vip_codes where code = v_code and used_by is null for update;
  if v_days is null then raise exception 'Invalid or already used VIP code'; end if;
  v_exp := now() + make_interval(days => v_days);
  update public.kp_vip_codes set used_by = v_uid, used_at = now() where code = v_code and used_by is null;
  if not found then raise exception 'VIP code already used'; end if;
  insert into public.kp_vip_subscriptions(user_id, started_at, expires_at)
  values (v_uid, now(), v_exp)
  on conflict (user_id) do update set started_at = now(), expires_at = excluded.expires_at;
  return jsonb_build_object('success',true,'days',v_days,'expires_at',v_exp);
end;
$$;

create or replace function public.kp_admin_create_vip_code(p_days integer)
returns text
language plpgsql security definer
set search_path = public, auth, extensions
as $$
declare
  v_code text;
begin
  if not public.kp_is_admin() then raise exception 'Admin access required'; end if;
  if p_days < 1 or p_days > 3650 then raise exception 'Invalid VIP duration'; end if;
  loop
    v_code := 'KP' || upper(encode(gen_random_bytes(4),'hex'));
    exit when not exists (select 1 from public.kp_vip_codes where code = v_code);
  end loop;
  insert into public.kp_vip_codes(code,days) values (v_code,p_days);
  return v_code;
end;
$$;

create or replace function public.kp_admin_list_vip_codes()
returns table(code text, days integer, used boolean, created_at timestamptz, used_at timestamptz)
language plpgsql security definer
set search_path = public, auth
as $$
begin
  if not public.kp_is_admin() then raise exception 'Admin access required'; end if;
  return query select c.code,c.days,(c.used_by is not null),c.created_at,c.used_at
    from public.kp_vip_codes c order by c.created_at desc limit 200;
end;
$$;

create or replace function public.kp_admin_set_global_vip(p_enabled boolean)
returns boolean
language plpgsql security definer
set search_path = public, auth
as $$
begin
  if not public.kp_is_admin() then raise exception 'Admin access required'; end if;
  update public.kp_app_settings set vip_global_open = coalesce(p_enabled,false), updated_at = now() where id = true;
  return coalesce(p_enabled,false);
end;
$$;

revoke all on function public.kp_is_admin() from public;
revoke all on function public.kp_get_vip_status() from public;
revoke all on function public.kp_redeem_vip_code(text) from public;
revoke all on function public.kp_admin_create_vip_code(integer) from public;
revoke all on function public.kp_admin_list_vip_codes() from public;
revoke all on function public.kp_admin_set_global_vip(boolean) from public;

grant execute on function public.kp_is_admin() to authenticated;
grant execute on function public.kp_get_vip_status() to authenticated;
grant execute on function public.kp_redeem_vip_code(text) to authenticated;
grant execute on function public.kp_admin_create_vip_code(integer) to authenticated;
grant execute on function public.kp_admin_list_vip_codes() to authenticated;
grant execute on function public.kp_admin_set_global_vip(boolean) to authenticated;

-- IMPORTANT: after running the SQL, add your admin user's UUID:
-- insert into public.kp_admin_users(user_id) values ('ADMIN_AUTH_USER_UUID');
