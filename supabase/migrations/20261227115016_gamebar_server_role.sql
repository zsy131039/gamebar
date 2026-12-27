begin;
-- 凭据由部署时在库外单独设置，仅供受信任的游戏服务使用。
create role gamebar_server nologin noinherit;
grant usage on schema public,gamebar_private to gamebar_server;

alter function gamebar_private.account(uuid) security definer;
alter function gamebar_private.shop(uuid,text,boolean) security definer;
alter function gamebar_private.profile(uuid,text,text,text,jsonb) security definer;
alter function gamebar_private.friend(uuid,uuid,text) security definer;
alter function gamebar_private.settle(uuid,int,text,boolean,timestamptz,text,jsonb) security definer;
grant execute on function gamebar_private.account(uuid),
 gamebar_private.shop(uuid,text,boolean),
 gamebar_private.profile(uuid,text,text,text,jsonb),
 gamebar_private.friend(uuid,uuid,text),
 gamebar_private.settle(uuid,int,text,boolean,timestamptz,text,jsonb) to gamebar_server;

grant select on gamebar_private.cards to gamebar_server;
grant select(user_id,requests) on public.player_settings to gamebar_server;
grant select(user_id,reputation) on public.player_reputation to gamebar_server;
create policy server_requests on public.player_settings for select to gamebar_server using(true);
create policy server_reputation on public.player_reputation for select to gamebar_server using(true);
grant insert(match_id,user_id,target,reason) on public.reports to gamebar_server;
create policy server_submits on public.reports for insert to gamebar_server
 with check(status='pending' and reviewed_at is null);
commit;
