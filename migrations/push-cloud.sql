-- Apply after production and demo. Replace PUSH_TOKEN_HASH with SHA-256 of the Worker credential.
create table panglima.demo_push (
 endpoint text primary key, keys jsonb not null, sid text not null, actor text not null,
 created timestamptz not null default now(),
 foreign key(sid,actor) references panglima.demo_person(sid,id) on delete cascade
);
create table panglima.push_jobs (
 id bigint generated always as identity primary key, endpoint text not null, enrolled timestamptz not null,
 demo boolean not null, marker text not null, event text not null, rules jsonb, data jsonb,
 created timestamptz default now(), due timestamptz default now(), attempts int default 0, done boolean default false,
 unique(endpoint,marker)
);
create table panglima.push_clock (singleton boolean primary key default true check(singleton), checked timestamptz, tick timestamptz);
insert into panglima.push_clock default values;
alter table panglima.demo_push enable row level security;
alter table panglima.push_jobs enable row level security;
alter table panglima.push_clock enable row level security;
revoke all on panglima.demo_push,panglima.push_jobs,panglima.push_clock from public,anon,authenticated,service_role;

create function public.pang_push_device(action text, device jsonb, workspace text default null, actor text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare ep text:=device->>'endpoint'; k jsonb:=device->'keys'; u uuid:=auth.uid(); enrolled timestamptz;
begin
 if ep is null or length(ep)>1000 or ep !~ '^https://(fcm[.]googleapis[.]com|[a-z0-9.-]+[.]push[.]services[.]mozilla[.]com|[a-z0-9.-]+[.]push[.]apple[.]com|[a-z0-9.-]+[.]notify[.]windows[.]com)/[a-zA-Z0-9_?&=:%./+-]+$' then raise exception 'Invalid endpoint';end if;
 if action='subscribe' and not coalesce(k->>'p256dh' ~ '^B[A-Za-z0-9_-]{86}$' and k->>'auth' ~ '^[A-Za-z0-9_-]{22}$' and length(k::text)<300,false) then raise exception 'Invalid keys';end if;
 if workspace is null then
   if u is null or not exists(select from panglima.member m where m.id=u and (m.status='active' or action='unsubscribe')) then raise exception 'No access';end if;
   if action in ('subscribe','unsubscribe') then return (panglima.api(u,action,device)#>>'{}')::boolean;end if;
   select created into enrolled from panglima.push where endpoint=ep and member=u;
 else
   if workspace !~ '^[a-f0-9]{64}$' or not exists(select from panglima.demo_person m join panglima.demo_workspace w using(sid) where m.sid=workspace and m.id=actor and w.expires>now() and (m.status='active' or action='unsubscribe')) then raise exception 'No session';end if;
   if action='subscribe' then
    insert into panglima.demo_push values(ep,k,workspace,actor,now()) on conflict(endpoint) do update set keys=excluded.keys,sid=excluded.sid,actor=excluded.actor,created=now();
    delete from panglima.demo_push where endpoint in (select d.endpoint from panglima.demo_push d where d.sid=workspace order by created desc offset 10);
    return true;
   elsif action='unsubscribe' then delete from panglima.demo_push d where d.endpoint=ep and d.sid=workspace and d.actor=pang_push_device.actor;return true;end if;
   select d.created into enrolled from panglima.demo_push d where d.endpoint=ep and d.sid=workspace and d.actor=pang_push_device.actor;
 end if;
 if action='status' then return enrolled is not null;end if;
 if action='test' and enrolled is not null then
  insert into panglima.push_jobs(endpoint,enrolled,demo,marker,event) values(ep,enrolled,workspace is not null,'test/'||floor(extract(epoch from now())/60),'test') on conflict do nothing;
  return found;
 end if;
 raise exception 'Invalid action';
end$$;
revoke all on function public.pang_push_device(text,jsonb,text,text) from public,anon,authenticated,service_role;
grant execute on function public.pang_push_device(text,jsonb,text,text) to anon,authenticated;

create function panglima.push_checks() returns void language plpgsql set search_path='' as $$
declare w record; m record; g int; ev text; t date:=panglima.today(); last_day date;
begin
 perform panglima.check_days(t);
 for w in select * from panglima.demo_workspace s where expires>now() and exists(select from panglima.demo_push d where d.sid=s.sid) for update loop
  for m in select * from panglima.demo_person where sid=w.sid and not mentor and status='active' for update loop
   select max(day) into last_day from panglima.demo_rows(w.sid,m.id) where day<=t and (side<>'Rest' or (w.rules->>'rest')::boolean);
   select count(*) into g from generate_series(1,140)n where t-n>=greatest(m.since,last_day+1) and (not (w.rules->>'weekdays')::boolean or extract(isodow from t-n)<=5);
   ev:=case when g>=(w.rules->>'blockday')::int then 'suspended' when g=(w.rules->>'warning')::int then 'warning' when g=(w.rules->>'reminder')::int then 'reminder' end;
   if ev='suspended' then update panglima.demo_person set status='suspended',reason='Inactive' where sid=w.sid and id=m.id;end if;
   if ev is not null then
    insert into panglima.push_jobs(endpoint,enrolled,demo,marker,event,rules)
    select d.endpoint,d.created,true,'gap/'||m.id||'/'||greatest(m.since,last_day+1)||'/'||ev,case when a.mentor then 'admin_suspended' else ev end,w.rules
    from panglima.demo_push d join panglima.demo_person a on a.id=d.actor and a.sid=d.sid
    where d.sid=w.sid and (d.actor=m.id or (ev='suspended' and a.mentor)) on conflict do nothing;
   end if;
  end loop;
 end loop;
end$$;
revoke all on function panglima.push_checks() from public,anon,authenticated,service_role;

create function public.pang_push_tick(credential text, results jsonb default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; job panglima.push_jobs; batch jsonb;
begin
 if encode(sha256(convert_to(credential,'UTF8')),'hex') is distinct from 'PUSH_TOKEN_HASH' then raise exception 'Unauthorized';end if;
 if results is not null then
  for r in select * from jsonb_to_recordset(results) as x(id bigint,status int) loop
   update panglima.push_jobs set done=r.status between 200 and 299 or r.status in (404,410) where id=r.id returning * into job;
   if found and r.status in (404,410) then
    if job.demo then delete from panglima.demo_push where endpoint=job.endpoint and created=job.enrolled;
    else delete from panglima.push where endpoint=job.endpoint and created=job.enrolled;end if;
   end if;
  end loop;
  return '[]';
 end if;
 update panglima.push_clock set tick=now() where singleton;
 update panglima.push_clock set checked=now() where checked is null or checked<now()-interval '14 minutes';
 if found then
  perform panglima.push_checks();
  delete from panglima.push_jobs where created<now()-interval '2 days';
  delete from panglima.demo_push d using panglima.demo_workspace w where w.sid=d.sid and w.expires<=now();
 end if;
 with notices as (update panglima.mail set pushed=now() where pushed is null and created>now()-interval '1 day' returning *)
 insert into panglima.push_jobs(endpoint,enrolled,demo,marker,event,rules,data)
 select d.endpoint,d.created,false,'mail/'||n.id,case when n.recipient='ADMIN' and n.event='suspended' then 'admin_suspended' else n.event end,to_jsonb(s),n.data
 from notices n join panglima.member m on (case when n.recipient='ADMIN' then m.mentor and m.status='active' else m.id=n.member end)
 join panglima.push d on d.member=m.id and d.created<=n.created cross join panglima.rules s on conflict do nothing;
 insert into panglima.push_jobs(endpoint,enrolled,demo,marker,event,rules)
 select d.endpoint,d.created,true,'event/'||(e->>'id'),case when m.mentor and e->>'event'='suspended' then 'admin_suspended' else e->>'event' end,w.rules
 from panglima.demo_push d join panglima.demo_workspace w on w.sid=d.sid join panglima.demo_person m on m.sid=d.sid and m.id=d.actor
 cross join lateral jsonb_array_elements(w.events) e
 where w.expires>now() and e->>'recipient'=case when m.mentor then 'ADMIN' else m.email end and e->>'id' is not null and (e->>'created')::timestamptz>=d.created and (e->>'created')::timestamptz>now()-interval '1 day' on conflict do nothing;
 with devices as (select endpoint,created,keys,false as demo from panglima.push union all select d.endpoint,d.created,d.keys,true from panglima.demo_push d join panglima.demo_workspace w using(sid) where w.expires>now()),
 claimed as (select j.id,d.keys from panglima.push_jobs j join devices d on d.endpoint=j.endpoint and d.created=j.enrolled and d.demo=j.demo where not j.done and j.due<=now() and j.attempts<4 and j.created>now()-interval '1 day' order by j.id limit 15 for update of j skip locked),
 sent as (update panglima.push_jobs j set due=now()+interval '3 minutes',attempts=attempts+1 from claimed c where j.id=c.id returning j.id,j.endpoint,j.demo,j.event,j.rules,j.data,c.keys)
 select coalesce(jsonb_agg(sent),'[]') into batch from sent;
 return batch;
end$$;
revoke all on function public.pang_push_tick(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.pang_push_tick(text,jsonb) to anon;
notify pgrst,'reload schema';