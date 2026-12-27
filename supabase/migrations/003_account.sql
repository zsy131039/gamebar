begin;
create view gamebar_private.people as
 select p.user_id as id,p.username as name,a.name as badge,
 jsonb_object_agg(i.kind,s.value) as outfit
 from public.profiles p left join public.achievements a on p.displayed=a.id
 join public.player_inventory i on i.user_id=p.user_id and i.equipped
 join public.shop_items s on s.id=i.item
 group by p.user_id,a.name;
create view gamebar_private.cards as
 select id,name,badge,jsonb_build_object('color',outfit->>'skin','model',outfit->>'model') as look
 from gamebar_private.people;

create function gamebar_private.account(uid uuid) returns jsonb language sql stable
 set search_path=public,pg_temp as $$
 select to_jsonb(c) || jsonb_build_object(
  'gender',p.gender,'display',p.displayed,'settings',to_jsonb(ps)-'user_id',
  'balance',pp.balance,'score',s.total,'rep',r.reputation,'warnings',r.warnings,'streak',r.streak,
  'badges',(select jsonb_agg(to_jsonb(a)||jsonb_build_object('earned',ua.achievement is not null) order by a.id)
    from achievements a left join user_achievements ua on ua.achievement=a.id and ua.user_id=uid),
  'shop',(select jsonb_agg(to_jsonb(si)||jsonb_build_object('owned',i.item is not null,'equipped',coalesce(i.equipped,false)) order by si.kind,si.price)
    from shop_items si left join player_inventory i on si.id=i.item and i.user_id=uid),
  'ranks',(select jsonb_agg(x order by x.rank,x.name) from (
    select username as name,total as score,rank() over(order by total desc) as rank from scores join profiles using(user_id)
    order by total desc,username limit 50) x),
  'friends',coalesce((select jsonb_agg(to_jsonb(f)||jsonb_build_object('relation',links.rel) order by f.name)
   from (
    select case when peer=uid then user_id else peer end as other,'friend' as rel from friends where uid in (user_id,peer)
    union all
    select case when recipient=uid then user_id else recipient end,case when recipient=uid then 'received' else 'sent' end
     from friend_requests where uid in (user_id,recipient)
   ) links join gamebar_private.cards f on links.other=f.id),'[]'),
  'history',coalesce((select jsonb_agg(h order by h.at desc) from (
   select mr.id,mr.game,mp.result,mp.points,mp.rep_delta as rep,mr.ended_at as at,
    coalesce((select jsonb_agg(jsonb_build_object('id',o.user_id,'name',u.username,
    'reported',exists(select from reports where user_id=uid and match_id=mr.id and target=o.user_id)))
    from match_players o join profiles u using(user_id) where o.match_id=mr.id and o.user_id<>uid),'[]') as rivals
   from match_players mp join match_records mr on mr.id=mp.match_id where mp.user_id=uid order by mr.ended_at desc limit 20) h),'[]'),
  'logs',coalesce((select jsonb_agg(l order by l.id desc) from
    (select id,reason,delta,after from reputation_logs where user_id=uid order by id desc limit 20) l),'[]')
 )
 from profiles p join player_settings ps using(user_id) join scores s using(user_id)
 join player_reputation r using(user_id) join player_points pp using(user_id) join gamebar_private.cards c on c.id=p.user_id
 where p.user_id=uid;
$$;
revoke all on all functions in schema gamebar_private from public,anon,authenticated;
revoke all on all tables in schema gamebar_private from public,anon,authenticated;
commit;
