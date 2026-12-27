begin;
-- 所有下列函数只供可信后端通过 Session pooler 调用。每次调用为一个事务。
create function gamebar_private.settle(mid uuid,room int,mode text,bot boolean,started timestamptz,why text,players jsonb)
returns boolean language plpgsql set search_path=public,pg_temp as $$
declare
 p record;r player_reputation%rowtype;s scores%rowtype;
 award int;before_rep int;new_balance int;finished boolean;
begin
 insert into match_records(id,room_id,game,ai,started_at,reason) values(mid,room,mode,bot,started,why) on conflict(id) do nothing;
 if not found then return false;end if;
 if jsonb_array_length(players)<>(case when bot then 1 when mode='cards' then 3 else 2 end) or (bot and mode<>'go') then
  raise exception '参与人数错误';
 end if;
 for p in select * from jsonb_to_recordset(players) as u(uid uuid,outcome text) order by uid loop
  select * into strict r from player_reputation where user_id=p.uid for update;
  before_rep:=r.reputation;
  finished:=p.outcome<>'exit';
  award:=case when not finished then 0 when p.outcome='win' and not bot then 15 else 10 end;
  if finished then
   r.streak:=0;r.reputation:=least(120,r.reputation+3);
  else
   r.streak:=r.streak+1;
   if r.streak>3 then r.reputation:=greatest(0,r.reputation-10);end if;
  end if;
  insert into match_players values(mid,p.uid,p.outcome,award,r.reputation-before_rep);
  update player_points set balance=balance+award where user_id=p.uid returning balance into strict new_balance;
  insert into points_log(user_id,match_id,delta,balance) values(p.uid,mid,award,new_balance);
  update scores set total=total+award,completed=completed+finished::int,wins=wins+(p.outcome='win')::int where user_id=p.uid returning * into strict s;
  update player_reputation set reputation=r.reputation,streak=r.streak where user_id=p.uid;
  insert into reputation_logs(user_id,match_id,reason,delta,after,streak,warnings)
   values(p.uid,mid,case when finished then '正常完成' else '连续退出 '||r.streak||' 局' end,r.reputation-before_rep,r.reputation,r.streak,r.warnings);
  insert into user_achievements(user_id,achievement)
   select p.uid,id from achievements where (id='first' and s.completed>=1) or (id='win' and s.wins>=1)
   or (id='ten' and s.completed>=10) or (id='trust' and r.reputation=120) on conflict do nothing;
 end loop;
 return true;
end;$$;

create function gamebar_private.review(rid uuid,verified boolean) returns text language plpgsql set search_path=public,pg_temp as $$
declare
 complaint reports%rowtype;r player_reputation%rowtype;outcome text;old_rep int;
begin
 select * into strict complaint from reports where id=rid for update;
 if complaint.status<>'pending' then return complaint.action; end if;
 if verified is null then raise exception '请明确核实结果';end if;
 if not verified then
  update reports set status='rejected',action='未核实',reviewed_at=now() where id=rid;
  return '未核实';
 end if;
 select * into strict r from player_reputation where user_id=complaint.target for update;
 old_rep:=r.reputation;
 if exists(select from reports where match_id=complaint.match_id and target=complaint.target and status='verified') then
  outcome:='本局已处理，不重复处罚';
 else
  if r.warnings<2 then
   r.warnings:=r.warnings+1;outcome:='核实举报，第 '||r.warnings||' 次警告';
  else
   r.reputation:=least(30,r.reputation);outcome:='核实举报，信誉分限制至 30';
  end if;
  update player_reputation set reputation=r.reputation,warnings=r.warnings where user_id=r.user_id;
  insert into reputation_logs(user_id,match_id,report_id,reason,delta,after,streak,warnings)
   values(r.user_id,complaint.match_id,rid,outcome,r.reputation-old_rep,r.reputation,r.streak,r.warnings);
  perform pg_notify('gamebar_review',r.user_id::text);
 end if;
 update reports set status='verified',action=outcome,reviewed_at=now() where id=rid;
 return outcome;
end;$$;

create function gamebar_private.shop(uid uuid,sku text,buy boolean) returns void language plpgsql set search_path=public,pg_temp as $$
declare product shop_items%rowtype;credits int;
begin
 select * into product from shop_items where id=sku for share;
 if not found then raise exception '物品不存在';end if;
 select balance into strict credits from player_points where user_id=uid for update;
 if buy then
  if exists(select from player_inventory where user_id=uid and item=sku) then raise exception '你已拥有这件物品';end if;
  if credits<product.price then raise exception '积分不足，完成对局可获得积分';end if;
  insert into player_inventory(user_id,item,kind) values(uid,sku,product.kind);
  update player_points set balance=credits-product.price where user_id=uid;
  insert into points_log(user_id,item,delta,balance) values(uid,sku,-product.price,credits-product.price);
 else
  if not exists(select from player_inventory where user_id=uid and item=sku) then raise exception '请先购买';end if;
  update player_inventory set equipped=false where user_id=uid and kind=product.kind and equipped;
  update player_inventory set equipped=true where user_id=uid and item=sku;
 end if;
end;$$;

create function gamebar_private.profile(uid uuid,uname text,sex text,badge text,prefs jsonb) returns void language plpgsql set search_path=public,pg_temp as $$
begin
 if badge is not null and not exists(select from user_achievements where user_id=uid and achievement=badge) then raise exception '还未获得这枚徽章';end if;
 update profiles set username=uname,gender=sex,displayed=badge where user_id=uid;
 update player_settings set sound=(prefs->>'sound')::boolean,music=(prefs->>'music')::boolean,
 low=(prefs->>'low')::boolean,touch=(prefs->>'touch')::boolean,requests=(prefs->>'requests')::boolean where user_id=uid;
end;$$;

create function gamebar_private.friend(uid uuid,other uuid,op text) returns void language plpgsql set search_path=public,pg_temp as $$
declare a uuid:=least(uid,other);b uuid:=greatest(uid,other);
begin
 if uid=other then raise exception '不能添加自己';end if;
 perform 1 from profiles where user_id in (a,b) order by user_id for update;
 if op='add' then
  if not exists(select from player_settings where user_id=other and requests) then raise exception '对方暂不接受好友申请';end if;
  if exists(select from friends where user_id=a and peer=b) then raise exception '已经是好友';end if;
  insert into friend_requests(user_id,recipient) values(uid,other) on conflict do nothing;
  if not found then raise exception '已有待处理的申请';end if;
 elsif op in ('accept','decline') then
  delete from friend_requests where user_id=other and recipient=uid;
  if not found then raise exception '申请已失效';end if;
  if op='accept' then insert into friends(user_id,peer) values(a,b);end if;
 elsif op='remove' then
  delete from friends where user_id=a and peer=b;
 else raise exception '无效操作';end if;
end;$$;
revoke all on all functions in schema gamebar_private from public,anon,authenticated;
commit;
