begin;
-- 管理端与数据库约束使用相同的游戏选项。
create or replace function gamebar_private.save_event(uid uuid, draft jsonb) returns uuid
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
    or coalesce(t->>'game','') not in ('all','five','go','chess','cards','hide','horror','battle')
    or (t->>'metric'='checkin' and t->>'game'<>'all')
    or coalesce((t->>'goal')::int,0) not between 1 and 1000000 or length(t->>'label')>48 then raise exception '任务类型、名称或数量有误';end if;
  insert into gamebar_private.event_tasks values(eid,i,t->>'metric',t->>'game',(t->>'goal')::int,trim(coalesce(t->>'label','')));
 end loop;
 return eid;
end;$$;
revoke all on function gamebar_private.save_event(uuid,jsonb) from public,anon,authenticated;
grant execute on function gamebar_private.save_event(uuid,jsonb) to gamebar_server;
commit;
