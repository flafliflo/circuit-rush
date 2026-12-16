-- Dashboard: run in SQL Editor, expose circuit_rush in Data API settings,
-- then enable anonymous sign-ins under Authentication. Keep public access settings unchanged.
begin;
create schema if not exists circuit_rush;
revoke all on schema circuit_rush from public, anon, authenticated;
grant usage on schema circuit_rush to authenticated;

create table if not exists circuit_rush.profiles (
  id uuid primary key,
  display_name text not null check (display_name ~ '^[A-Za-z0-9ÄÖÜäöüß _.-]{1,20}$'
    and display_name = btrim(display_name))
);
create table if not exists circuit_rush.lobbies (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  host_id uuid not null references circuit_rush.profiles,
  track int not null default 0 check (track between 0 and 6),
  laps int not null default 3 check (laps between 1 and 20),
  weather int not null default 6 check (weather between 0 and 6),
  seed int not null default floor(random()*1000000) check (seed between 0 and 999999),
  field_size int not null default 6 check (field_size between 2 and 8),
  start_at timestamptz,
  grid jsonb,
  expires_at timestamptz not null default now() + interval '2 hours'
);
create table if not exists circuit_rush.lobby_members (
  lobby_id uuid references circuit_rush.lobbies on delete cascade,
  user_id uuid references circuit_rush.profiles,
  joined_at timestamptz not null default clock_timestamp(),
  last_seen timestamptz not null default now(),
  ready boolean not null default false,
  primary key (lobby_id,user_id)
);
alter table circuit_rush.profiles enable row level security;
alter table circuit_rush.lobbies enable row level security;
alter table circuit_rush.lobby_members enable row level security;
revoke all on all tables in schema circuit_rush from public, anon, authenticated;
grant select on circuit_rush.profiles, circuit_rush.lobbies, circuit_rush.lobby_members to authenticated;

create or replace function circuit_rush.is_member(p_lobby uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from circuit_rush.lobby_members m join circuit_rush.lobbies l on l.id=m.lobby_id
    where l.id=p_lobby and m.user_id=auth.uid() and l.expires_at>now()
      and m.last_seen>now()-interval '2 minutes')
$$;
drop policy if exists circuit_rush_profile on circuit_rush.profiles;
create policy circuit_rush_profile on circuit_rush.profiles for select to authenticated using (id=auth.uid());
drop policy if exists circuit_rush_lobby on circuit_rush.lobbies;
create policy circuit_rush_lobby on circuit_rush.lobbies for select to authenticated using (circuit_rush.is_member(id));
drop policy if exists circuit_rush_members on circuit_rush.lobby_members;
create policy circuit_rush_members on circuit_rush.lobby_members for select to authenticated using (circuit_rush.is_member(lobby_id));

create or replace function circuit_rush.server_time() returns timestamptz
language sql stable set search_path = '' as $$ select now() $$;

create or replace function circuit_rush.set_name(p_name text) returns void
language sql security definer set search_path = '' as $$
  insert into circuit_rush.profiles values (auth.uid(),btrim(p_name))
  on conflict (id) do update set display_name=excluded.display_name
$$;

create or replace function circuit_rush.create_lobby() returns uuid
language plpgsql security definer set search_path = '' as $$
declare room uuid; token text;
begin
  perform 1 from circuit_rush.profiles where id=auth.uid() for update;
  if not found then raise exception 'profile required'; end if;
  if (select count(*) from circuit_rush.lobbies where host_id=auth.uid() and expires_at>now()) >= 10
    then raise exception 'limit'; end if;
  loop
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789',1+floor(random()*32)::int,1),'')
      into token from generate_series(1,6);
    insert into circuit_rush.lobbies(code,host_id) values(token,auth.uid())
      on conflict (code) do nothing returning id into room;
    exit when found;
  end loop;
  insert into circuit_rush.lobby_members(lobby_id,user_id) values(room,auth.uid());
  return room;
end $$;

