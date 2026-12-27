begin;
-- 同一件单品只售一次。两套骨架通过相同的 value 选择各自的模型文件。
alter table public.shop_items
 drop constraint shop_items_kind_check, drop constraint shop_items_check,
 add constraint shop_items_check check (
   (kind='skin' and value ~ '^#[0-9A-Fa-f]{6}$')
   or (kind='model' and value in ('bunny','cat','bear','F38','M39'))
   or (kind in ('suit','top','pants','shoes','hat','audio','scarf','eyes','mouth')
       and value ~ '^[0-9]{2}$' and price<=600)
 );
insert into public.shop_items(id,name,kind,price,value) values
 ('F38','星遥','model',0,'F38'),('M39','屿川','model',0,'M39'),
 ('wear01','星夜 · 垂星裙披风','suit',480,'01'),
 ('wear02','星夜 · 菱纹长披风','suit',480,'02'),
 ('wear03','典礼 · 蓝衬大摆礼服','suit',420,'03'),
 ('wear04','典礼 · 开衩长礼服','suit',420,'04'),
 ('wear05','沧澜 · 交领长袍','suit',360,'05'),
 ('wear06','沧澜 · 立领长袍','suit',360,'06'),
 ('wear07','黑猫耳发箍','hat',80,'07'),
 ('wear08','修身短袖','top',60,'08'),
 ('wear09','修身束脚裤','pants',95,'09'),
 ('wear10','直筒长裤','pants',80,'10'),
 ('wear11','修身长袖','top',90,'11'),
 ('wear12','白色短裤','pants',60,'12'),
 ('wear13','收腰羽绒服','top',160,'13'),
 ('wear14','修身拉链衫','top',120,'14'),
 ('wear15','虎牙笑嘴','mouth',40,'15'),
 ('wear16','浅笑','mouth',20,'16'),
 ('wear17','琥珀圆瞳','eyes',50,'17'),
 ('wear18','灰晶菱瞳','eyes',65,'18'),
 ('wear19','金色猫瞳','eyes',75,'19'),
 ('wear20','红蓝异瞳','eyes',95,'20'),
 ('wear21','银绣灯笼裤','pants',130,'21'),
 ('wear22','蓝白运动鞋','shoes',110,'22'),
 ('wear23','闪电工装裤','pants',140,'23'),
 ('wear24','双线工装裤','pants',120,'24'),
 ('wear25','白猫耳耳机','audio',150,'25'),
 ('wear26','无线入耳耳机','audio',70,'26'),
 ('wear27','黑色头戴耳机','audio',100,'27'),
 ('wear28','蓝色流苏围巾','scarf',90,'28'),
 ('wear29','圣诞帽','hat',85,'29'),
 ('wear30','宽松羽绒服','top',160,'30'),
 ('wear31','直身拉链衫','top',120,'31'),
 ('wear32','直身长袖','top',90,'32'),
 ('wear33','白色跑鞋','shoes',0,'33'),
 ('wear34','五分运动裤','pants',65,'34'),
 ('wear35','宽松束脚裤','pants',95,'35'),
 ('wear37','宽松短袖','top',60,'37');
-- 不改变已有玩家的角色、配色、资料和积分。
insert into public.player_inventory(user_id,item,kind,equipped)
 select p.user_id,s.id,s.kind,s.id='wear33' from public.profiles p cross join public.shop_items s
 where s.id in ('F38','M39','wear33') on conflict do nothing;

create or replace function gamebar_private.create_account(uid uuid) returns void language plpgsql set search_path=public,pg_temp as $$
begin
 insert into profiles(user_id,username) values(uid,'岛友'||left(replace(uid::text,'-',''),12)) on conflict(user_id) do nothing;
 insert into player_settings(user_id) values(uid) on conflict do nothing;
 insert into player_points(user_id) values(uid) on conflict do nothing;
 insert into player_reputation(user_id) values(uid) on conflict do nothing;
 insert into scores(user_id) values(uid) on conflict do nothing;
 insert into player_inventory(user_id,item,kind,equipped) select uid,id,kind,true from shop_items where id in ('tea','bunny') on conflict do nothing;
 insert into player_inventory(user_id,item,kind,equipped)
 select uid,id,kind,id='wear33' from shop_items where id in ('F38','M39','wear33') on conflict do nothing;
end; $$;

create or replace view gamebar_private.cards as
 select id,name,badge,jsonb_build_object('color',outfit->>'skin','model',outfit->>'model',
   'wear',outfit-'skin'-'model') as look
 from gamebar_private.people;

create or replace function gamebar_private.shop(uid uuid,sku text,buy boolean) returns void language plpgsql security definer set search_path=public,pg_temp as $$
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
  if product.kind not in ('skin','model') then
   if not exists(select from player_inventory where user_id=uid and item in ('F38','M39') and equipped)
     then raise exception '请先在角色栏换上人物'; end if;
   -- 再次选择已穿的单品时，恢复到基础穿搭。鞋位始终有一双鞋。
   if exists(select from player_inventory where user_id=uid and item=sku and equipped) then
    if sku='wear33' then return; end if;
    update player_inventory set equipped=false where user_id=uid and item=sku;
    if product.kind='shoes' then
     update player_inventory set equipped=true where user_id=uid and item='wear33';
    end if;
    return;
   end if;
  end if;
  update player_inventory set equipped=false where user_id=uid and equipped and (
    kind=product.kind or (product.kind='suit' and kind in ('top','pants'))
    or (product.kind in ('top','pants') and kind='suit')
    or (product.kind='hat' and item in ('wear25','wear27'))
    or (sku in ('wear25','wear27') and kind='hat')
  );
  update player_inventory set equipped=true where user_id=uid and item=sku;
 end if;
end;$$;
commit;
