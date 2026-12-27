begin;
create schema gamebar_private;
revoke all on schema gamebar_private from public, anon, authenticated;
alter default privileges in schema gamebar_private revoke execute on functions from public, anon, authenticated;

create table public.profiles(
 user_id uuid primary key references auth.users(id) on delete cascade,
 username text not null check(username collate "C" ~ '^[A-Za-z0-9_一-鿿]{2,16}$'),
 gender text not null default '保密' check(gender in ('男','女','保密','其他')),
 displayed text,
 created_at timestamptz default now() not null
);
create unique index profiles_name on public.profiles(lower(username));
create table public.player_settings(
 user_id uuid primary key references public.profiles on delete cascade,
 requests boolean not null default true,sound boolean not null default true,music boolean not null default false,
 low boolean not null default false,touch boolean not null default true
);
create table public.scores(
 user_id uuid primary key references public.profiles on delete cascade,
 total integer default 0 not null check(total>=0),completed integer default 0 not null,wins integer default 0 not null
);
create index score_order on public.scores(total desc);
create table public.player_points(
 user_id uuid primary key references public.profiles on delete cascade,
 balance integer default 0 not null check(balance>=0)
);
create table public.player_reputation(
 user_id uuid primary key references public.profiles on delete cascade,
 reputation integer default 90 not null check(reputation between 0 and 120),
 streak integer default 0 not null check(streak>=0),warnings integer default 0 not null check(warnings between 0 and 2)
);
create table public.achievements(id text primary key,name text not null);
insert into public.achievements values ('first','初登小岛'),('win','首胜留念'),('ten','十局老友'),('trust','守信之星');
create table public.user_achievements(
 user_id uuid references public.profiles on delete cascade,achievement text references public.achievements,
 earned_at timestamptz not null default now(),primary key(user_id,achievement)
);
alter table public.profiles add foreign key(user_id,displayed) references public.user_achievements(user_id,achievement) deferrable initially deferred;
create table public.shop_items(
 id text primary key,name text not null,kind text not null check(kind in ('skin','model')),
 price integer not null check(price>=0),value text not null,
 unique(id,kind),check((kind='skin' and value ~ '^#[0-9A-Fa-f]{6}$') or (kind='model' and value in ('bunny','cat','bear')))
);
insert into public.shop_items values
 ('tea','竹影','skin',0,'#277b68'),('peach','晚霞','skin',10,'#d55850'),('sky','潮汐','skin',20,'#406db1'),
 ('sun','橘日','skin',30,'#cd6b23'),('bunny','月牙兔','model',0,'bunny'),('cat','乌云猫','model',15,'cat'),('bear','松果熊','model',25,'bear');
