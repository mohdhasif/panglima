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

-- Ranked prizes upgrade. On existing installations run only from this marker onwards.
alter table panglima.contest add column if not exists prizes jsonb;
alter table panglima.contest drop constraint if exists contest_picture_check;
alter table panglima.contest add constraint contest_picture_check
 check(picture='' or (length(picture)<=128000 and picture ~ '^data:image/jpeg;base64,[a-zA-Z0-9+/=]+$'));
create table if not exists panglima.contest_upload(
 scope text primary key, token uuid not null, content text not null check(length(content)<=128000),
 updated timestamptz not null default now()
);
-- The live leaderboard is shared for 25 seconds, and the poster key is stored, so
-- a student's refresh does not recount every trade or hash every poster.
alter table panglima.contest add column if not exists board_cache jsonb;
alter table panglima.contest add column if not exists board_at timestamptz;
alter table panglima.contest add column if not exists poster_key text generated always as (case when picture<>'' then md5(picture) end) stored;
alter table panglima.contest_upload enable row level security;
revoke all on panglima.contest_upload from public,anon,authenticated,service_role;

create or replace function panglima.contests(ws_key text,manager boolean,p jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 c panglima.contest; action text:=coalesce(p->>'action','list'); d date:=panglima.today();
 cid uuid; board jsonb; output jsonb:='[]'; ev text; awards jsonb; chosen jsonb; recipients text[]; poster text;
 shared boolean:=ws_key='production' and action='list';
begin
 if action='poster' then
   return (select jsonb_build_object('picture',picture) from panglima.contest where scope=ws_key and id=(p->>'id')::uuid);
 end if;
 if action<>'list' then
  if not manager then raise exception 'Mentor required';end if;
  perform pg_advisory_xact_lock(hashtext('panglima.contest.'||ws_key));
  if action='upload' then
   if coalesce(length(p->>'chunk'),0) not between 1 and 8000 then raise exception 'Invalid chunk';end if;
   if (p->>'offset')::int=0 then
    delete from panglima.contest_upload where scope=ws_key or updated<now()-interval '1 hour';
    insert into panglima.contest_upload(scope,token,content) values(ws_key,(p->>'token')::uuid,p->>'chunk');
   else
    update panglima.contest_upload set content=content||(p->>'chunk'),updated=now()
     where scope=ws_key and token=(p->>'token')::uuid and length(content)=(p->>'offset')::int;
    if not found then raise exception 'Restart upload';end if;
   end if;
   return jsonb_build_object('uploaded',true);
  end if;
  if action in ('create','edit') then
   awards:=coalesce(p->'prizes',jsonb_build_array(p->>'prize'));
   if jsonb_array_length(awards) not between 1 and 20 or exists(
     select from jsonb_array_elements(awards) v where jsonb_typeof(v)<>'string' or length(trim(v#>>'{}')) not between 1 and 90
   ) then raise exception 'Invalid prizes';end if;
   poster:=coalesce(p->>'picture','');
   if p?'upload' then
    delete from panglima.contest_upload where scope=ws_key and token=(p->>'upload')::uuid and length(content)=(p->>'bytes')::int returning content into poster;
    if not found then raise exception 'Missing poster';end if;
   end if;
  end if;
  if action='create' then
   if (select count(*) from panglima.contest where scope=ws_key and result is null)>=10 then raise exception 'Limit reached';end if;
   insert into panglima.contest(scope,title,category,prize,prizes,rules,picture,starts,ends,minimum)
   values(ws_key,trim(p->>'title'),p->>'category',trim(awards->>0),awards,trim(p->>'rules'),poster,(p->>'starts')::date,(p->>'ends')::date,(p->>'minimum')::int) returning id into cid;
   ev:='contest_open';
  else
   cid:=(p->>'id')::uuid;
   select * into c from panglima.contest where scope=ws_key and id=cid and result is null for update;
   if not found then raise exception 'Contest unavailable';end if;
   if action='delete' then delete from panglima.contest where id=cid;
   elsif action='edit' then
    update panglima.contest set title=trim(p->>'title'),category=p->>'category',prize=trim(awards->>0),prizes=awards,rules=trim(p->>'rules'),picture=case when p->>'keepPoster'='true' then c.picture else poster end,starts=(p->>'starts')::date,ends=(p->>'ends')::date,minimum=(p->>'minimum')::int,board_cache=null where id=cid;
   elsif action<>'finish' or d<=c.ends then raise exception 'Invalid action';end if;
  end if;
 end if;
 for c in select * from panglima.contest where scope=ws_key order by (result is not null),created desc limit 40 loop
  awards:=coalesce(c.prizes,jsonb_build_array(c.prize));
  c.picture:='';
  -- While one request recounts, the others keep the previous leaderboard.
  if c.result is null and shared and c.board_cache is not null and (c.board_at>now()-interval '25 seconds' or not pg_try_advisory_xact_lock(hashtext('panglima.board.'||c.id))) then
   board:=c.board_cache;
  elsif c.result is null then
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
    -- Sample once without replacement, or take the highest ranked entries.
    select jsonb_agg(v-'person' order by position),array_agg(v->>'person' order by position)
    into chosen,recipients from (
      select v,row_number() over(order by case when c.category='Lucky draw' then random() else ord::double precision end) as position
      from jsonb_array_elements(board) with ordinality as rows(v,ord)
    ) ranked where position<=jsonb_array_length(awards);
    c.result:=jsonb_build_object('winner',chosen->0,'winners',chosen,'board',(select jsonb_agg(x-'person' order by i) from jsonb_array_elements(board) with ordinality t(x,i)),'date',d);
    update panglima.contest set result=c.result where id=cid;
    ev:='contest_won';
   end if;
   board:=coalesce((select jsonb_agg(x-'person') from jsonb_array_elements(board)x),'[]');
   if shared then
    update panglima.contest set board_cache=board,board_at=now() where id=c.id and result is null and (category,starts,ends,minimum)=(c.category,c.starts,c.ends,c.minimum);
   end if;
  else board:=c.result->'board';end if;
  output:=output||jsonb_build_array((to_jsonb(c)-'scope'-'result'-'picture'-'board_cache'-'board_at'-'poster_key')||jsonb_build_object('winner',c.result->'winner','board',board,
  'prizes',awards,'winners',coalesce(c.result->'winners',case when c.result is null then '[]'::jsonb else jsonb_build_array(c.result->'winner') end),
  'posterKey',c.poster_key));
 end loop;
 if ev is not null then if ws_key='production' then
   perform panglima.enqueue(m.id,ev,cid::text) from panglima.member m where m.status='active' and not m.mentor and (recipients is null or m.id::text=any(recipients));
  else
   update panglima.demo_workspace set events=coalesce((select jsonb_agg(jsonb_build_object('id',gen_random_uuid(),'event',ev,'recipient',m.email,'created',now())) from panglima.demo_person m where m.sid=ws_key and m.status='active' and not m.mentor and (recipients is null or m.id=any(recipients))),'[]')||jsonb_path_query_array(events,'$[0 to 28]') where sid=ws_key;
  end if;end if;
 return jsonb_build_object('today',d,'items',output);
end$$;
revoke all on function panglima.contests(text,boolean,jsonb) from public,anon,authenticated,service_role;
