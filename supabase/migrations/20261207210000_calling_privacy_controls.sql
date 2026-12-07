-- Calling privacy controls: DND, member blocks, and safety reports.
create table if not exists public.tc_call_member_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  do_not_disturb boolean not null default false,
  updated_at timestamptz not null default now()
);
create table if not exists public.tc_call_member_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint tc_call_member_blocks_no_self check (blocker_id <> blocked_id),
  constraint tc_call_member_blocks_unique unique (blocker_id, blocked_id)
);
create index if not exists tc_call_member_blocks_blocked_idx on public.tc_call_member_blocks(blocked_id);
create table if not exists public.tc_call_member_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('harassment','spam','inappropriate','impersonation','other')),
  details text not null default '',
  status text not null default 'pending' check (status in ('pending','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now(),
  constraint tc_call_member_reports_no_self check (reporter_id <> reported_id),
  constraint tc_call_member_reports_details_length check (char_length(details) <= 1000)
);
create index if not exists tc_call_member_reports_status_created_idx on public.tc_call_member_reports(status, created_at desc);

alter table public.tc_call_member_preferences enable row level security;
alter table public.tc_call_member_blocks enable row level security;
alter table public.tc_call_member_reports enable row level security;
drop policy if exists tc_call_member_preferences_self_read on public.tc_call_member_preferences;
create policy tc_call_member_preferences_self_read on public.tc_call_member_preferences for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists tc_call_member_blocks_self_read on public.tc_call_member_blocks;
create policy tc_call_member_blocks_self_read on public.tc_call_member_blocks for select to authenticated using (blocker_id = (select auth.uid()));
drop policy if exists tc_call_member_reports_self_read on public.tc_call_member_reports;
create policy tc_call_member_reports_self_read on public.tc_call_member_reports for select to authenticated using (reporter_id = (select auth.uid()));
drop policy if exists tc_call_member_reports_super_admin_read on public.tc_call_member_reports;
create policy tc_call_member_reports_super_admin_read on public.tc_call_member_reports for select to authenticated using ((select private.is_super_admin()));

revoke all on public.tc_call_member_preferences from anon, authenticated;
revoke all on public.tc_call_member_blocks from anon, authenticated;
revoke all on public.tc_call_member_reports from anon, authenticated;
grant select on public.tc_call_member_preferences, public.tc_call_member_blocks, public.tc_call_member_reports to authenticated;

create or replace function public.tc_get_my_call_preferences()
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_dnd boolean;
begin
 if v_user is null then raise exception 'Sign in required'; end if;
 insert into public.tc_call_member_preferences(user_id) values(v_user) on conflict(user_id) do nothing;
 select do_not_disturb into v_dnd from public.tc_call_member_preferences where user_id=v_user;
 return coalesce(v_dnd,false);
end; $$;

create or replace function public.tc_update_my_call_preferences(p_do_not_disturb boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
 if v_user is null then raise exception 'Sign in required'; end if;
 insert into public.tc_call_member_preferences(user_id,do_not_disturb,updated_at)
 values(v_user,coalesce(p_do_not_disturb,false),now())
 on conflict(user_id) do update set do_not_disturb=excluded.do_not_disturb,updated_at=now();
 return coalesce(p_do_not_disturb,false);
end; $$;

create or replace function public.tc_list_my_blocked_call_members()
returns table(member_id uuid, display_name text)
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 return query select p.id,coalesce(nullif(btrim(p.full_name),''),'TAMILAN CAREERS member')::text
 from public.tc_call_member_blocks b join public.profiles p on p.id=b.blocked_id
 where b.blocker_id=auth.uid() order by b.created_at desc;
end; $$;

create or replace function public.tc_block_call_member(p_member_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 if p_member_id is null or p_member_id=auth.uid() then raise exception 'Choose another member'; end if;
 if not exists(select 1 from public.profiles p where p.id=p_member_id and coalesce(p.account_status,'active')='active') then raise exception 'Member is not available'; end if;
 insert into public.tc_call_member_blocks(blocker_id,blocked_id) values(auth.uid(),p_member_id) on conflict(blocker_id,blocked_id) do nothing;
end; $$;

create or replace function public.tc_unblock_call_member(p_member_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 delete from public.tc_call_member_blocks where blocker_id=auth.uid() and blocked_id=p_member_id;
end; $$;

create or replace function public.tc_report_call_member(p_member_id uuid,p_reason text,p_details text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 if p_member_id is null or p_member_id=auth.uid() then raise exception 'Choose another member'; end if;
 if p_reason not in ('harassment','spam','inappropriate','impersonation','other') then raise exception 'Choose a valid report reason'; end if;
 if not exists(select 1 from public.profiles p where p.id=p_member_id) then raise exception 'Member not found'; end if;
 if char_length(coalesce(p_details,''))>1000 then raise exception 'Report details are too long'; end if;
 insert into public.tc_call_member_reports(reporter_id,reported_id,reason,details)
 values(auth.uid(),p_member_id,p_reason,left(coalesce(p_details,''),1000)) returning id into v_id;
 return v_id;
end; $$;

drop function if exists public.tc_list_call_members();
create function public.tc_list_call_members()
returns table(member_id uuid, display_name text, do_not_disturb boolean)
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 return query
 select p.id,coalesce(nullif(btrim(p.full_name),''),'TAMILAN CAREERS member')::text,
        coalesce(pref.do_not_disturb,false)
 from public.profiles p
 left join public.tc_call_member_preferences pref on pref.user_id=p.id
 where p.id <> auth.uid()
   and coalesce(p.account_status,'active')='active'
   and not exists(select 1 from public.tc_call_member_blocks b where
     (b.blocker_id=auth.uid() and b.blocked_id=p.id) or
     (b.blocker_id=p.id and b.blocked_id=auth.uid()))
 order by coalesce(nullif(btrim(p.full_name),''),'TAMILAN CAREERS member');
end; $$;

create or replace function public.tc_create_call_room_for_member(p_target_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_caller uuid:=auth.uid(); v_name text; v_room uuid;
begin
 if v_caller is null then raise exception 'Sign in required'; end if;
 if p_target_user_id is null or p_target_user_id=v_caller then raise exception 'Choose another TAMILAN CAREERS member'; end if;
 select coalesce(nullif(btrim(p.full_name),''),'TAMILAN CAREERS member') into v_name
 from public.profiles p where p.id=p_target_user_id and coalesce(p.account_status,'active')='active';
 if not found then raise exception 'This member is not available'; end if;
 if exists(select 1 from public.tc_call_member_preferences pref where pref.user_id=p_target_user_id and pref.do_not_disturb) then raise exception 'This member is not accepting calls right now'; end if;
 if exists(select 1 from public.tc_call_member_blocks b where (b.blocker_id=v_caller and b.blocked_id=p_target_user_id) or (b.blocker_id=p_target_user_id and b.blocked_id=v_caller)) then raise exception 'Calling is unavailable between these members'; end if;
 if exists(select 1 from public.tc_call_rooms r where r.status in ('ringing','accepted') and r.created_at>now()-interval '3 minutes' and (r.caller_id in (v_caller,p_target_user_id) or r.callee_id in (v_caller,p_target_user_id))) then raise exception 'One of these members is already on a call'; end if;
 if (select count(*) from public.tc_call_rooms r where r.caller_id=v_caller and r.created_at>now()-interval '1 minute')>=5 then raise exception 'Please wait before placing another call'; end if;
 insert into public.tc_call_rooms(caller_id,callee_id,status) values(v_caller,p_target_user_id,'ringing') returning id into v_room;
 return jsonb_build_object('room_id',v_room,'callee_id',p_target_user_id,'callee_name',v_name);
end; $$;

revoke all on function public.tc_get_my_call_preferences() from public, anon;
revoke all on function public.tc_update_my_call_preferences(boolean) from public, anon;
revoke all on function public.tc_list_my_blocked_call_members() from public, anon;
revoke all on function public.tc_block_call_member(uuid) from public, anon;
revoke all on function public.tc_unblock_call_member(uuid) from public, anon;
revoke all on function public.tc_report_call_member(uuid,text,text) from public, anon;
revoke all on function public.tc_list_call_members() from public, anon;
revoke all on function public.tc_create_call_room_for_member(uuid) from public, anon;
grant execute on function public.tc_get_my_call_preferences() to authenticated;
grant execute on function public.tc_update_my_call_preferences(boolean) to authenticated;
grant execute on function public.tc_list_my_blocked_call_members() to authenticated;
grant execute on function public.tc_block_call_member(uuid) to authenticated;
grant execute on function public.tc_unblock_call_member(uuid) to authenticated;
grant execute on function public.tc_report_call_member(uuid,text,text) to authenticated;
grant execute on function public.tc_list_call_members() to authenticated;
grant execute on function public.tc_create_call_room_for_member(uuid) to authenticated;
