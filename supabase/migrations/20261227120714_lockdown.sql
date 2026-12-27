begin;
alter table public.player_settings
 add column quality text not null default 'medium' check(quality in ('low','medium','high')),
 add column volume integer not null default 32 check(volume between 0 and 100),
 add column gentle boolean not null default false;
alter table public.match_records drop constraint match_records_game_check,
 add constraint match_records_game_check check(game in ('go','chess','five','cards','horror'));
alter table public.match_players drop constraint match_players_result_check,
 add constraint match_players_result_check check(result in ('win','draw','loss','exit','complete','escaped','failed')),
 add column late boolean not null default false;

create function gamebar_private.video(uid uuid,q text,vol int,soft boolean) returns void
 language sql security definer set search_path='' as $$
 update public.player_settings set quality=q,volume=vol,gentle=soft where user_id=uid
$$;
-- 死亡或中途退出者先落库，存活者在最终撤离时一起结算。重试沿用同一场次和结束时间。
create function gamebar_private.lockdown(mid uuid,started timestamptz,ended timestamptz,why text,players jsonb)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare p record; r player_reputation%rowtype; s scores%rowtype; award int; prev int; bal int; cleared boolean;
begin
 if ended<started or jsonb_array_length(players) not between 1 and 4 then raise exception '无效的结算';end if;
 insert into match_records(id,room_id,game,ai,started_at,ended_at,reason)
 values(mid,1,'horror',false,started,ended,why) on conflict(id) do update set
 ended_at=excluded.ended_at,reason=excluded.reason where match_records.game='horror' and excluded.ended_at>match_records.ended_at;
 perform from match_records where id=mid and game='horror' and started_at=started for update;
 if not found then raise exception '场次不匹配';end if;
 for p in select * from jsonb_to_recordset(players) as u(uid uuid,outcome text,late boolean) order by uid loop
  if p.outcome not in ('escaped','failed','exit') then raise exception '未知结算类型';end if;
  if exists(select from match_players where match_id=mid and user_id=p.uid) then continue; end if;
  select * into strict r from player_reputation where user_id=p.uid for update;
  prev:=r.reputation; cleared:=p.outcome='escaped';
  award:=case when cleared then greatest(2,30-floor(greatest(0,extract(epoch from ended-started)-900)/60)::int)
    when p.outcome='exit' then 0 else 2 end;
  if p.late then award:=round(award*0.8);end if;
  if p.outcome='exit' then
   r.streak:=r.streak+1;
   if r.streak>3 then r.reputation:=greatest(0,r.reputation-10);end if;
  else
   r.streak:=0;
   if cleared then r.reputation:=least(120,r.reputation+3);end if;
  end if;
  insert into match_players(match_id,user_id,result,points,rep_delta,late) values(mid,p.uid,p.outcome,award,r.reputation-prev,p.late);
  update player_points set balance=balance+award where user_id=p.uid returning balance into strict bal;
  insert into points_log(user_id,match_id,delta,balance) values(p.uid,mid,award,bal);
  update scores set total=total+award,completed=completed+(p.outcome<>'exit')::int,wins=wins+cleared::int
    where user_id=p.uid returning * into strict s;
  update player_reputation set reputation=r.reputation,streak=r.streak where user_id=p.uid;
  insert into reputation_logs(user_id,match_id,reason,delta,after,streak,warnings) values(p.uid,mid,
    case when cleared then '地下封锁 · 成功撤离' when p.outcome='failed' then '地下封锁 · 未能撤离' else '连续退出 '||r.streak||' 局' end,
    r.reputation-prev,r.reputation,r.streak,r.warnings);
  insert into user_achievements(user_id,achievement)
   select p.uid,id from achievements where (id='first' and s.completed>=1) or (id='win' and s.wins>=1)
   or (id='ten' and s.completed>=10) or (id='trust' and r.reputation=120) on conflict do nothing;
 end loop;
end;$$;
revoke all on all functions in schema gamebar_private from public,anon,authenticated;
grant execute on function gamebar_private.video(uuid,text,int,boolean),
 gamebar_private.lockdown(uuid,timestamptz,timestamptz,text,jsonb) to gamebar_server;
commit;
