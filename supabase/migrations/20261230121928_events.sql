begin;
-- 活动与登录邀请完全独立。只允许游戏服务调用下方三个入口。
create table gamebar_private.events (
 id uuid primary key default gen_random_uuid(),
 title text not null check(char_length(title) between 1 and 40),
 description text not null default '' check(char_length(description)<=240),
 starts timestamptz not null, ends timestamptz,
 enabled boolean not null, revision int not null default 1,
 points int not null check(points between 0 and 1000000),
 items text[] not null default '{}',
 code_hash bytea unique, hint text, capacity int check(capacity between 1 and 1000000),
 editor uuid not null references public.profiles(user_id), updated_at timestamptz not null default now(),
 check(ends is null or ends>starts),
 check(points>0 or cardinality(items)>0),
 check(code_hash is not null or capacity is null)
);
create table gamebar_private.event_tasks (
 event_id uuid references gamebar_private.events on delete cascade, pos int,
 metric text not null check(metric in ('play','win','earn','checkin')),
 game text not null check(game in ('all','five','go','chess','cards','hide','horror')),
 goal int not null check(goal between 1 and 1000000),
 label text not null check(char_length(label)<=48),
 primary key(event_id,pos),check(metric<>'checkin' or game='all')
);
create table gamebar_private.event_checkins (
 event_id uuid references gamebar_private.events, user_id uuid references public.profiles on delete cascade,
 day date not null, stamped_at timestamptz not null default now(),primary key(event_id,user_id,day)
);
create table gamebar_private.event_claims (
 event_id uuid references gamebar_private.events,user_id uuid references public.profiles on delete cascade,
 title text not null,points int not null,items text[] not null,claimed_at timestamptz not null default now(),
 primary key(event_id,user_id)
);
create index event_claims_player on gamebar_private.event_claims(user_id,claimed_at desc);
alter table gamebar_private.events enable row level security;
alter table gamebar_private.event_tasks enable row level security;
alter table gamebar_private.event_checkins enable row level security;
alter table gamebar_private.event_claims enable row level security;
revoke all on gamebar_private.events,gamebar_private.event_tasks,gamebar_private.event_checkins,gamebar_private.event_claims from public,anon,authenticated,gamebar_server;

