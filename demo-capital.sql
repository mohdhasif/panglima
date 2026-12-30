-- Existing entries retain their original prices and P&L.
alter table panglima.demo_trade add column capital numeric(14,2), add column balance numeric(14,2);
alter table panglima.demo_trade add constraint demo_trade_amounts check (
 (capital is null and balance is null) or
 (side <> 'Rest' and capital is not null and balance is not null and capital > 0 and balance >= 0 and pnl = balance-capital)
);
create or replace function panglima.demo_request(ws text,op text,actor text,p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare
 w panglima.demo_workspace; me panglima.demo_person; target panglima.demo_person; u text; uid text;
 d date; ev text; dest text:='ADMIN'; reply jsonb:='true'; a int; b int; c int; k text;
begin
 if ws is null or ws !~ '^[0-9a-f]{64}$' or length(p::text)>10000 then raise exception 'invalid';end if;
 delete from panglima.demo_workspace where sid in(select sid from panglima.demo_workspace where expires<now() limit 10);
 if op in ('me','signup') then
 insert into panglima.demo_workspace(sid) values(ws) on conflict do nothing;
 if found then
 insert into panglima.demo_person(sid,id,email,info,mentor,status,since,reason)
 select ws,id,email,info,mentor,status,since,reason from panglima.demo_person where sid='template';
 end if;
 end if;
 update panglima.demo_workspace set hits=case when bucket<now()-interval '1 minute' then 1 else hits+1 end,bucket=case when bucket<now()-interval '1 minute' then now() else bucket end where sid=ws and expires>now() returning * into w;
 if not found or w.hits>180 then raise exception 'session';end if;
 if op='signup' then
 if (select count(*) from panglima.demo_person where sid=ws)>30 or length(trim(p#>>'{info,name}')) not between 2 and 80 or p#>>'{info,username}' !~ '^[a-zA-Z0-9_]{3,30}$' then raise exception 'invalid';end if;
 uid:=gen_random_uuid()::text;
 insert into panglima.demo_person(sid,id,email,info) values(ws,uid,lower(p->>'email'),p->'info');
 ev:='submitted';reply:=to_jsonb(uid);
 else
 select * into me from panglima.demo_person where sid=ws and id=actor;
 if not found then raise exception 'session'; end if;
 if op='me' then return (to_jsonb(me)-'sid')||jsonb_build_object('today',panglima.today(),'restActive',w.rules->'rest','events',(select coalesce(jsonb_agg(e),'[]') from jsonb_array_elements(w.events)e where e->>'recipient'=case when me.mentor then 'ADMIN' else me.email end));end if;
 if op='verify' and me.status='verify' then update panglima.demo_person set status='pending' where sid=ws and id=actor;return 'true';end if;
 if me.status<>'active' then raise exception 'inactive';end if;
 u:=actor;
 if me.mentor then
 if op='inbox' then return w.events;
 elsif op='rules' then
 if not p?'reminder' then return w.rules;end if;
 a:=(p->>'reminder')::int;b:=(p->>'warning')::int;c:=(p->>'blockday')::int;
 if a is null or b is null or c is null or not (a>=1 and a<b and b<c and c<=90) then raise exception 'invalid';end if;
 update panglima.demo_workspace set rules=p where sid=ws;return p;
 elsif op='members' then
 select coalesce(jsonb_agg(t),'[]') into reply from (
 select m.id,m.email,m.info,m.mentor,m.status,m.reason,r.total,
 (select count(*) from generate_series(1,140)n where panglima.today()-n>=greatest(m.since,r.lastday+1) and (not (w.rules->>'weekdays')::boolean or extract(isodow from panglima.today()-n)<=5)) gap
 from panglima.demo_person m cross join lateral(select count(*) filter(where side<>'Rest') total,max(day) filter(where side<>'Rest' or (w.rules->>'rest')::boolean) lastday from panglima.demo_rows(ws,m.id))r
 where m.sid=ws and not m.mentor and (coalesce(p->>'status','')='' or m.status=p->>'status') and
 concat_ws(' ',m.info->>'name',m.email,m.info->>'state',m.info->>'broker') ilike '%'||coalesce(p->>'q','')||'%'
 and r.total between coalesce((p->>'min')::int,0) and coalesce((p->>'max')::int,2147483647)
 order by m.since desc,m.id limit 26 offset greatest(0,(p->>'page')::int)*25)t;return reply;
 end if;
 select * into target from panglima.demo_person where sid=ws and id=p->>'id' and not mentor;
 if not found then raise exception 'invalid';end if;
 u:=target.id;
 if op='decide' then
 ev:=p->>'status';dest:=target.email;
 if not ((target.status in ('pending','rejected','suspended') and ev='active') or (target.status='pending' and ev='rejected') or (target.status='active' and ev='suspended')) then raise exception 'invalid';end if;
 update panglima.demo_person set status=ev,reason=coalesce(p->>'reason',''),since=panglima.today() where sid=ws and id=u;
 elsif op<>'journal' then raise exception 'invalid';end if;
 end if;
 if op='journal' then
 return jsonb_build_object('rows',(select coalesce(jsonb_agg((to_jsonb(r)-'sid'-'removed')||jsonb_build_object('time',to_char(r."time",'HH24:MI')) order by day desc,r."time" desc,id),'[]') from panglima.demo_rows(ws,u)r));
 elsif op='profile' and not me.mentor then
 update panglima.demo_person set info=info||jsonb_strip_nulls(jsonb_build_object('name',nullif(trim(p->>'name'),''),'broker',p->>'broker','account',p->>'account','options',p->'options')) where sid=ws and id=u;
 return 'true';
 elsif op in ('save','remove') and not me.mentor then
 k:=p->>'key';
 if k is null or length(k)>64 or exists(select from panglima.demo_trade where sid in (ws,'template') and id=k and owner<>u) then raise exception 'invalid';end if;
 if op='remove' then
 insert into panglima.demo_trade select ws,r.id,r.owner,r.day,r."time",r.side,r.symbol,r.entry,r.exit,r.lot,r.layers,r.rr,r.pnl,r.note,true,r.capital,r.balance from panglima.demo_rows(ws,u)r where r.id=k
 on conflict (sid,id) do update set removed=true;
 return 'true';end if;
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
 d:=(p->>'day')::date;
 if d>panglima.today() or (select count(*) from panglima.demo_trade where sid=ws)>=1500 then raise exception 'invalid';end if;
 if exists(select from panglima.demo_rows(ws,u) r where r.day=d and (r.side='Rest' or p->>'side'='Rest') and r.id<>k) then raise exception 'No Trade';end if;
 insert into panglima.demo_trade values(ws,k,u,d,nullif(p->>'time','')::time,p->>'side',upper(coalesce(p->>'symbol','')),nullif(p->>'entry','')::numeric,nullif(p->>'exit','')::numeric,(p->>'lot')::numeric,(p->>'layers')::int,nullif(p->>'rr','')::numeric,(p->>'pnl')::numeric,p->>'note',false,(p->>'capital')::numeric,(p->>'balance')::numeric)
 on conflict(sid,id) do update set day=excluded.day,"time"=excluded."time",side=excluded.side,symbol=excluded.symbol,entry=excluded.entry,exit=excluded.exit,lot=excluded.lot,layers=excluded.layers,rr=excluded.rr,pnl=excluded.pnl,note=excluded.note,capital=excluded.capital,balance=excluded.balance,removed=false;
 return 'true';
 elsif op<>'decide' then raise exception 'invalid';end if;
 end if;
 if ev is null then raise exception 'invalid';end if;
 update panglima.demo_workspace set events=jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'event',ev,'recipient',dest,'created',now()))||jsonb_path_query_array(events,'$[0 to 28]') where sid=ws;
 return reply;
end$$;
revoke all on function panglima.demo_request(text,text,text,jsonb),panglima.demo_rows(text,text) from public,anon,authenticated,service_role;