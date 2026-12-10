-- Kurdistan patente: shared visitor analytics and VIP administration
-- Run AFTER setup_kpatente_vip.sql in Supabase SQL Editor.
-- Never expose a Supabase service_role/secret key in browser code.

create table if not exists public.kp_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  page text not null default 'index.html',
  last_seen timestamptz not null default now(),
  is_vip boolean not null default false
);
create index if not exists kp_presence_last_seen_idx on public.kp_presence(last_seen);

create table if not exists public.kp_page_views (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  page text not null,
  viewed_at timestamptz not null default now()
);
create index if not exists kp_page_views_viewed_at_idx on public.kp_page_views(viewed_at);

alter table public.kp_presence enable row level security;
alter table public.kp_page_views enable row level security;
revoke all on public.kp_presence, public.kp_page_views from anon, authenticated;

create or replace function public.kp_track_page_view(p_page text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare v_uid uuid := auth.uid(); v_page text := coalesce(p_page,'index.html'); v_vip boolean := false;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if v_page not in ('index.html','page2.html','page3.html','page4.html','page5.html') then v_page := 'index.html'; end if;
  select exists(select 1 from public.kp_vip_subscriptions s where s.user_id=v_uid and s.expires_at>now()) into v_vip;
  insert into public.kp_page_views(user_id,page) values(v_uid,v_page);
  insert into public.kp_presence(user_id,page,last_seen,is_vip) values(v_uid,v_page,now(),v_vip)
  on conflict(user_id) do update set page=excluded.page,last_seen=now(),is_vip=excluded.is_vip;
end; $$;

create or replace function public.kp_heartbeat(p_page text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare v_uid uuid := auth.uid(); v_page text := coalesce(p_page,'index.html'); v_vip boolean := false;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if v_page not in ('index.html','page2.html','page3.html','page4.html','page5.html') then v_page := 'index.html'; end if;
  select exists(select 1 from public.kp_vip_subscriptions s where s.user_id=v_uid and s.expires_at>now()) into v_vip;
  insert into public.kp_presence(user_id,page,last_seen,is_vip) values(v_uid,v_page,now(),v_vip)
  on conflict(user_id) do update set page=excluded.page,last_seen=now(),is_vip=excluded.is_vip;
end; $$;

create or replace function public.kp_admin_get_analytics()
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare v_total bigint; v_today bigint; v_online bigint; v_vip_online bigint; v_free_online bigint; v_vip_total bigint;
begin
  if not public.kp_is_admin() then raise exception 'Admin access required'; end if;
  select count(*) into v_total from public.kp_page_views;
  select count(*) into v_today from public.kp_page_views where viewed_at >= date_trunc('day',now());
  select count(*) into v_online from public.kp_presence where last_seen >= now()-interval '90 seconds';
  select count(*) into v_vip_online from public.kp_presence where last_seen >= now()-interval '90 seconds' and is_vip;
  select count(*) into v_free_online from public.kp_presence where last_seen >= now()-interval '90 seconds' and not is_vip;
  select count(*) into v_vip_total from public.kp_vip_subscriptions where expires_at>now();
  return jsonb_build_object('total_visits',v_total,'today_visits',v_today,'online',v_online,'vip_online',v_vip_online,'free_online',v_free_online,'vip_active',v_vip_total);
end; $$;

create or replace function public.kp_admin_list_vip_members()
returns table(user_id uuid, email text, started_at timestamptz, expires_at timestamptz, days_left integer)
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.kp_is_admin() then raise exception 'Admin access required'; end if;
  return query select s.user_id, coalesce(u.email,''), s.started_at, s.expires_at,
    greatest(0,ceil(extract(epoch from (s.expires_at-now()))/86400)::integer)
  from public.kp_vip_subscriptions s left join auth.users u on u.id=s.user_id
  order by s.expires_at desc limit 500;
end; $$;

create or replace function public.kp_admin_extend_vip(p_user_id uuid,p_days integer)
returns timestamptz language plpgsql security definer set search_path = public, auth as $$
declare v_exp timestamptz;
begin
  if not public.kp_is_admin() then raise exception 'Admin access required'; end if;
  if p_days<1 or p_days>3650 then raise exception 'Invalid duration'; end if;
  update public.kp_vip_subscriptions set expires_at=greatest(expires_at,now())+make_interval(days=>p_days)
    where user_id=p_user_id returning expires_at into v_exp;
  if v_exp is null then raise exception 'VIP subscription not found'; end if;
  return v_exp;
end; $$;

create or replace function public.kp_admin_revoke_vip(p_user_id uuid)
returns boolean language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.kp_is_admin() then raise exception 'Admin access required'; end if;
  delete from public.kp_vip_subscriptions where user_id=p_user_id;
  return found;
end; $$;

revoke all on function public.kp_redeem_vip_code(text) from public;
revoke all on function public.kp_track_page_view(text) from public;
revoke all on function public.kp_heartbeat(text) from public;
revoke all on function public.kp_admin_get_analytics() from public;
revoke all on function public.kp_admin_list_vip_members() from public;
revoke all on function public.kp_admin_extend_vip(uuid,integer) from public;
revoke all on function public.kp_admin_revoke_vip(uuid) from public;
grant execute on function public.kp_redeem_vip_code(text) to authenticated;
grant execute on function public.kp_track_page_view(text) to authenticated;
grant execute on function public.kp_heartbeat(text) to authenticated;
grant execute on function public.kp_admin_get_analytics() to authenticated;
grant execute on function public.kp_admin_list_vip_members() to authenticated;
grant execute on function public.kp_admin_extend_vip(uuid,integer) to authenticated;
grant execute on function public.kp_admin_revoke_vip(uuid) to authenticated;
