begin;
create schema panglima;
revoke all on schema panglima from public,anon,authenticated,service_role;
create function panglima.today() returns date language sql stable as $$select (now() at time zone 'Asia/Kuala_Lumpur')::date$$;
create table panglima.member(
 id uuid primary key default gen_random_uuid(), email text not null,
 info jsonb not null, status text not null default 'verify' check(status in ('verify','pending','active','suspended','rejected')),
 mentor boolean not null default false, since_day date default panglima.today(), reason text default '',
 created timestamptz default now(), version int default 0,
 check(length(trim(info->>'name')) between 2 and 80 and info ?& array['name','username','phone','state','broker','currency','source']),
 check(info->>'username' ~ '^[a-zA-Z0-9_]{3,30}$' and info->>'phone' ~ '^\+?[0-9]{8,15}$'));
create unique index member_email on panglima.member(lower(email));
create unique index userhandle on panglima.member(lower(info->>'username'));
create table panglima.entry(id uuid primary key, owner uuid references panglima.member on delete cascade not null,
 day date not null, symbol text not null, side text check(side in ('Buy','Sell','Rest')) not null,
 capital numeric(14,2),balance numeric(14,2),"time" time,rr numeric(12,4),lot numeric(12,4), layers int, pnl numeric(18,2), note text default '',created timestamptz default now(),
 withdrawal numeric(14,2) constraint entry_withdrawal_check check(withdrawal is null or (withdrawal>0 and side<>'Rest')),
 check(length(note)<=500 and ((side='Rest' and length(trim(note))>0 and pnl is null) or
 (side<>'Rest' and symbol ~ '^[A-Z0-9._/-]{1,20}$' and lot>0 and layers between 1 and 10000 and pnl is not null and lot is not null and layers is not null))));
create index journal on panglima.entry(owner,day desc,created desc);
create unique index rest_once on panglima.entry(owner,day) where side='Rest';
create table panglima.mail(id bigint generated always as identity primary key,recipient text, event text, member uuid references panglima.member on delete cascade,detail text, created timestamptz default now(),sent timestamptz,attempt int default 0,due timestamptz default now(),pushed timestamptz,email boolean not null default true,data jsonb,unique(recipient,event,member,detail));
create index mail_member on panglima.mail(member,id desc);
create table panglima.push(endpoint text primary key check(length(endpoint)<=1000 and endpoint ~ '^https://(fcm[.]googleapis[.]com|[a-z0-9.-]+[.]push[.]services[.]mozilla[.]com|[a-z0-9.-]+[.]push[.]apple[.]com|[a-z0-9.-]+[.]notify[.]windows[.]com)/'),member uuid not null references panglima.member on delete cascade,keys jsonb not null check(coalesce(length(keys->>'p256dh') between 40 and 200 and length(keys->>'auth') between 10 and 100,false)),created timestamptz default now());
create index push_member on panglima.push(member);
create table panglima.rules(singleton boolean primary key default true check(singleton), reminder int not null default 3, warning int not null default 4, blockday int not null default 5, weekdays boolean not null default false, rest boolean not null default false, check(reminder>=1 and warning>reminder and blockday>warning and blockday<=90));
insert into panglima.rules default values;
create table panglima.audit(actor uuid, member uuid,event text,detail text,created timestamptz default now());
alter table panglima.member enable row level security;
alter table panglima.entry enable row level security;
alter table panglima.rules enable row level security;
alter table panglima.audit enable row level security;
alter table panglima.mail enable row level security;
alter table panglima.push enable row level security;
-- Settings are on unless the student turned them off.
create function panglima.wants(info jsonb,setting text) returns boolean language sql immutable as $$
select (info->'options'->>setting) is distinct from 'false'$$;
-- Queues one notice for the app, push and email. Turning email off only stops
-- reminders, alerts, reports and new contests: account decisions and prizes are
-- always emailed.
create function panglima.enqueue(u uuid,ev text,msg text,admin boolean default false,extra jsonb default null) returns void language sql as $$
insert into panglima.mail(recipient,event,member,detail,data,email) select case when admin then 'ADMIN' else m.email end,ev,m.id,msg,extra,
admin or ev not in ('reminder','warning','streak','dayloss','weekly','contest_open') or panglima.wants(m.info,'Email Notifications')
from panglima.member m where m.id=u and not exists(select from panglima.mail x where x.member=u and x.event=ev and x.detail=msg and (x.recipient='ADMIN')=admin) on conflict do nothing$$;
create function panglima.on_application() returns trigger language plpgsql set search_path='' as $$
begin
 perform panglima.enqueue(new.id,'submitted',new.id::text,true);
 return new;
end$$;
create trigger application_received after insert on panglima.member for each row execute function panglima.on_application();
create function panglima.gap(u uuid,d date) returns int language sql stable as $$
select count(*)::int from panglima.member m cross join panglima.rules r cross join generate_series(1,140) n
where m.id=u and d-n>=greatest(m.since_day,coalesce((select max(e.day)+1 from panglima.entry e where e.owner=m.id and (r.rest or side<>'Rest') and e.day<=d),m.since_day))
and (not r.weekdays or extract(isodow from d-n)<=5)$$;
create function panglima.check_days(d date default panglima.today()) returns void language plpgsql as $$
declare m record; r panglima.rules; g int;
begin
 select * into r from panglima.rules;
 for m in select * from panglima.member where not mentor and status='active' for update loop
 g:=panglima.gap(m.id,d);
 if g>=r.blockday then
 update panglima.member set status='suspended',reason='Inactive',version=version+1 where id=m.id;
 perform panglima.enqueue(m.id,'suspended',d::text);
 perform panglima.enqueue(m.id,'suspended',d::text,true);
 insert into panglima.audit values(null,m.id,'suspended',d::text,now());
 elsif g=r.reminder or g=r.warning then
 perform panglima.enqueue(m.id,case when g=r.reminder then 'reminder' else 'warning' end,(select count(*) from panglima.entry where owner=m.id)::text||'/'||m.version);
 end if;
 end loop;
