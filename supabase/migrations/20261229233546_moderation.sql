begin;
create table gamebar_private.staff(
 user_id uuid primary key references public.profiles on delete cascade
);
create table gamebar_private.restrictions(
 user_id uuid primary key references public.profiles on delete cascade,
 banned_until timestamptz, muted_until timestamptz
);
create table gamebar_private.admin_log(
 id bigint generated always as identity primary key, actor uuid not null, target uuid not null,
 op text not null, reason text not null, details jsonb not null, created_at timestamptz not null default now()
);
revoke all on gamebar_private.staff,gamebar_private.restrictions,gamebar_private.admin_log from public,anon,authenticated,gamebar_server;
alter table gamebar_private.staff enable row level security;
alter table gamebar_private.restrictions enable row level security;
alter table gamebar_private.admin_log enable row level security;

-- 管理身份只认部署时指定的 UUID，昵称、用户元数据均不是授权依据。
create function gamebar_private.reserve_admin() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (lower(new.username)='admin') is distinct from exists(select from gamebar_private.staff where user_id=new.user_id)
 or (lower(new.username)='admin' and new.username<>'admin') then
   raise exception '管理员名称已保留'; end if;
 return new;
end;$$;
create trigger reserve_admin before insert or update of username on public.profiles
 for each row execute function gamebar_private.reserve_admin();

create function gamebar_gate.admin_address(code text) returns text language sql stable security definer set search_path='' as $$
 select u.email from gamebar_private.staff s join auth.users u on u.id=s.user_id
 join gamebar_private.activations a on s.user_id=a.user_id
 join gamebar_private.invites i on i.id=a.invite
 where i.enabled and length(code)<=32 and i.digest=sha256(convert_to(upper(trim(code)),'UTF8')) limit 1
$$;
create function public.game_admin_address(code text) returns text language sql stable security invoker set search_path='' as $$
 select gamebar_gate.admin_address(code)
$$;

create function gamebar_private.access_state(uid uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_strip_nulls(jsonb_build_object(
 'admin',exists(select from gamebar_private.staff where user_id=uid),
 'bannedUntil',(select banned_until from gamebar_private.restrictions where user_id=uid and banned_until>now()),
 'mutedUntil',(select muted_until from gamebar_private.restrictions where user_id=uid and muted_until>now())))
$$;

create function gamebar_gate.ban_state() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('bannedUntil',banned_until)
 from gamebar_private.restrictions where user_id=auth.uid() and banned_until>now()),'{}'::jsonb)
$$;
create or replace function public.game_enter(ticket uuid) returns jsonb language sql security invoker set search_path='' as $$
 select gamebar_gate.enter(ticket) || gamebar_gate.ban_state()
$$;
-- 封禁期间封锁所有经 Data API 的个人读写，登录仍能获知解封时间。
create or replace function gamebar_gate.allowed() returns boolean language sql stable security definer set search_path='' as $$
 select gamebar_private.admitted(auth.uid(),(auth.jwt()->>'session_id')::uuid) and gamebar_gate.ban_state()='{}'::jsonb
$$;

create function gamebar_private.dashboard(actor uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from gamebar_private.staff where user_id=actor) then raise exception '没有管理权限';end if;
 return jsonb_build_object('players',(select coalesce(jsonb_agg(jsonb_build_object(
 'id',p.user_id,'name',p.username,'balance',b.balance,'rep',r.reputation,'warnings',r.warnings)
 || gamebar_private.access_state(p.user_id) order by p.username),'[]')
 from public.profiles p join public.player_points b using(user_id) join public.player_reputation r using(user_id)),
 'reports',(select coalesce(jsonb_agg(jsonb_build_object(
 'id',q.id,'target',q.target,'author',q.user_id,'at',q.created_at,'reason',q.reason,'excerpt',q.excerpt,
 'channel',coalesce(q.channel,'对局记录'),'match',q.match_id,'status',q.status,'action',q.action)
 order by q.created_at desc),'[]') from public.reports q
 where q.status='pending' or q.id in (select id from public.reports where status<>'pending' order by reviewed_at desc limit 30)));
end;$$;

