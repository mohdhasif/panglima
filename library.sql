-- Apply after the journal and contest functions, once per installation.
create table panglima.library_links (
  scope text not null,
  resource text not null check(resource in ('telegram','ebook','video','zoom')),
  url text not null check(length(url) between 10 and 2048 and url ~ '^https://[A-Za-z0-9.-]+([/?#][^[:space:]]*)?$'),
  primary key(scope,resource),
  demo_sid text generated always as (nullif(scope,'production')) stored
);
alter table panglima.library_links enable row level security;
revoke all on panglima.library_links from public,anon,authenticated,service_role;
do $install$
begin
 if to_regclass('panglima.demo_workspace') is not null then
   alter table panglima.library_links add foreign key(demo_sid) references panglima.demo_workspace(sid) on delete cascade;
 end if;
end $install$;

create function panglima.library(ws_key text,manager boolean,p jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare k text:=p->>'resource'; link text:=trim(p->>'url');
begin
 if p ? 'resource' or p ? 'url' then
   if manager is not true or k is null or link is null then raise exception 'Invalid update';end if;
   if k='zoom' and link='' then
     delete from panglima.library_links where scope=ws_key and resource=k;
   elsif k='zoom' then
     insert into panglima.library_links(scope,resource,url) values(ws_key,k,link)
     on conflict(scope,resource) do update set url=excluded.url;
   else
     -- A unique key makes the first save permanent even with two concurrent admins.
     insert into panglima.library_links(scope,resource,url) values(ws_key,k,link);
   end if;
 end if;
 return (select coalesce(jsonb_object_agg(resource,url),'{}'::jsonb) from panglima.library_links where scope=ws_key);
end $$;
revoke all on function panglima.library(text,boolean,jsonb) from public,anon,authenticated,service_role;

-- Preserve the installed app's role and session checks, including optional demo support.
do $install$
declare target regprocedure; src text; branch text; args text;
begin
 foreach target in array array[to_regprocedure('panglima.api(uuid,text,jsonb)'),to_regprocedure('panglima.demo_request(text,text,text,jsonb)')] loop
   if target is null then continue;end if;
   src:=pg_get_functiondef(target);
   args:=case when target=to_regprocedure('panglima.api(uuid,text,jsonb)') then '''production'',me.mentor,p' else 'ws,me.mentor,p' end;
   branch:='if op=''contest'' then return panglima.contests('||args||');end if;';
   if position(branch in src)=0 or position('if me.status<>''active''' in src) not between 1 and position(branch in src) then
     raise exception 'Unexpected journal version';
   end if;
   execute replace(src,branch,branch||chr(10)||' if op=''library'' then return panglima.library('||args||');end if;');
 end loop;
end $install$;
