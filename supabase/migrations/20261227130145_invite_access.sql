begin;
-- 只把邀请码摘要存入私有表。一次性票据绑定邮箱，五分钟内有效。
create table gamebar_private.invites(
 id uuid primary key default gen_random_uuid(), digest bytea not null unique,
 capacity int not null check(capacity>0), used int not null default 0 check(used between 0 and capacity),
 enabled boolean not null default true
);
create table gamebar_private.activations(
 user_id uuid primary key references public.profiles on delete cascade,
 invite uuid not null references gamebar_private.invites,
 activated_at timestamptz not null default now(), verified_email bytea
);
create table gamebar_private.tickets(
 id uuid primary key default gen_random_uuid(), invite uuid not null references gamebar_private.invites,
 email_hash bytea not null, signup boolean not null, registered uuid,
 expires timestamptz not null default now()+interval '5 minutes'
);
create index ticket_expiry on gamebar_private.tickets(expires);
create table gamebar_private.game_sessions(
 session_id uuid primary key references auth.sessions(id) on delete cascade,
 user_id uuid not null references gamebar_private.activations on delete cascade
);
create index game_sessions_by_user on gamebar_private.game_sessions(user_id);
revoke all on all tables in schema gamebar_private from anon, authenticated, public;

create schema gamebar_gate;
revoke all on schema gamebar_gate from public;
grant usage on schema gamebar_gate to anon,authenticated;

create function gamebar_gate.ticket(address text,code text,register boolean) returns uuid
 language plpgsql security definer set search_path='' as $$
declare inv gamebar_private.invites%rowtype; t uuid;
begin
 if address is null or length(address) not between 3 and 320 or register is null or code is null
   or upper(trim(code)) !~ '^[A-Z0-9]{3}-[A-Z0-9]{3}-[A-Z0-9]{3}$' then raise exception '邀请码格式应为 XXX-XXX-XXX';end if;
 select * into inv from gamebar_private.invites where enabled and digest=sha256(convert_to(upper(trim(code)),'UTF8'));
 if not found then raise exception '邀请码无效，请核对后重试';end if;
 if register and inv.used>=inv.capacity then raise exception '邀请码名额已满，已激活的账号可继续登录';end if;
 delete from gamebar_private.tickets where expires<=now();
 insert into gamebar_private.tickets(invite,email_hash,signup)
 values(inv.id,sha256(convert_to(lower(trim(address)),'UTF8')),register) returning id into t;
 return t;
end;$$;

-- 串行锁定名额和账号。用同一码重新登录不会再次消耗名额。
create function gamebar_private.activate(uid uuid,inv uuid) returns void
 language plpgsql set search_path='' as $$
declare existing uuid;
begin
 perform from gamebar_private.invites where id=inv and enabled for update;
 if not found then raise exception '邀请码已停用';end if;
 select invite into existing from gamebar_private.activations where user_id=uid;
 if found then
  if existing<>inv then raise exception '请使用首次激活该账号的邀请码';end if;
  return;
 end if;
 update gamebar_private.invites set used=used+1 where id=inv and used<capacity;
 if not found then raise exception '邀请码名额已满';end if;
 insert into gamebar_private.activations(user_id,invite) values(uid,inv);
end;$$;

-- 注册必须在同一事务中兑换有效票据，直接调用 Auth 注册也不能跳过。
create or replace function gamebar_private.on_signup() returns trigger language plpgsql security definer set search_path='' as $$
declare inv uuid;
begin
 update gamebar_private.tickets set registered=new.id
 where id=(new.raw_user_meta_data->>'game_ticket')::uuid and signup and registered is null and expires>now()
 and email_hash=sha256(convert_to(lower(trim(new.email)),'UTF8')) returning invite into inv;
 if not found then raise exception '缺少有效的注册邀请码';end if;
 perform gamebar_private.create_account(new.id);
 perform gamebar_private.activate(new.id,inv);
 return new;
end;$$;

create function gamebar_private.admitted(uid uuid,sid uuid) returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(select from gamebar_private.game_sessions gs
 join gamebar_private.activations a on a.user_id=gs.user_id
 join gamebar_private.invites i on i.id=a.invite
 where i.enabled and gs.user_id=uid and gs.session_id=sid)