create function gamebar_private.moderate(actor_id uuid,subject uuid,operation text,amount integer,note text,rid uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.player_reputation%rowtype; previous int; answer text; deadline timestamptz; info jsonb:='{}'; old_until timestamptz;
begin
 if not exists(select from gamebar_private.staff where user_id=actor_id) then raise exception '没有管理权限';end if;
 if subject is null or not exists(select from public.profiles where user_id=subject) then raise exception '玩家不存在';end if;
 if note is null or length(trim(note)) not between 2 and 160 then raise exception '请填写 2–160 字处理原因'; end if;
 if operation in ('verify','reject') then
   perform from public.reports where id=rid and target=subject and status='pending' for update;
   if not found then raise exception '举报已处理或目标不匹配';end if;
   answer:=gamebar_private.review(rid,operation='verify');
   info:=jsonb_build_object('report',rid,'result',answer);
 elsif exists(select from gamebar_private.staff where user_id=subject) then raise exception '不能对管理员执行此操作';
 elsif operation in ('ban','mute','unban','unmute') then
   if operation in ('ban','mute') then
     if amount is null or amount not between 1 and 5256000 then raise exception '期限须为 1 分钟至 10 年';end if;
     deadline:=date_trunc('second',now())+make_interval(mins=>amount);
   end if;
   insert into gamebar_private.restrictions(user_id) values(subject) on conflict do nothing;
   if operation in ('ban','unban') then
     select banned_until into old_until from gamebar_private.restrictions where user_id=subject for update;
     update gamebar_private.restrictions set banned_until=deadline where user_id=subject;
     answer:=case when deadline is null then '已解除封禁' else '已封禁' end;
   else
     select muted_until into old_until from gamebar_private.restrictions where user_id=subject for update;
     update gamebar_private.restrictions set muted_until=deadline where user_id=subject;
     answer:=case when deadline is null then '已解除禁言' else '已禁言' end;
   end if;
   info:=jsonb_build_object('from',old_until,'until',deadline);
 elsif operation='balance' then
   if amount is null or amount not between 0 and 1000000000 then raise exception '积分须为 0–10 亿的整数';end if;
   select balance into strict previous from public.player_points where user_id=subject for update;
   update public.player_points set balance=amount where user_id=subject;
   insert into public.points_log(user_id,delta,balance) values(subject,amount-previous,amount);
   info:=jsonb_build_object('from',previous,'to',amount);answer:='积分余额已更新';
 elsif operation in ('rep','warn') then
   select * into strict r from public.player_reputation where user_id=subject for update;
   if operation='warn' then
     if r.warnings>=2 then raise exception '已有两次警告，请按核实举报流程处理';end if;
     r.warnings:=r.warnings+1;amount:=r.reputation;
     answer:='第 '||r.warnings||' 次警告';
   else
     if amount is null or amount not between 0 and 120 then raise exception '信誉须为 0–120 的整数';end if;
     answer:='信誉分已更新';
   end if;
   update public.player_reputation set warnings=r.warnings,reputation=amount where user_id=subject;
   insert into public.reputation_logs(user_id,reason,delta,after,streak,warnings)
    values(subject,answer||' · '||trim(note),amount-r.reputation,amount,r.streak,r.warnings);
   info:=jsonb_build_object('from',r.reputation,'to',amount,'warnings',r.warnings);
 else raise exception '不支持的管理操作';end if;
 insert into gamebar_private.admin_log(actor,target,op,reason,details) values(actor_id,subject,operation,trim(note),info);
 return jsonb_build_object('message',answer,'deadline',deadline);
end;$$;
revoke all on function gamebar_private.reserve_admin(),gamebar_private.access_state(uuid),
 gamebar_private.dashboard(uuid),gamebar_private.moderate(uuid,uuid,text,int,text,uuid),
 gamebar_gate.admin_address(text),public.game_admin_address(text),gamebar_gate.ban_state() from public,anon,authenticated;
grant execute on function gamebar_gate.admin_address(text),public.game_admin_address(text) to anon,authenticated;
grant execute on function gamebar_gate.ban_state() to authenticated;
grant execute on function gamebar_private.access_state(uuid),gamebar_private.dashboard(uuid),
 gamebar_private.moderate(uuid,uuid,text,int,text,uuid) to gamebar_server;
notify pgrst,'reload schema';
commit;
