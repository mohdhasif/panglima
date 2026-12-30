-- Brings the panglima schema already installed in whatsapplink up to schema.sql.
-- Apply once, then apply production.sql. It only touches the panglima schema.
-- The functions are copies of the ones in schema.sql.
begin;
-- Trade capital now belongs to each entry, so registration no longer asks for it.
alter table panglima.member drop constraint member_info_check, drop constraint member_info_check1,
 add constraint member_info_check check(length(trim(info->>'name')) between 2 and 80 and info ?& array['name','username','phone','state','broker','currency','source','kind']),
 add constraint member_info_check1 check(info->>'username' ~ '^[a-zA-Z0-9_]{3,30}$' and info->>'phone' ~ '^\+?[0-9]{8,15}$');
alter table panglima.entry add column capital numeric(14,2),add column balance numeric(14,2),add column "time" time,add column rr numeric(12,4);
alter table panglima.mail add column pushed timestamptz,add column email boolean not null default true,add column data jsonb;
create index mail_member on panglima.mail(member,id desc);
create table panglima.push(endpoint text primary key check(length(endpoint)<=1000 and endpoint ~ '^https://(fcm[.]googleapis[.]com|[a-z0-9.-]+[.]push[.]services[.]mozilla[.]com|[a-z0-9.-]+[.]push[.]apple[.]com|[a-z0-9.-]+[.]notify[.]windows[.]com)/'),member uuid not null references panglima.member on delete cascade,keys jsonb not null check(coalesce(length(keys->>'p256dh') between 40 and 200 and length(keys->>'auth') between 10 and 100,false)),created timestamptz default now());
create index push_member on panglima.push(member);
alter table panglima.push enable row level security;
-- Contests here belong to a demo workspace. This reserved one, which never expires
-- and which no demo session can open, holds the real contests.
insert into panglima.demo_workspace(sid,expires) values('production','infinity');
drop function panglima.enqueue(uuid,text,text,boolean);
create function panglima.wants(info jsonb,setting text) returns boolean language sql immutable as $$
select (info->'options'->>setting) is distinct from 'false'$$;
create function panglima.enqueue(u uuid,ev text,msg text,admin boolean default false,extra jsonb default null) returns void language sql as $$
insert into panglima.mail(recipient,event,member,detail,data,email) select case when admin then 'ADMIN' else m.email end,ev,m.id,msg,extra,
admin or ev not in ('reminder','warning','streak','dayloss','weekly','contest_open') or panglima.wants(m.info,'Email Notifications')
from panglima.member m where m.id=u and not exists(select from panglima.mail x where x.member=u and x.event=ev and x.detail=msg and (x.recipient='ADMIN')=admin) on conflict do nothing$$;
create function panglima.performance(u uuid,dt date) returns void language plpgsql as $$
declare m panglima.member; n int; first uuid; net numeric; base numeric;
begin
 select * into m from panglima.member where id=u;
 if dt<panglima.today()-1 or not panglima.wants(m.info,'Performance Alerts') then return;end if;
 with t as (select e.id,e.pnl,row_number() over(order by e.day desc,e."time" desc nulls last,e.created desc,e.id) pos from panglima.entry e where e.owner=u and e.side<>'Rest')
 select count(*),(array_agg(t.id order by t.pos desc))[1] into n,first from t where t.pos<coalesce((select min(w.pos) from t w where w.pnl>=0),2147483647);
 if n>=3 then perform panglima.enqueue(u,'streak',first::text);end if;
 select sum(e.pnl),(array_agg(e.capital order by e."time",e.created) filter(where e.capital is not null))[1] into net,base from panglima.entry e where e.owner=u and e.day=dt and e.side<>'Rest';
 if net<0 and -net>=base*0.05 then
 perform panglima.enqueue(u,'dayloss',dt::text,false,jsonb_build_object('day',dt,'net',net,'percent',round(-net*100/base,1),'currency',m.info->>'currency'));
 end if;
