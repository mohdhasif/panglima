create function panglima.contest_entries(ws_key text,lo date,hi date)
returns table(person text,handle text,day date,pnl numeric,capital numeric,lot numeric,layers int)
language plpgsql stable security invoker set search_path='' as $$
begin
 if ws_key='production' then
  return query select m.id::text,m.info->>'username',e.day,e.pnl,e.capital,e.lot,e.layers
  from panglima.member m join panglima.entry e on e.owner=m.id
  where m.status='active' and not m.mentor and e.side<>'Rest' and e.day between lo and hi;
 else
  return query select m.id,m.info->>'username',e.day,e.pnl,e.capital,e.lot,e.layers
  from panglima.demo_person m cross join lateral panglima.demo_rows(ws_key,m.id) e
  where m.sid=ws_key and m.status='active' and not m.mentor and e.side<>'Rest' and e.day between lo and hi;
 end if;
end$$;
revoke all on function panglima.contest_entries(text,date,date) from public,anon,authenticated,service_role;
-- Private journal contests. Only the authenticated application entry points call this function.
create table panglima.contest (
 scope text not null, id uuid primary key default gen_random_uuid(),
 title text not null check(length(title) between 2 and 65),
 category text not null check(category in ('Growth','Win rate','Consistency','Total lots','Lucky draw')),
 prize text not null check(length(prize) between 1 and 90),
 rules text not null check(length(rules)<=600),
 picture text not null default '' check(picture='' or (length(picture)<=6000 and picture ~ '^data:image/jpeg;base64,[a-zA-Z0-9+/=]+$')),
 starts date not null, ends date not null check(ends>=starts and ends-starts<=366),
 minimum int not null check(minimum between 1 and 10000),
 result jsonb, created timestamptz default now()
);
create index contest_scope on panglima.contest(scope,created desc);
alter table panglima.contest enable row level security;
revoke all on panglima.contest from public,anon,authenticated,service_role;

create function panglima.contests(ws_key text,manager boolean,p jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 c panglima.contest; action text:=coalesce(p->>'action','list'); d date:=panglima.today();
 cid uuid; board jsonb; winner jsonb; output jsonb:='[]'; ev text; mid text;
begin
 if action<>'list' then
  if not manager then raise exception 'Mentor required';end if;
  perform pg_advisory_xact_lock(hashtext('panglima.contest.'||ws_key));
  if action='create' then
   if (select count(*) from panglima.contest where scope=ws_key and result is null)>=10 then raise exception 'Limit reached';end if;
   insert into panglima.contest(scope,title,category,prize,rules,picture,starts,ends,minimum)
   values(ws_key,trim(p->>'title'),p->>'category',trim(p->>'prize'),trim(p->>'rules'),coalesce(p->>'picture',''),(p->>'starts')::date,(p->>'ends')::date,(p->>'minimum')::int) returning id into cid;
   ev:='contest_open';
  else
   cid:=(p->>'id')::uuid;
   select * into c from panglima.contest where scope=ws_key and id=cid and result is null for update;
   if not found then raise exception 'Contest unavailable';end if;
   if action='delete' then delete from panglima.contest where id=cid;
   elsif action='edit' then
    update panglima.contest set title=trim(p->>'title'),category=p->>'category',prize=trim(p->>'prize'),rules=trim(p->>'rules'),picture=coalesce(p->>'picture',''),starts=(p->>'starts')::date,ends=(p->>'ends')::date,minimum=(p->>'minimum')::int where id=cid;
   elsif action<>'finish' or d<=c.ends then raise exception 'Invalid action';end if;
  end if;
 end if;
 for c in select * from panglima.contest where scope=ws_key order by (result is not null),created desc limit 40 loop
  if c.result is null then
   with stats as (
    select person,handle,count(*) as trades,
    case c.category
      when 'Growth' then round(100*sum(pnl)/nullif(sum(capital),0),2)
      when 'Win rate' then round(100.0*count(*) filter(where pnl>0)/count(*),2)
      when 'Consistency' then count(distinct day)
      when 'Total lots' then sum(lot*layers)
      else 1 end as score
    from panglima.contest_entries(ws_key,c.starts,least(c.ends,d))
    where c.category<>'Growth' or capital>0
    group by person,handle having count(*)>=c.minimum
   )
   select coalesce(jsonb_agg(to_jsonb(s) order by score desc,trades desc,lower(handle),person),'[]') into board from stats s;
   if action='finish' and c.id=cid then
    if jsonb_array_length(board)=0 then raise exception 'No eligible student';end if;
    winner:=board->(case when c.category='Lucky draw' then floor(random()*jsonb_array_length(board))::int else 0 end);
    mid:=winner->>'person';
    c.result:=jsonb_build_object('winner',winner-'person','board',(select jsonb_agg(x-'person') from jsonb_array_elements(board)x),'date',d);
    update panglima.contest set result=c.result where id=cid;
    ev:='contest_won';
   end if;
   board:=coalesce((select jsonb_agg(x-'person') from jsonb_array_elements(board)x),'[]');
  else board:=c.result->'board';end if;
  output:=output||jsonb_build_array((to_jsonb(c)-'scope'-'result')||jsonb_build_object('winner',c.result->'winner','board',board));
 end loop;
 if ev is not null then if ws_key='production' then
   perform panglima.enqueue(m.id,ev,cid::text) from panglima.member m where m.status='active' and not m.mentor and (mid is null or m.id::text=mid);
  else
   update panglima.demo_workspace set events=coalesce((select jsonb_agg(jsonb_build_object('id',gen_random_uuid(),'event',ev,'recipient',m.email,'created',now())) from panglima.demo_person m where m.sid=ws_key and m.status='active' and not m.mentor and (mid is null or m.id=mid)),'[]')||jsonb_path_query_array(events,'$[0 to 28]') where sid=ws_key;
  end if;end if;
 return jsonb_build_object('today',d,'items',output);
end$$;
revoke all on function panglima.contests(text,boolean,jsonb) from public,anon,authenticated,service_role;
