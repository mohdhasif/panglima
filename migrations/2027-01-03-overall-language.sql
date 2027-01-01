-- Adds the mentor's combined dashboard and a language saved to each account.
-- Apply before deploying the matching app. Safe to run twice. It patches the
-- installed functions in place and stops, changing nothing, if they differ.
-- No table or existing row changes.
begin;
do $patch$
declare
 target regprocedure; src text; anchor text; added text; who text; lookup text; people text;
begin
 foreach target in array array[to_regprocedure('panglima.api(uuid,text,jsonb)'),to_regprocedure('panglima.demo_request(text,text,text,jsonb)')] loop
  if target is null then continue;end if;
  src:=pg_get_functiondef(target);
  if position($q$op='overall'$q$ in src)>0 then continue;end if;
  if target=to_regprocedure('panglima.api(uuid,text,jsonb)') then
   anchor:=$q$if me.status<>'active' then raise exception 'No access';end if;$q$;
   who:='panglima.member set info=info||jsonb_build_object(''language'',p->>''language'') where id=me.id';
   people:='panglima.member s where not s.mentor';
   lookup:='(select e.* from panglima.entry e join panglima.member s on s.id=e.owner where not s.mentor) r';
  else
   anchor:=$q$if me.status<>'active' then raise exception 'inactive';end if;$q$;
   who:='panglima.demo_person set info=info||jsonb_build_object(''language'',p->>''language'') where sid=ws and id=actor';
   people:='panglima.demo_person s where s.sid=ws and not s.mentor';
   lookup:='(select e.* from panglima.demo_person s cross join lateral panglima.demo_rows(ws,s.id) e where s.sid=ws and not s.mentor) r';
  end if;
  added:=$q$
 if op='language' then
  if p->>'language' is null or p->>'language' not in ('en','ms') then raise exception 'Invalid language';end if;
  update $q$||who||$q$;
  return 'true';
 end if;
 if op='overall' then
  if me.mentor is not true then raise exception 'Mentor required';end if;
  return jsonb_build_object(
  'members',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.info->>'name','currency',s.info->>'currency','capital',s.info->'capital') order by s.info->>'name',s.id),'[]') from $q$||people||$q$ and s.status in ('active','suspended')),
  'rows',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'owner',r.owner,'day',r.day,'time',to_char(r."time",'HH24:MI'),'side',r.side,'symbol',r.symbol,'capital',r.capital,'balance',r.balance,'rr',r.rr,'lot',r.lot,'layers',r.layers,'pnl',r.pnl,'withdrawal',r.withdrawal,'note',r.note) order by r.day desc,r.created desc,r.id),'[]') from $q$||lookup||$q$));
 end if;$q$;
  -- The text must occur exactly once, otherwise this is not the expected version.
  if (length(src)-length(replace(src,anchor,'')))<>length(anchor) then raise exception 'Unexpected version of %',target;end if;
  execute replace(src,anchor,anchor||added);
 end loop;
end $patch$;
commit;
