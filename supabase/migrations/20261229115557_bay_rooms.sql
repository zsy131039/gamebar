begin;
-- 仅新建账号时选择屿川。现有账号即使再次初始化也不覆盖装备。
create or replace function gamebar_private.create_account(uid uuid) returns void language plpgsql set search_path=public,pg_temp as $$
begin
 insert into profiles(user_id,username) values(uid,'岛友'||left(replace(uid::text,'-',''),12)) on conflict(user_id) do nothing;
 insert into player_settings(user_id) values(uid) on conflict do nothing;
 insert into player_points(user_id) values(uid) on conflict do nothing;
 insert into player_reputation(user_id) values(uid) on conflict do nothing;
 insert into scores(user_id) values(uid) on conflict do nothing;
 insert into player_inventory(user_id,item,kind,equipped)
 select uid,id,kind,id in ('tea','wear33') or (id='M39' and not exists(
  select 1 from player_inventory where user_id=uid and kind='model' and equipped))
 from shop_items where id in ('tea','bunny','F38','M39','wear33') on conflict do nothing;
end; $$;


alter table public.match_records drop constraint match_records_game_check,
 add constraint match_records_game_check check(game in ('go','chess','five','cards','horror','hide'));

-- 先离开的人单独结算，保留同一对局编号。重试只补尚未入账的参加者。
create function gamebar_private.bay(mid uuid,room int,bot boolean,started timestamptz,ended timestamptz,why text,players jsonb)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare
 p record;r player_reputation%rowtype;s scores%rowtype;
 award int;before_rep int;new_balance int;finished boolean;
begin
 if room not in (1,2) or ended<started or jsonb_array_length(players) not between 1 and 8
 or (bot and jsonb_array_length(players)<>1) then raise exception '海湾对局无效';end if;
 insert into match_records(id,room_id,game,ai,started_at,ended_at,reason)
 values(mid,room,'hide',bot,started,ended,why) on conflict(id) do update set
 ended_at=excluded.ended_at,reason=excluded.reason where match_records.game='hide' and excluded.ended_at>match_records.ended_at;
 perform from match_records where id=mid and game='hide' and room_id=room and ai=bot and started_at=started for update;
 if not found then raise exception '场次不匹配';end if;
 for p in select * from jsonb_to_recordset(players) as u(uid uuid,outcome text) order by uid loop
  if p.outcome not in ('win','loss','complete','exit') then raise exception '无效结果'; end if;
  if exists(select from match_players where match_id=mid and user_id=p.uid) then continue; end if;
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
  insert into match_players(match_id,user_id,result,points,rep_delta) values(mid,p.uid,p.outcome,award,r.reputation-before_rep);
  update player_points set balance=balance+award where user_id=p.uid returning balance into strict new_balance;
  insert into points_log(user_id,match_id,delta,balance) values(p.uid,mid,award,new_balance);
  update scores set total=total+award,completed=completed+finished::int,wins=wins+(p.outcome='win')::int where user_id=p.uid returning * into strict s;
  update player_reputation set reputation=r.reputation,streak=r.streak where user_id=p.uid;
  insert into reputation_logs(user_id,match_id,reason,delta,after,streak,warnings)
   values(p.uid,mid,case when finished then '海湾藏猫猫 · 正常完成' else '连续退出 '||r.streak||' 局' end,r.reputation-before_rep,r.reputation,r.streak,r.warnings);
  insert into user_achievements(user_id,achievement)
   select p.uid,id from achievements where (id='first' and s.completed>=1) or (id='win' and s.wins>=1)
   or (id='ten' and s.completed>=10) or (id='trust' and r.reputation=120) on conflict do nothing;
 end loop;
end;$$;
revoke all on function gamebar_private.bay(uuid,int,boolean,timestamptz,timestamptz,text,jsonb) from public,anon,authenticated;
grant execute on function gamebar_private.bay(uuid,int,boolean,timestamptz,timestamptz,text,jsonb) to gamebar_server;
commit;