create table public.player_inventory(
 user_id uuid references public.profiles on delete cascade,item text,kind text not null,equipped boolean not null default false,
 bought_at timestamptz not null default now(),primary key(user_id,item),foreign key(item,kind) references public.shop_items(id,kind)
);
create unique index one_outfit on public.player_inventory(user_id,kind) where equipped;
create table public.friend_requests(
 user_id uuid references public.profiles on delete cascade,recipient uuid references public.profiles on delete cascade,
 sent_at timestamptz not null default now(),primary key(user_id,recipient),check(user_id<>recipient)
);
create unique index one_request on public.friend_requests(least(user_id,recipient),greatest(user_id,recipient));
create table public.friends(
 user_id uuid references public.profiles on delete cascade,peer uuid references public.profiles on delete cascade,
 since timestamptz not null default now(),primary key(user_id,peer),check(user_id<peer)
);
create table public.match_records(
 id uuid primary key,room_id int not null check(room_id between 1 and 10),game text not null check(game in ('go','chess','five','cards')),
 ai boolean not null,started_at timestamptz not null,ended_at timestamptz not null default now(),reason text not null
);
create table public.match_players(
 match_id uuid references public.match_records,user_id uuid references public.profiles on delete cascade,
 result text not null check(result in ('win','draw','loss','exit','complete')),
 points int not null,rep_delta int not null,primary key(match_id,user_id)
);
create index matches_by_player on public.match_players(user_id,match_id);
create table public.points_log(
 id bigint generated always as identity primary key,user_id uuid not null references public.profiles on delete cascade,
 match_id uuid references public.match_records,item text references public.shop_items,
 delta int not null,balance int not null,created_at timestamptz not null default now(),unique(match_id,user_id)
);
create table public.reports(
 id uuid default gen_random_uuid() primary key,match_id uuid not null,user_id uuid not null,target uuid not null,
 reason text not null check(char_length(reason) between 2 and 200),status text not null default 'pending' check(status in ('pending','verified','rejected')),
 action text,reviewed_at timestamptz,created_at timestamptz not null default now(),check(user_id<>target),
 foreign key(match_id,user_id) references public.match_players on delete cascade,
 foreign key(match_id,target) references public.match_players on delete cascade,unique(match_id,user_id,target)
);
create table public.reputation_logs(
 id bigint generated always as identity primary key,user_id uuid not null references public.profiles on delete cascade,
 match_id uuid not null references public.match_records,report_id uuid unique references public.reports on delete set null,
 reason text not null,delta int not null,after int not null,streak int not null,warnings int not null,created_at timestamptz not null default now()
);
create index reputation_history on public.reputation_logs(user_id,id desc);

create function gamebar_private.create_account(uid uuid) returns void language plpgsql set search_path=public,pg_temp as $$
begin
 insert into profiles(user_id,username) values(uid,'岛友'||left(replace(uid::text,'-',''),12)) on conflict(user_id) do nothing;
 insert into player_settings(user_id) values(uid) on conflict do nothing;
 insert into player_points(user_id) values(uid) on conflict do nothing;
 insert into player_reputation(user_id) values(uid) on conflict do nothing;
 insert into scores(user_id) values(uid) on conflict do nothing;
 insert into player_inventory(user_id,item,kind,equipped) select uid,id,kind,true from shop_items where id in ('tea','bunny') on conflict do nothing;
end; $$;
create function gamebar_private.on_signup() returns trigger language plpgsql security definer set search_path='' as $$
begin perform gamebar_private.create_account(new.id);return new;end; $$;
create trigger gamebar_new_user after insert on auth.users for each row execute function gamebar_private.on_signup();
select gamebar_private.create_account(id) from auth.users;
-- 显式收回 Data API 默认权限。只有资料和偏好允许用户直接修改自己的指定列。
do $$
declare t text;
begin
 foreach t in array array['profiles','scores','player_settings','achievements','user_achievements','player_points','points_log',
 'shop_items','player_inventory','player_reputation','reputation_logs','friend_requests','friends','match_records','match_players','reports'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  if t in ('scores','achievements','shop_items') then
   execute format('grant select on public.%I to anon',t);
   execute format('create policy read_catalog on public.%I for select to anon,authenticated using (true)',t);
  elsif t not in ('friends','friend_requests','match_records') then
   execute format('create policy read_self on public.%I for select to authenticated using (user_id=(select auth.uid()))',t);
  end if;
 end loop;
end; $$;
create policy read_friends on public.friends for select to authenticated using ((select auth.uid()) in (user_id,peer));
create policy read_requests on public.friend_requests for select to authenticated using ((select auth.uid()) in (user_id,recipient));
create policy read_game on public.match_records for select to authenticated using (exists(select from public.match_players p where p.match_id=id and p.user_id=(select auth.uid())));
grant update(username,gender,displayed) on public.profiles to authenticated;
grant update(requests,sound,music,low,touch) on public.player_settings to authenticated;
create policy own_profile on public.profiles for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy own_settings on public.player_settings for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
revoke all on all functions in schema gamebar_private from public,anon,authenticated;
commit;
