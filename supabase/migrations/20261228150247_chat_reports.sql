begin;
-- 已结束对局沿用参与人外键，在线举报单独绑定由房间服务签发的事件编号。
alter table public.reports
 alter column match_id drop not null,
 add column incident uuid,
 add column channel text,
 add column message_id uuid,
 add column excerpt text,
 add constraint report_author foreign key(user_id) references public.profiles(user_id) on delete cascade,
 add constraint report_subject foreign key(target) references public.profiles(user_id) on delete cascade,
 add constraint report_source check (
  (match_id is not null and incident is null and channel is null and message_id is null and excerpt is null)
  or (match_id is null and incident is not null and channel is not null and char_length(channel) between 1 and 48
    and ((message_id is null and excerpt is null) or (message_id is not null and excerpt is not null and char_length(excerpt) between 1 and 200)))
 );
create unique index one_incident_per_reporter on public.reports(incident,user_id,target) where incident is not null;
create index reports_incident_target on public.reports(coalesce(match_id,incident),target) where status='verified';
create index reports_author on public.reports(user_id);
create index reports_subject on public.reports(target);
alter table public.reputation_logs alter column match_id drop not null;
grant insert(incident,channel,message_id,excerpt) on public.reports to gamebar_server;

create or replace function gamebar_private.review(rid uuid,verified boolean) returns text language plpgsql set search_path=public,pg_temp as $$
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
 if exists(select from reports where coalesce(match_id,incident)=coalesce(complaint.match_id,complaint.incident) and target=complaint.target and status='verified') then
  outcome:='本事件已处理，不重复处罚';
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
commit;
