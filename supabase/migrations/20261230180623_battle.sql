begin;
alter table public.match_records drop constraint match_records_game_check,
 add constraint match_records_game_check check(game in ('go','chess','five','cards','horror','hide','battle'));
alter table gamebar_private.event_tasks drop constraint event_tasks_game_check,
 add constraint event_tasks_game_check check(game in ('all','go','chess','five','cards','horror','hide','battle'));

-- 先离开的人单独结算，保留同一对局编号。重试只补尚未入账的参加者。
create function gamebar_private.battle(mid uuid,started timestamptz,ended timestamptz,why text,players jsonb)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare
 room constant int:=1; bot constant boolean:=false;
 p record;r player_reputation%rowtype;s scores%rowtype;
 award int;before_rep int;new_balance int;finished boolean;
begin
 if ended<started or ended>started+interval '30 minutes' or jsonb_array_length(players) not between 1 and 10 then raise exception '战场对局无效';end if;
 insert into match_records(id,room_id,game,ai,started_at,ended_at,reason)
 values(mid,room,'battle',bot,started,ended,why) on conflict(id) do update set
 ended_at=excluded.ended_at,reason=excluded.reason where match_records.game='battle' and excluded.ended_at>match_records.ended_at;
 perform from match_records where id=mid and game='battle' and room_id=room and ai=bot and started_at=started for update;
 if not found then raise exception '场次不匹配';end if;
 for p in select * from jsonb_to_recordset(players) as u(uid uuid,outcome text) order by uid loop
  if p.outcome is null or p.outcome not in ('win','loss','complete','exit') then raise exception '无效结果'; end if;
  if exists(select from match_players where match_id=mid and user_id=p.uid) then continue; end if;
  select * into strict r from player_reputation where user_id=p.uid for update;
  before_rep:=r.reputation;
  finished:=p.outcome<>'exit';
  award:=case when not finished then 0 when p.outcome='win' then 15 else 10 end;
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
   values(p.uid,mid,case when finished then '多人战场 · 正常完成' else '连续退出 '||r.streak||' 局' end,r.reputation-before_rep,r.reputation,r.streak,r.warnings);
  insert into user_achievements(user_id,achievement)
   select p.uid,id from achievements where (id='first' and s.completed>=1) or (id='win' and s.wins>=1)
   or (id='ten' and s.completed>=10) or (id='trust' and r.reputation=120) on conflict do nothing;
 end loop;
end;$$;
revoke all on function gamebar_private.battle(uuid,timestamptz,timestamptz,text,jsonb) from public,anon,authenticated;
grant execute on function gamebar_private.battle(uuid,timestamptz,timestamptz,text,jsonb) to gamebar_server;
commit;
