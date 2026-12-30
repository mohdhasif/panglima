-- Connects the panglima schema to Supabase Auth.
-- Apply once. In whatsapplink, apply migrations/2026-12-30-shared-upgrade.sql first.
-- In an empty project, apply schema.sql and contest.sql first.
-- Logins of the other systems in the same project are left alone: they get no
-- Pang Lima profile, and pang_api refuses them.
begin;

-- Deleting a login also deletes the student's profile, journal and devices.
alter table panglima.member add constraint member_login foreign key(id) references auth.users(id) on delete cascade;

-- Each signup from the Pang Lima form becomes one application. Only known fields
-- are copied, because the browser controls this metadata. An error cancels the signup.
create function panglima.on_signup() returns trigger language plpgsql security definer set search_path='' as $$
declare s jsonb:=new.raw_user_meta_data->'student'; clean jsonb;
begin
 if s is null then return new;end if;
 if jsonb_typeof(s)<>'object' then raise exception 'Student details required';end if;
 select jsonb_object_agg(k,trim(s->>k)) into clean
 from unnest(array['name','username','phone','state','broker','currency','source','kind','referral']) k
 where nullif(trim(s->>k),'') is not null;
 if clean is null or exists(select from jsonb_each_text(clean) f where length(f.value)>120) then raise exception 'Invalid student details';end if;
 insert into panglima.member(id,email,info,status)
 values(new.id,lower(new.email),clean,case when new.email_confirmed_at is null then 'verify' else 'pending' end);
 return new;
end$$;
create trigger panglima_signup after insert on auth.users for each row execute function panglima.on_signup();

-- Confirming the email moves the application to the mentor's queue.
create function panglima.on_login_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update panglima.member set email=lower(new.email),
 status=case when status='verify' and new.email_confirmed_at is not null then 'pending' else status end
 where id=new.id;
 return new;
end$$;
create trigger panglima_login_change after update on auth.users for each row
 when (old.email is distinct from new.email or old.email_confirmed_at is distinct from new.email_confirmed_at)
 execute function panglima.on_login_change();

-- The only entry point for the browser. The user comes from the verified session
-- and is never read from the request.
create function public.pang_api(op text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null then raise exception 'Unauthorized';end if;
 if op is null or p is null or jsonb_typeof(p)<>'object' or length(p::text)>10000 then raise exception 'Invalid request';end if;
 return panglima.api(actor,op,p);
end$$;
revoke all on function public.pang_api(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.pang_api(text,jsonb) to authenticated;

-- Run in the SQL editor to appoint a mentor who has registered in the app and
-- confirmed their email: select panglima.make_mentor('name@example.com');
create function panglima.make_mentor(address text) returns text language plpgsql set search_path='' as $$
declare who uuid;
begin
 update panglima.member set mentor=true,status='active',reason='',version=version+1
 where lower(email)=lower(trim(address)) and status in ('pending','active') returning id into who;
 if who is null then raise exception 'No confirmed account with this email';end if;
 insert into panglima.audit values(null,who,'mentor',null,now());
 return 'Mentor ready';
end$$;

-- Role for worker.mjs. It cannot log in until a password is set privately:
-- alter role panglima_worker login password '...';
-- It cannot read journals, names or phone numbers.
create role panglima_worker nologin;
grant usage on schema panglima to panglima_worker;
grant select on panglima.rules,panglima.mail,panglima.push to panglima_worker;
grant select(id,mentor,status) on panglima.member to panglima_worker;
grant update(sent,attempt,due,pushed) on panglima.mail to panglima_worker;
grant delete on panglima.push to panglima_worker;
create policy worker_rules on panglima.rules for select to panglima_worker using(true);
create policy worker_member on panglima.member for select to panglima_worker using(true);
create policy worker_mail on panglima.mail for select to panglima_worker using(true);
create policy worker_mail_update on panglima.mail for update to panglima_worker using(true);
create policy worker_push on panglima.push for select to panglima_worker using(true);
create policy worker_push_delete on panglima.push for delete to panglima_worker using(true);
-- Always uses the current time, so the worker cannot choose a date to suspend people.
create function panglima.run_checks() returns void language sql security definer set search_path='' as $$select panglima.check_days(panglima.today());select panglima.weekly()$$;

revoke all on function panglima.on_signup(),panglima.on_login_change(),panglima.make_mentor(text),panglima.run_checks() from public,anon,authenticated,service_role;
grant execute on function panglima.run_checks() to panglima_worker;
commit;
