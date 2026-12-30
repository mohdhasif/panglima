-- SUPERSEDED, never applied. Production will use a new project built from schema.sql
-- and production.sql. The api function below lacks later fixes: do not apply it.
-- In-app notices and Web Push, for an existing panglima schema.
-- Replaces the whole api function. The production
-- function was older on 2026-12-30: this also brings its save and journal rules up to date.
begin;
alter table panglima.mail add column pushed timestamptz;
create table panglima.push(endpoint text primary key check(length(endpoint)<=1000 and endpoint ~ '^https://(fcm[.]googleapis[.]com|[a-z0-9.-]+[.]push[.]services[.]mozilla[.]com|[a-z0-9.-]+[.]push[.]apple[.]com|[a-z0-9.-]+[.]notify[.]windows[.]com)/'),member uuid not null references panglima.member on delete cascade,keys jsonb not null check(coalesce(length(keys->>'p256dh') between 40 and 200 and length(keys->>'auth') between 10 and 100,false)),created timestamptz default now());
create index push_member on panglima.push(member);
alter table panglima.push enable row level security;
revoke all on panglima.push from public,anon,authenticated,service_role;
create or replace function panglima.api(actor_id uuid,op text,p jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
declare me panglima.member; m panglima.member; u uuid; result jsonb; dt date; n int:=greatest(0,coalesce((p->>'page')::int,0)); st text; v int;
begin
 select * into me from panglima.member where id=actor_id for update;
 if not found then raise exception 'Unauthorized';end if;
 if op='me' then return to_jsonb(me)||jsonb_build_object('today',panglima.today(),'restActive',(select rest from panglima.rules),
 'events',(select coalesce(jsonb_agg(t order by t.id desc),'[]') from (select e.id,e.event,e.created from panglima.mail e where e.created>now()-interval '7 days' and case when me.mentor then e.recipient='ADMIN' else e.member=me.id and e.recipient<>'ADMIN' end order by e.id desc limit 20)t),
 'reminder',(select reminder from panglima.rules),'blockday',(select blockday from panglima.rules),
 'gap',case when me.status='active' and not me.mentor then panglima.gap(me.id,panglima.today()) end,
 'inactive',case when me.mentor then (select coalesce(jsonb_agg(t order by t.ts desc),'[]') from (select sm.id,sm.email,sm.info->>'name' name,a.created ts from panglima.audit a join panglima.member sm on sm.id=a.member where a.actor is null and a.event='suspended' and sm.status='suspended' and a.created>now()-interval '7 days')t) end); end if;
 if me.status<>'active' then raise exception 'No access';end if;
 u:=me.id;
 if op='subscribe' then
 insert into panglima.push(endpoint,member,keys) values(p->>'endpoint',u,jsonb_build_object('p256dh',p->'keys'->>'p256dh','auth',p->'keys'->>'auth'))
 on conflict(endpoint) do update set member=excluded.member,keys=excluded.keys,created=now();
 delete from panglima.push d where d.member=u and d.endpoint not in (select k.endpoint from panglima.push k where k.member=u order by k.created desc limit 10);
 return 'true';
 elsif op='unsubscribe' then
 delete from panglima.push where member=u and endpoint=p->>'endpoint';return 'true';
 end if;
 if me.mentor then
 if op='rules' then
 if p ? 'reminder' then
 update panglima.rules set reminder=(p->>'reminder')::int,warning=(p->>'warning')::int,blockday=(p->>'blockday')::int,weekdays=(p->>'weekdays')::boolean,rest=(p->>'rest')::boolean;
 end if;
 return (select to_jsonb(r) from panglima.rules r);
 elsif op='members' then
 select coalesce(jsonb_agg(t),'[]') into result from (select a.*,panglima.gap(a.id,panglima.today()) gap,c.total from panglima.member a
 cross join lateral (select count(*) total from panglima.entry e where e.owner=a.id and side<>'Rest') c
 where not a.mentor and (coalesce(p->>'status','')='' or status=p->>'status') and
 concat_ws(' ',a.info->>'name',email,a.info->>'state',a.info->>'broker') ilike '%'||coalesce(p->>'q','')||'%'
 and c.total between coalesce((p->>'min')::int,0) and coalesce((p->>'max')::int,2147483647)
 order by a.created desc,a.id limit 26 offset n*25) t;return result;
 elsif op='decide' then
 select * into m from panglima.member where id=(p->>'id')::uuid and not mentor for update;
 st:=p->>'status';
 if not found or st is null or not ((m.status in ('pending','rejected','suspended') and st='active') or (m.status='pending' and st='rejected') or (m.status='active' and st='suspended')) then raise exception 'Invalid transition';end if;
 if st<>'active' and nullif(trim(p->>'reason'),'') is null then raise exception 'Reason required';end if;
 update panglima.member set status=st,reason=coalesce(p->>'reason',''),since_day=panglima.today(),version=version+1 where id=m.id returning version into v;
 insert into panglima.audit values(me.id,m.id,st,p->>'reason',now());
 perform panglima.enqueue(m.id,case when m.status='suspended' and st='active' then 'reactivated' else st end,v::text||' '||coalesce(p->>'reason',''));
 return 'true';
 end if;
 u:=(p->>'id')::uuid;
 if not exists(select from panglima.member where id=u and not mentor) then raise exception 'Student required';end if;
 end if;
 if op='save' and not me.mentor then
 if p->>'side'='Rest' then
   p:=p - 'capital' - 'balance' - 'pnl' - 'lot' - 'layers';
 else
   if coalesce(p->>'capital','') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$'
      or coalesce(p->>'balance','') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$'
      or (p->>'capital')::numeric<=0
      or coalesce(p->>'lot','') !~ '^[0-9]{1,8}([.][0-9]{1,4})?$'
      or (p->>'lot')::numeric<=0 then raise exception 'Invalid trade amounts';end if;
   p:=p || jsonb_build_object('pnl',(p->>'balance')::numeric-(p->>'capital')::numeric);
 end if;
 dt:=(p->>'day')::date;
 if dt>panglima.today() then raise exception 'Future date';end if;
 if exists(select from panglima.entry where owner=u and day=dt and (side='Rest' or p->>'side'='Rest') and id<>(p->>'key')::uuid) then raise exception 'No Trade conflict';end if;
 insert into panglima.entry(id,owner,day,symbol,side,lot,layers,pnl,note) values((p->>'key')::uuid,u,dt,upper(p->>'symbol'),p->>'side',(p->>'lot')::numeric,(p->>'layers')::int,(p->>'pnl')::numeric,p->>'note')
 on conflict(id) do update set day=excluded.day,symbol=excluded.symbol,side=excluded.side,lot=excluded.lot,layers=excluded.layers,pnl=excluded.pnl,note=excluded.note where panglima.entry.owner=u;
 return 'true';
 elsif op='remove' and not me.mentor then
 delete from panglima.entry where owner=u and id=(p->>'key')::uuid returning to_jsonb(panglima.entry.*) into result;
 insert into panglima.audit values(u,u,'removed',result::text,now());return 'true';
 elsif op='journal' then
 dt:=coalesce((p->>'from')::date,'1900-01-01');
 select jsonb_build_object('total',count(*),'wins',count(*) filter(where pnl>0),'losses',count(*) filter(where pnl<0),'net',coalesce(sum(pnl),0),'volume',coalesce(sum(lot*layers),0))
 into result from panglima.entry where owner=u and day>=dt and side<>'Rest';
 return result||jsonb_build_object('rows',coalesce((select jsonb_agg(t) from (select * from panglima.entry where owner=u and day>=dt order by day desc,created desc,id limit case when p->>'full'='true' then null else 26 end offset n*25)t),'[]'),
 'series',coalesce((select jsonb_agg(t) from (select day,sum(pnl) net from panglima.entry where owner=u and day>=dt and side<>'Rest' group by day order by day desc limit 90)t),'[]'));
 end if;
 raise exception 'Unknown action';
end$$;
commit;