create or replace function circuit_rush.join_lobby(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare room circuit_rush.lobbies;
begin
  select * into room from circuit_rush.lobbies where code=upper(p_code) and expires_at>now()
    and start_at is null for update;
  if not found then raise exception 'invalid code'; end if;
  delete from circuit_rush.lobby_members where lobby_id=room.id and last_seen<now()-interval '20 seconds';
  if not circuit_rush.is_member(room.id) and
     (select count(*) from circuit_rush.lobby_members where lobby_id=room.id)>=least(4,room.field_size)
    then raise exception 'full'; end if;
  insert into circuit_rush.lobby_members(lobby_id,user_id) values(room.id,auth.uid())
    on conflict (lobby_id,user_id) do update set last_seen=now();
  return room.id;
end $$;

create or replace function circuit_rush.leave_lobby(p_lobby uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from circuit_rush.lobbies where id=p_lobby for update;
  delete from circuit_rush.lobby_members where lobby_id=p_lobby and user_id=auth.uid();
  if found and not exists(select from circuit_rush.lobby_members where lobby_id=p_lobby)
    then delete from circuit_rush.lobbies where id=p_lobby; end if;
end $$;

create or replace function circuit_rush.heartbeat(p_lobby uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not circuit_rush.is_member(p_lobby) then raise exception 'expired'; end if;
  update circuit_rush.lobbies set expires_at=now()+interval '2 hours' where id=p_lobby;
  update circuit_rush.lobby_members set last_seen=now() where lobby_id=p_lobby and user_id=auth.uid();
end $$;

create or replace function circuit_rush.claim_host(p_lobby uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare old_host uuid; successor uuid;
begin
  select host_id into old_host from circuit_rush.lobbies where id=p_lobby for update;
  if not circuit_rush.is_member(p_lobby) then return false; end if;
  if exists(select from circuit_rush.lobby_members where lobby_id=p_lobby and user_id=old_host
    and last_seen>now()-interval '20 seconds') then return false; end if;
  select user_id into successor from circuit_rush.lobby_members where lobby_id=p_lobby
    and last_seen>now()-interval '20 seconds' order by joined_at,user_id limit 1;
  if successor is distinct from auth.uid() then return false; end if;
  delete from circuit_rush.lobby_members where lobby_id=p_lobby and user_id=old_host;
  update circuit_rush.lobbies set host_id=successor where id=p_lobby;
  return true;
end $$;

create or replace function circuit_rush.set_ready(p_lobby uuid,p_ready boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from circuit_rush.lobbies where id=p_lobby and start_at is null for update;
  if not found or not circuit_rush.is_member(p_lobby) then raise exception 'expired'; end if;
  update circuit_rush.lobby_members set ready=p_ready where lobby_id=p_lobby and user_id=auth.uid();
end $$;

create or replace function circuit_rush.update_lobby(p_lobby uuid,p_track int,p_laps int,p_weather int,p_seed int,p_size int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from circuit_rush.lobbies where id=p_lobby and host_id=auth.uid() and start_at is null for update;
  if not found or not circuit_rush.is_member(p_lobby) then raise exception 'not host'; end if;
  if (select count(*) from circuit_rush.lobby_members where lobby_id=p_lobby)>p_size
    then raise exception 'full'; end if;
  update circuit_rush.lobbies set track=p_track,laps=p_laps,weather=p_weather,seed=p_seed,field_size=p_size
    where id=p_lobby;
  update circuit_rush.lobby_members set ready=false where lobby_id=p_lobby;
end $$;

create or replace function circuit_rush.start_lobby(p_lobby uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare stamp timestamptz := now()+interval '6 seconds'; roster jsonb;
begin
  perform 1 from circuit_rush.lobbies where id=p_lobby and host_id=auth.uid() and start_at is null for update;
  if not found or not circuit_rush.is_member(p_lobby) then raise exception 'not host'; end if;
  delete from circuit_rush.lobby_members where lobby_id=p_lobby and last_seen<=now()-interval '20 seconds';
  if not circuit_rush.is_member(p_lobby) or exists(select from circuit_rush.lobby_members where lobby_id=p_lobby and not ready)
    then raise exception 'not ready'; end if;
  -- Preserve slot identity even when the original host leaves before a peer loads.
  select jsonb_agg(jsonb_build_object('id',user_id,'name',display_name) order by joined_at,user_id)
    into roster from circuit_rush.lobby_members join circuit_rush.profiles on id=user_id where lobby_id=p_lobby;
  update circuit_rush.lobbies set start_at=stamp,grid=roster where id=p_lobby;
  return stamp;
end $$;

create or replace function circuit_rush.lobby_state(p_lobby uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(l) || jsonb_build_object('members',(
    select jsonb_agg(jsonb_build_object('id',m.user_id,'name',p.display_name,'ready',m.ready)
      order by m.joined_at,m.user_id)
    from circuit_rush.lobby_members m join circuit_rush.profiles p on p.id=m.user_id
    where m.lobby_id=l.id and m.last_seen>now()-interval '20 seconds'))
  from circuit_rush.lobbies l where l.id=p_lobby and circuit_rush.is_member(l.id)
$$;

-- Exact topic matching avoids parsing untrusted strings as UUIDs.
create or replace function circuit_rush.allowed(p_topic text,p_extension text,p_write boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from circuit_rush.lobbies l
    cross join lateral (select 'circuit-rush:lobby:' || l.id as base) t
    where l.id::text=split_part(p_topic,':',3) and circuit_rush.is_member(l.id)
      and ((p_extension='presence' and p_topic=t.base)
        or (p_extension='broadcast' and (
          (p_topic=t.base||':host' and (not p_write or l.host_id=auth.uid()))
          or exists(select from circuit_rush.lobby_members m where m.lobby_id=l.id
            and p_topic=t.base||':p:'||m.user_id and (not p_write or m.user_id=auth.uid()))
        )))
  )
$$;

-- Restrictive guards keep unrelated permissive policies from widening game access.
drop policy if exists circuit_rush_read on realtime.messages;
create policy circuit_rush_read on realtime.messages for select to authenticated
  using (realtime.topic() like 'circuit-rush:%' and circuit_rush.allowed(realtime.topic(),extension::text,false));
drop policy if exists circuit_rush_write on realtime.messages;
create policy circuit_rush_write on realtime.messages for insert to authenticated
  with check (realtime.topic() like 'circuit-rush:%' and circuit_rush.allowed(realtime.topic(),extension::text,true));
drop policy if exists circuit_rush_read_guard on realtime.messages;
create policy circuit_rush_read_guard on realtime.messages as restrictive for select to authenticated
  using (coalesce(realtime.topic(),'') not like 'circuit-rush:%' or circuit_rush.allowed(realtime.topic(),extension::text,false));
drop policy if exists circuit_rush_write_guard on realtime.messages;
create policy circuit_rush_write_guard on realtime.messages as restrictive for insert to authenticated
  with check (coalesce(realtime.topic(),'') not like 'circuit-rush:%' or circuit_rush.allowed(realtime.topic(),extension::text,true));
drop policy if exists circuit_rush_anon_guard on realtime.messages;
create policy circuit_rush_anon_guard on realtime.messages as restrictive for all to anon
  using (coalesce(realtime.topic(),'') not like 'circuit-rush:%') with check (coalesce(realtime.topic(),'') not like 'circuit-rush:%');

revoke execute on all functions in schema circuit_rush from public, anon;
grant execute on all functions in schema circuit_rush to authenticated;

do $block$
begin
  if exists(select from pg_extension where extname='pg_cron') then
    perform cron.schedule('circuit_rush_cleanup','*/5 * * * *',$job$
      delete from circuit_rush.lobbies l where expires_at<now() or not exists (
        select from circuit_rush.lobby_members m where m.lobby_id=l.id and last_seen>now()-interval '2 minutes')
    $job$);
  end if;
end $block$;
commit;