end$$;
-- Performance alerts after a trade dated today or yesterday. Older entries are
-- journal catch-up. Each losing streak and each day is announced once.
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
-- Last week's summary, from Monday 8 am. Students without trades are covered by
-- the inactivity reminders instead.
create function panglima.weekly(at timestamp default now() at time zone 'Asia/Kuala_Lumpur') returns void language sql as $$
select panglima.enqueue(m.id,'weekly',w.mon::text,false,jsonb_build_object('from',w.mon,'to',w.mon+6,'trades',s.trades,'wins',s.wins,'losses',s.losses,'net',s.net,'best',s.best,'worst',s.worst,'currency',m.info->>'currency'))
from (select date_trunc('week',at)::date-7 mon) w cross join panglima.member m cross join lateral
(select count(*) trades,count(*) filter(where e.pnl>0) wins,count(*) filter(where e.pnl<0) losses,sum(e.pnl) net,max(e.pnl) best,min(e.pnl) worst from panglima.entry e where e.owner=m.id and e.side<>'Rest' and e.day between w.mon and w.mon+6) s
where at>=date_trunc('week',at)+interval '8 hours' and not m.mentor and m.status='active' and s.trades>0 and panglima.wants(m.info,'Weekly Report')$$;
create function panglima.api(actor_id uuid,op text,p jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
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
 if op='language' then
  if p->>'language' is null or p->>'language' not in ('en','ms') then raise exception 'Invalid language';end if;
  update panglima.member set info=info||jsonb_build_object('language',p->>'language') where id=me.id;
  return 'true';
 end if;
 if op='overall' then
  if me.mentor is not true then raise exception 'Mentor required';end if;
  return jsonb_build_object(
  'members',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.info->>'name','currency',s.info->>'currency','capital',s.info->'capital') order by s.info->>'name',s.id),'[]') from panglima.member s where not s.mentor and s.status in ('active','suspended')),
  'rows',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'owner',r.owner,'day',r.day,'time',to_char(r."time",'HH24:MI'),'side',r.side,'symbol',r.symbol,'capital',r.capital,'balance',r.balance,'rr',r.rr,'lot',r.lot,'layers',r.layers,'pnl',r.pnl,'withdrawal',r.withdrawal,'note',r.note) order by r.day desc,r.created desc,r.id),'[]') from (select e.* from panglima.entry e join panglima.member s on s.id=e.owner where not s.mentor) r));
 end if;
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
   p:=p - 'capital' - 'balance' - 'pnl' - 'lot' - 'layers' - 'time' - 'rr' - 'withdrawal';
 else
   if coalesce(p->>'capital','') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$'
      or coalesce(p->>'balance','') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$'
      or (p->>'capital')::numeric<=0
      or coalesce(p->>'lot','') !~ '^[0-9]{1,8}([.][0-9]{1,4})?$'
      or (p->>'lot')::numeric<=0
      or coalesce(p->>'rr','') !~ '^([0-9]{1,8}([.][0-9]*)?|[.][0-9]+)?$' then raise exception 'Invalid trade amounts';end if;
   if coalesce(p->>'withdrawal','') !~ '^([0-9]{1,12}([.][0-9]{1,2})?)?$'
      or coalesce(nullif(p->>'withdrawal','')::numeric,0)>(p->>'balance')::numeric then raise exception 'Invalid trade amounts';end if;
   p:=p || jsonb_build_object('pnl',(p->>'balance')::numeric-(p->>'capital')::numeric);
 end if;
 dt:=(p->>'day')::date;
 if dt>panglima.today() then raise exception 'Future date';end if;
 if exists(select from panglima.entry where owner=u and day=dt and (side='Rest' or p->>'side'='Rest') and id<>(p->>'key')::uuid) then raise exception 'No Trade conflict';end if;
 insert into panglima.entry(id,owner,day,"time",symbol,side,capital,balance,rr,lot,layers,pnl,note,withdrawal) values((p->>'key')::uuid,u,dt,nullif(p->>'time','')::time,upper(p->>'symbol'),p->>'side',(p->>'capital')::numeric,(p->>'balance')::numeric,nullif(p->>'rr','')::numeric,(p->>'lot')::numeric,(p->>'layers')::int,(p->>'pnl')::numeric,p->>'note',nullif(nullif(p->>'withdrawal','')::numeric,0))
 on conflict(id) do update set day=excluded.day,"time"=excluded."time",symbol=excluded.symbol,side=excluded.side,capital=excluded.capital,balance=excluded.balance,rr=excluded.rr,lot=excluded.lot,layers=excluded.layers,pnl=excluded.pnl,note=excluded.note,withdrawal=case when p ? 'withdrawal' or excluded.side='Rest' then excluded.withdrawal else panglima.entry.withdrawal end where panglima.entry.owner=u;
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
revoke all on all tables in schema panglima from public,anon,authenticated,service_role;
revoke all on all sequences in schema panglima from public,anon,authenticated,service_role;
revoke all on all functions in schema panglima from public,anon,authenticated,service_role;
commit;