$$;

create function gamebar_gate.allowed() returns boolean language sql stable security definer set search_path='' as $$
 select gamebar_private.admitted(auth.uid(),(auth.jwt()->>'session_id')::uuid)
$$;

create function gamebar_gate.enter(ticket uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();sid uuid:=(auth.jwt()->>'session_id')::uuid; email_key bytea; inv uuid;
begin
 select sha256(convert_to(lower(trim(u.email)),'UTF8')) into email_key from auth.users u
 join auth.sessions s on s.user_id=u.id where u.id=uid and s.id=sid;
 if not found or email_key is null then raise exception '登录已过期，请重新登录';end if;
 if ticket is not null then
  delete from gamebar_private.tickets t where t.id=ticket and t.expires>now() and t.email_hash=email_key
   and ((t.signup and t.registered=uid) or (not t.signup and (auth.jwt()->'amr') @> '[{"method":"password"}]'::jsonb))
   returning t.invite into inv;
  if not found then raise exception '邀请码校验已过期，请重新登录';end if;
  perform gamebar_private.activate(uid,inv);
  insert into gamebar_private.game_sessions(session_id,user_id) values(sid,uid) on conflict do nothing;
 end if;
 return jsonb_build_object('allowed',gamebar_private.admitted(uid,sid),
   'verified',exists(select from gamebar_private.activations where user_id=uid and verified_email=email_key));
end;$$;

-- 验证邮件的登录链接只登记邮箱所有权，不授予游戏会话。
create function gamebar_gate.verify_mail() returns boolean language plpgsql security definer set search_path='' as $$
declare j jsonb:=auth.jwt();
begin
 if not coalesce((j->'amr') @> '[{"method":"otp"}]'::jsonb or (j->'amr') @> '[{"method":"magiclink"}]'::jsonb,false)
    or nullif(j->>'email','') is null then return false; end if;
 update gamebar_private.activations a set verified_email=sha256(convert_to(lower(trim(u.email)),'UTF8'))
 from auth.users u join auth.sessions s on s.user_id=u.id
 where a.user_id=auth.uid() and u.id=a.user_id and s.id=(j->>'session_id')::uuid and u.email=j->>'email';
 return found;
end;$$;
revoke all on all functions in schema gamebar_private from public,anon,authenticated;
grant execute on function gamebar_private.admitted(uuid,uuid) to gamebar_server;
revoke all on all functions in schema gamebar_gate from public,anon,authenticated;
grant execute on function gamebar_gate.ticket(text,text,boolean) to anon,authenticated;
grant execute on function gamebar_gate.allowed(),gamebar_gate.enter(uuid),gamebar_gate.verify_mail() to authenticated;

create function public.game_ticket(address text, code text, register boolean) returns uuid
 language sql security invoker set search_path='' as $$ select gamebar_gate.ticket(address,code,register) $$;
create function public.game_enter(ticket uuid) returns jsonb
 language sql security invoker set search_path='' as $$ select gamebar_gate.enter(ticket) $$;
create function public.game_verify_mail() returns boolean
 language sql security invoker set search_path='' as $$ select gamebar_gate.verify_mail() $$;
revoke all on function public.game_ticket(text,text,boolean),public.game_enter(uuid),public.game_verify_mail() from public,anon,authenticated;
grant execute on function public.game_ticket(text,text,boolean) to anon,authenticated;
grant execute on function public.game_enter(uuid),public.game_verify_mail() to authenticated;

-- 已登录但未验证邀请码的会话只能看公开目录。
do $$declare t text;
begin
 foreach t in array array['profiles','player_settings','user_achievements','player_points','points_log',
 'player_inventory','player_reputation','reputation_logs','friend_requests','friends','match_records','match_players','reports'] loop
  execute format('create policy require_invitation on public.%I as restrictive for all to authenticated using ((select gamebar_gate.allowed())) with check ((select gamebar_gate.allowed()))',t);
 end loop;
end;$$;
notify pgrst, 'reload schema';
commit;
