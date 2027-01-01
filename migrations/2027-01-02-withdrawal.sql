-- Adds the withdrawal made after a trade, and makes the account type optional.
-- Apply before deploying the matching app. Safe to run twice. It patches the
-- installed functions in place and stops, changing nothing, if they differ.
-- A withdrawal never changes P&L, results, growth, contests or alerts.
begin;
alter table panglima.entry add column if not exists withdrawal numeric(14,2);
alter table panglima.entry drop constraint if exists entry_withdrawal_check,
 add constraint entry_withdrawal_check check(withdrawal is null or (withdrawal>0 and side<>'Rest'));
-- Existing members keep their account type; new applications no longer have one.
alter table panglima.member drop constraint member_info_check,
 add constraint member_info_check check(length(trim(info->>'name')) between 2 and 80 and info ?& array['name','username','phone','state','broker','currency','source']);
do $demo$
begin
 if to_regclass('panglima.demo_trade') is null then return;end if;
 -- created separates trades entered with the same date and time.
 alter table panglima.demo_trade add column if not exists withdrawal numeric(14,2),add column if not exists created timestamptz not null default now();
 alter table panglima.demo_trade drop constraint if exists demo_trade_withdrawal_check,
  add constraint demo_trade_withdrawal_check check(withdrawal is null or (withdrawal>0 and side<>'Rest'));
 update panglima.demo_trade set withdrawal=case id when 'sample-4' then 150 else 200 end
 where sid='template' and id in ('sample-4','sample-20') and side<>'Rest' and withdrawal is null;
end $demo$;
do $patch$
declare
 amounts text:=$q$   if coalesce(p->>'withdrawal','') !~ '^([0-9]{1,12}([.][0-9]{1,2})?)?$'
      or coalesce(nullif(p->>'withdrawal','')::numeric,0)>(p->>'balance')::numeric then raise exception 'Invalid trade amounts';end if;
$q$;
 pnl text:=$q$   p:=p || jsonb_build_object('pnl',$q$;
 parsed text:=$q$nullif(nullif(p->>'withdrawal','')::numeric,0)$q$;
 target regprocedure; src text; pairs text[]; i int;
begin
 foreach target in array array[to_regprocedure('panglima.api(uuid,text,jsonb)'),to_regprocedure('panglima.demo_request(text,text,text,jsonb)'),to_regprocedure('panglima.on_signup()')] loop
  if target is null then continue;end if;
  src:=pg_get_functiondef(target);
  if target=to_regprocedure('panglima.on_signup()') then
   if position($q$'kind'$q$ in src)=0 then continue;end if;
   pairs:=array[$q$'source','kind','referral'$q$,$q$'source','referral'$q$];
  elsif position('withdrawal' in src)>0 then continue;
  elsif target=to_regprocedure('panglima.api(uuid,text,jsonb)') then
   pairs:=array[
    $q$ - 'time' - 'rr';$q$,$q$ - 'time' - 'rr' - 'withdrawal';$q$,
    pnl,amounts||pnl,
    $q$lot,layers,pnl,note) values($q$,$q$lot,layers,pnl,note,withdrawal) values($q$,
    $q$(p->>'pnl')::numeric,p->>'note')$q$,$q$(p->>'pnl')::numeric,p->>'note',$q$||parsed||')',
    $q$note=excluded.note where panglima.entry.owner=u$q$,$q$note=excluded.note,withdrawal=case when p ? 'withdrawal' or excluded.side='Rest' then excluded.withdrawal else panglima.entry.withdrawal end where panglima.entry.owner=u$q$];
  else
   pairs:=array[
    $q$ - 'pnl' - 'lot' - 'layers';$q$,$q$ - 'pnl' - 'lot' - 'layers' - 'withdrawal';$q$,
    pnl,amounts||pnl,
    $q$(p->>'balance')::numeric)
 on conflict$q$,$q$(p->>'balance')::numeric,$q$||parsed||$q$)
 on conflict$q$,
    $q$balance=excluded.balance,removed=false$q$,$q$balance=excluded.balance,withdrawal=case when p ? 'withdrawal' or excluded.side='Rest' then excluded.withdrawal else panglima.demo_trade.withdrawal end,removed=false$q$,
    $q$order by day desc,r."time" desc,id)$q$,$q$order by day desc,r."time" desc,created desc,id)$q$];
  end if;
  -- Each text must occur exactly once, otherwise this is not the expected version.
  for i in 1..array_length(pairs,1) by 2 loop
   if (length(src)-length(replace(src,pairs[i],'')))<>length(pairs[i]) then raise exception 'Unexpected version of %: %',target,pairs[i];end if;
   src:=replace(src,pairs[i],pairs[i+1]);
  end loop;
  execute src;
 end loop;
end $patch$;
commit;