create function gamebar_private.save_event(uid uuid, draft jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare eid uuid:=(draft->>'id')::uuid; prior gamebar_private.events%rowtype;
 name text:=trim(draft->>'title'); descr text:=trim(coalesce(draft->>'description',''));
 opening timestamptz:=(draft->>'starts')::timestamptz; closing timestamptz:=(draft->>'ends')::timestamptz;
 published boolean:=(draft->>'enabled')::boolean; credit int:=(draft->>'points')::int;
 voucher boolean:=draft->>'kind'='code'; code text:=upper(trim(coalesce(draft->>'code','')));
 digest bytea; suffix text; cap int:=(draft->>'capacity')::int; prizes text[]; n int; t jsonb;
begin
 if not exists(select from gamebar_private.staff where user_id=uid) then raise exception '没有管理权限';end if;
 if eid is not null then
  select * into prior from gamebar_private.events where id=eid for update;
  if not found or prior.revision is distinct from (draft->>'revision')::int then raise exception '活动已更新，请刷新后重新编辑';end if;
  if (prior.code_hash is not null) is distinct from voucher then raise exception '不能更改活动类型';end if;
 end if;
 if name is null or length(name) not between 1 and 40 or length(descr)>240 or published is null
    or voucher is null or draft->>'kind' not in ('code','task') then raise exception '请检查活动名称和说明';end if;
 if opening is null or not isfinite(opening) or (closing is not null and (closing<=opening or not isfinite(closing))) then
  raise exception '结束时间须晚于开始时间';end if;
 if jsonb_typeof(draft->'items') is distinct from 'array' or jsonb_typeof(draft->'tasks') is distinct from 'array'
 then raise exception '请检查奖品和任务';end if;
 select coalesce(array_agg(distinct sku),'{}') into prizes from jsonb_array_elements_text(draft->'items') k(sku);
 if credit is null or credit not between 0 and 1000000 or (credit=0 and cardinality(prizes)=0)
   or cardinality(prizes)>8 or (select count(*) from public.shop_items where id=any(prizes))<>cardinality(prizes)
 then raise exception '请设置有效积分或选择 1–8 件商店奖品';end if;
 n:=jsonb_array_length(draft->'tasks');
 if voucher then
  if n<>0 then raise exception '兑换码不需要任务';end if;
  if cap is not null and (cap not between 1 and 1000000 or cap<(select count(*) from gamebar_private.event_claims where event_id=eid))
   then raise exception '名额不能小于已兑换人数，留空表示不限';end if;
  if code='' and eid is not null then digest:=prior.code_hash;suffix:=prior.hint;
  else
   if code collate "C" !~ '^[A-Z0-9一-鿿_-]{4,40}$' then raise exception '兑换码需为 4–40 位中文、字母、数字、下划线或短横线';end if;
   digest:=sha256(convert_to(code,'UTF8'));suffix:=right(code,2);
  end if;
  if exists(select from gamebar_private.events where code_hash=digest and id is distinct from eid) then raise exception '此兑换码已存在';end if;
 else
  if n not between 1 and 8 then raise exception '每项活动需要 1–8 个任务';end if;
  cap:=null;
 end if;
 if eid is null then
  insert into gamebar_private.events(title,description,starts,ends,enabled,points,items,code_hash,hint,capacity,editor)
  values(name,descr,opening,closing,published,credit,prizes,digest,suffix,cap,uid) returning id into eid;
 else
  update gamebar_private.events set title=name,description=descr,starts=opening,ends=closing,enabled=published,
    points=credit,items=prizes,code_hash=digest,hint=suffix,capacity=cap,revision=revision+1,editor=uid,updated_at=now() where id=eid;
  delete from gamebar_private.event_tasks where event_id=eid;
 end if;
 for i in 1..n loop
  t:=draft->'tasks'->(i-1);
  if coalesce(t->>'metric','') not in ('play','win','earn','checkin')
    or coalesce(t->>'game','') not in ('all','five','go','chess','cards','hide','horror')
    or (t->>'metric'='checkin' and t->>'game'<>'all')
    or coalesce((t->>'goal')::int,0) not between 1 and 1000000 or length(t->>'label')>48 then raise exception '任务类型、名称或数量有误';end if;
  insert into gamebar_private.event_tasks values(eid,i,t->>'metric',t->>'game',(t->>'goal')::int,trim(coalesce(t->>'label','')));
 end loop;
 return eid;
end;$$;

-- 只统计时段内已结算的真人记录；退出和观众没有进度。按北京时间自然日签到。
create function gamebar_private.task_progress(uid uuid, e gamebar_private.events) returns jsonb
language sql stable set search_path='' as $$
 with results as materialized (
   select m.game,p.result,p.points from public.match_players p join public.match_records m on m.id=p.match_id
   where p.user_id=uid and p.result<>'exit' and m.ended_at>=e.starts and m.ended_at<=now() and (e.ends is null or m.ended_at<e.ends)
 )
 select coalesce(jsonb_agg(jsonb_build_object('metric',t.metric,'game',t.game,'goal',t.goal,'label',t.label,
 'progress',case when t.metric='checkin' then
  (select count(*) from gamebar_private.event_checkins c where c.user_id=uid and c.event_id=t.event_id and c.stamped_at>=e.starts and (e.ends is null or c.stamped_at<e.ends))
 else (select case t.metric when 'win' then count(*) filter(where r.result in ('win','escaped'))
   when 'earn' then coalesce(sum(r.points),0) else count(*) end from results r where t.game='all' or r.game=t.game) end)
 order by t.pos),'[]') from gamebar_private.event_tasks t where t.event_id=e.id
$$;
create function gamebar_private.event_board(uid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare staff boolean:=exists(select from gamebar_private.staff where user_id=uid);
begin
 return jsonb_build_object('now',floor(extract(epoch from now())*1000),
  'entries',(select coalesce(jsonb_agg(
    jsonb_build_object('id',e.id,'kind',case when e.code_hash is null then 'task' else 'code' end,
      'title',e.title,'starts',e.starts,'ends',e.ends,'enabled',e.enabled,'revision',e.revision,
      'claimed',c.user_id is not null)
    ||case when staff or now()>=e.starts then
      jsonb_build_object('description',e.description,'points',e.points,'items',e.items,'tasks',gamebar_private.task_progress(uid,e),
       'checked',exists(select from gamebar_private.event_checkins x where x.event_id=e.id and x.user_id=uid and x.stamped_at>=e.starts and x.day=(now() at time zone 'Asia/Shanghai')::date))
      else '{}'::jsonb end
    ||case when staff then jsonb_build_object('hint',e.hint,'capacity',e.capacity,
        'used',(select count(*) from gamebar_private.event_claims a where a.event_id=e.id))
      else '{}'::jsonb end
    order by e.starts desc,e.id),'[]')
    from gamebar_private.events e left join gamebar_private.event_claims c on c.event_id=e.id and c.user_id=uid
    where staff or (e.enabled and e.code_hash is null and (e.ends is null or e.ends>now()))),
  'history',(select coalesce(jsonb_agg(jsonb_build_object('title',h.title,'points',h.points,'items',h.items,'at',h.claimed_at)
    order by h.claimed_at desc),'[]') from (select * from gamebar_private.event_claims where user_id=uid order by claimed_at desc limit 30) h));
end;$$;

create function gamebar_private.event_action(uid uuid,op text,eid uuid,code text,rev int) returns text
language plpgsql security definer set search_path='' as $$
declare e gamebar_private.events%rowtype; stamp timestamptz; bal int; names text; added int;
begin
 if exists(select from gamebar_private.restrictions where user_id=uid and banned_until>now()) then raise exception '账号已被封禁';end if;
 if op='redeem' then
  if code is null or length(trim(code)) not between 4 and 40 then raise exception '请核对兑换码';end if;
  select * into e from gamebar_private.events where code_hash=sha256(convert_to(upper(trim(code)),'UTF8')) for update;
 elsif op in ('claim','checkin') then
  select * into e from gamebar_private.events where id=eid and code_hash is null for update;
 else raise exception '活动操作无效'; end if;
 if e.id is null or not e.enabled then raise exception '兑换码无效或活动已下架';end if;
 if op<>'redeem' and e.revision is distinct from rev then raise exception '活动内容已更新，请刷新后重试';end if;
 stamp:=clock_timestamp();
 if stamp<e.starts then raise exception '活动尚未开始'; end if;
 if stamp>=e.ends then raise exception '活动已结束';end if;
 if exists(select from gamebar_private.event_claims where user_id=uid and event_id=e.id) then raise exception '该账号已领取过这份奖品';end if;
 if op='checkin' then
   if not exists(select from gamebar_private.event_tasks where event_id=e.id and metric='checkin') then raise exception '该活动无需签到';end if;
   insert into gamebar_private.event_checkins as c values(e.id,uid,(stamp at time zone 'Asia/Shanghai')::date,stamp)
    on conflict(event_id,user_id,day) do update set stamped_at=excluded.stamped_at where c.stamped_at<e.starts;
   if not found then raise exception '今天已经签到';end if;
   return '签到成功';
 elsif op='redeem' then
   if e.capacity is not null and (select count(*) from gamebar_private.event_claims where event_id=e.id)>=e.capacity then raise exception '兑换名额已用完';end if;
 else
   if not exists(select from gamebar_private.event_tasks where event_id=e.id) or exists(
     select from jsonb_array_elements(gamebar_private.task_progress(uid,e)) t where (t->>'progress')::bigint<(t->>'goal')::int
   ) then raise exception '请先完成全部活动任务';end if;
 end if;
 -- 抢占名额、积分入账、发放物品与留痕在同一事务。已购的物品不重复入库，不改变穿搭。
 insert into gamebar_private.event_claims values(e.id,uid,e.title,e.points,e.items,stamp);
 if e.points>0 then
  update public.player_points set balance=balance+e.points where user_id=uid returning balance into strict bal;
  insert into public.points_log(user_id,delta,balance) values(uid,e.points,bal);
 end if;
 insert into public.player_inventory(user_id,item,kind)
   select uid,id,kind from public.shop_items where id=any(e.items) on conflict do nothing;
 get diagnostics added=row_count;
 select string_agg(name,'、' order by id) into names from public.shop_items where id=any(e.items);
 return '领取成功' || case when e.points>0 then ' · +'||e.points||' 积分' else '' end
   ||coalesce(' · '||names,'')||case when added<cardinality(e.items) then '（已拥有物品不重复发放）' else '' end;
end;$$;

revoke all on function gamebar_private.event_action(uuid,text,uuid,text,int),gamebar_private.save_event(uuid,jsonb),
 gamebar_private.event_board(uuid),gamebar_private.task_progress(uuid,gamebar_private.events) from public,anon,authenticated,gamebar_server;
grant execute on function gamebar_private.event_action(uuid,text,uuid,text,int),gamebar_private.save_event(uuid,jsonb),
 gamebar_private.event_board(uuid) to gamebar_server;
commit;