end$$;
create function panglima.weekly(at timestamp default now() at time zone 'Asia/Kuala_Lumpur') returns void language sql as $$
select panglima.enqueue(m.id,'weekly',w.mon::text,false,jsonb_build_object('from',w.mon,'to',w.mon+6,'trades',s.trades,'wins',s.wins,'losses',s.losses,'net',s.net,'best',s.best,'worst',s.worst,'currency',m.info->>'currency'))
from (select date_trunc('week',at)::date-7 mon) w cross join panglima.member m cross join lateral
(select count(*) trades,count(*) filter(where e.pnl>0) wins,count(*) filter(where e.pnl<0) losses,sum(e.pnl) net,max(e.pnl) best,min(e.pnl) worst from panglima.entry e where e.owner=m.id and e.side<>'Rest' and e.day between w.mon and w.mon+6) s
where at>=date_trunc('week',at)+interval '8 hours' and not m.mentor and m.status='active' and s.trades>0 and panglima.wants(m.info,'Weekly Report')$$;
create or replace function panglima.api(actor_id uuid,op text,p jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
declare me panglima.member; m panglima.member; u uuid; result jsonb; dt date; n int:=greatest(0,coalesce((p->>'page')::int,0)); st text; v int;
begin
 select * into me from panglima.member where id=actor_id for update;
 if not found then raise exception 'Unauthorized';end if;
 if op='me' then return to_jsonb(me)||jsonb_build_object('today',panglima.today(),'restActive',(select rest from panglima.rules),
 'events',(select coalesce(jsonb_agg(t order by t.id desc),'[]') from (select e.id,e.event,e.created,e.data from panglima.mail e where e.created>now()-interval '7 days' and case when me.mentor then e.recipient='ADMIN' else e.member=me.id and e.recipient<>'ADMIN' end order by e.id desc limit 20)t),
 'reminder',(select reminder from panglima.rules),'blockday',(select blockday from panglima.rules),
 'gap',case when me.status='active' and not me.mentor then panglima.gap(me.id,panglima.today()) end,
 'inactive',case when me.mentor then (select coalesce(jsonb_agg(t order by t.ts desc),'[]') from (select sm.id,sm.email,sm.info->>'name' name,a.created ts from panglima.audit a join panglima.member sm on sm.id=a.member where a.actor is null and a.event='suspended' and sm.status='suspended' and a.created>now()-interval '7 days')t) end); end if;
 if me.status<>'active' then raise exception 'No access';end if;
 if op='contest' then return panglima.contests('production',me.mentor,p);end if;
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
 -- Supabase's API connections reject an update without a where clause.
 update panglima.rules set reminder=(p->>'reminder')::int,warning=(p->>'warning')::int,blockday=(p->>'blockday')::int,weekdays=(p->>'weekdays')::boolean,rest=(p->>'rest')::boolean where singleton;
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
   p:=p - 'capital' - 'balance' - 'pnl' - 'lot' - 'layers' - 'time' - 'rr';
 else
   if coalesce(p->>'capital','') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$'
      or coalesce(p->>'balance','') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$'
      or (p->>'capital')::numeric<=0
      or coalesce(p->>'lot','') !~ '^[0-9]{1,8}([.][0-9]{1,4})?$'
      or (p->>'lot')::numeric<=0
      or coalesce(p->>'rr','') !~ '^([0-9]{1,8}([.][0-9]*)?|[.][0-9]+)?$' then raise exception 'Invalid trade amounts';end if;
   p:=p || jsonb_build_object('pnl',(p->>'balance')::numeric-(p->>'capital')::numeric);
 end if;
 dt:=(p->>'day')::date;
 if dt>panglima.today() then raise exception 'Future date';end if;
 if exists(select from panglima.entry where owner=u and day=dt and (side='Rest' or p->>'side'='Rest') and id<>(p->>'key')::uuid) then raise exception 'No Trade conflict';end if;
 insert into panglima.entry(id,owner,day,"time",symbol,side,capital,balance,rr,lot,layers,pnl,note) values((p->>'key')::uuid,u,dt,nullif(p->>'time','')::time,upper(p->>'symbol'),p->>'side',(p->>'capital')::numeric,(p->>'balance')::numeric,nullif(p->>'rr','')::numeric,(p->>'lot')::numeric,(p->>'layers')::int,(p->>'pnl')::numeric,p->>'note')
 on conflict(id) do update set day=excluded.day,"time"=excluded."time",symbol=excluded.symbol,side=excluded.side,capital=excluded.capital,balance=excluded.balance,rr=excluded.rr,lot=excluded.lot,layers=excluded.layers,pnl=excluded.pnl,note=excluded.note where panglima.entry.owner=u;
 if not found then raise exception 'Not saved';end if;
 if p->>'side'<>'Rest' then perform panglima.performance(u,dt);end if;
 return 'true';
 elsif op='profile' and not me.mentor then
 if length(p->>'broker')>120 or length(p->>'account')>40 then raise exception 'Invalid profile';end if;
 update panglima.member set info=info||jsonb_strip_nulls(jsonb_build_object('name',nullif(trim(p->>'name'),''),'broker',nullif(trim(p->>'broker'),''),'account',nullif(trim(p->>'account'),''),
 'options',(select jsonb_object_agg(o.key,o.value) from jsonb_each(case when jsonb_typeof(p->'options')='object' then p->'options' else '{}' end) o
 where o.key in ('Email Notifications','Performance Alerts','Weekly Report','Dark Mode') and jsonb_typeof(o.value)='boolean'))) where id=u;
 return 'true';
 elsif op='remove' and not me.mentor then
 delete from panglima.entry where owner=u and id=(p->>'key')::uuid returning to_jsonb(panglima.entry.*) into result;
 insert into panglima.audit values(u,u,'removed',result::text,now());return 'true';
 elsif op='journal' then
 dt:=coalesce((p->>'from')::date,'1900-01-01');
 select jsonb_build_object('total',count(*),'wins',count(*) filter(where pnl>0),'losses',count(*) filter(where pnl<0),'net',coalesce(sum(pnl),0),'volume',coalesce(sum(lot*layers),0))
 into result from panglima.entry where owner=u and day>=dt and side<>'Rest';
 return result||jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(t)||jsonb_build_object('time',to_char(t."time",'HH24:MI'))) from (select * from panglima.entry where owner=u and day>=dt order by day desc,created desc,id limit case when p->>'full'='true' then null else 26 end offset n*25)t),'[]'),
 'series',coalesce((select jsonb_agg(t) from (select day,sum(pnl) net from panglima.entry where owner=u and day>=dt and side<>'Rest' group by day order by day desc limit 90)t),'[]'));
 end if;
 raise exception 'Unknown action';
end$$;
revoke all on panglima.push from public,anon,authenticated,service_role;
revoke all on all functions in schema panglima from public,anon,authenticated,service_role;
commit;
