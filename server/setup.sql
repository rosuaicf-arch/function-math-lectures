-- FUNCTION 학생용 서버 설정 (Supabase)
--
-- Supabase의 SQL Editor에 이 파일 전체를 붙여 넣고 실행합니다.
-- 맨 아래 결과에 '선생님 등록 코드'가 한 번 나옵니다. 앱에서 선생님으로 등록할 때 씁니다.
-- 여러 번 실행해도 이미 있는 회원과 자료는 그대로입니다.
--
-- 서버가 지키는 규칙
--   1. 반 코드나 선생님 등록 코드가 맞아야만 가입됩니다.
--   2. 승인 전 학생은 영상과 자료를 볼 수 없습니다.
--   3. 승인된 학생은 자기 반과 '모든 반'에 올라온 것만 봅니다. 고치거나 지울 수 없습니다.
--   4. 학생은 다른 학생의 정보와 반 코드를 볼 수 없습니다.
--   5. 만 14세 미만은 보호자 동의서를 확인한 날짜가 있어야 승인됩니다.
--   6. 학생은 자기 미션 표시만 바꿀 수 있습니다. 다른 학생의 진도는 볼 수 없습니다.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private; -- 앱에서 바로 부를 수 없는 곳

-- ── 표 ──
create table if not exists public.classes (
  id text primary key,
  name text not null check (name <> ''),
  code text not null unique check (code ~ '^[A-HJKMNP-Z2-9]{6}$')
);

create table if not exists public.members (
  id uuid primary key references auth.users on delete cascade, -- 탈퇴하면 함께 지워집니다.
  login text not null,
  name text not null check (char_length(name) between 1 and 20),
  role text not null default 'student' check (role in ('student', 'teacher')),
  class_id text references public.classes,
  approved boolean not null default false,
  under14 boolean not null default true,
  consent_on date, -- 보호자 동의서를 확인한 날
  created_at timestamptz not null default now(),
  check (role = 'teacher' or class_id is not null),
  constraint need_consent check (not approved or not under14 or consent_on is not null)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  class_id text references public.classes, -- 비어 있으면 모든 반
  title text not null check (title <> ''),
  memo text not null default '',
  video text not null default '' check (video ~ '^([A-Za-z0-9_-]{11})?$'), -- 유튜브 영상 ID
  path text unique, -- 파일 보관함 안의 위치
  file_name text,
  file_size bigint,
  created_at timestamptz not null default now()
);

create table if not exists private.teacher_codes (code text primary key);

-- 진도 지도에 쓰는 칸 (이 기능이 없을 때 만든 서버에도 더해지도록 따로 적습니다)
alter table public.classes add column if not exists units jsonb not null default '[]'; -- 단원과 미션. 선생님 기기의 '진도 관리'에서 보냅니다.
alter table public.members add column if not exists done jsonb not null default '{}'; -- 마친 미션: {미션: [느낌, 마친 때, 다시 해낸 때]}
alter table public.posts add column if not exists unit text; -- 어느 단원의 미션인지

-- ── 누구인지 확인 ──
create or replace function private.is_teacher() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = auth.uid() and role = 'teacher')
$$;

-- ── 보기와 고치기 권한 ──
alter table public.classes enable row level security;
alter table public.members enable row level security;
alter table public.posts enable row level security;
alter table private.teacher_codes enable row level security;

revoke all on public.classes, public.members, public.posts from anon, authenticated;
grant select, insert, update, delete on public.classes, public.posts to authenticated;
grant select, update (name, class_id, approved, consent_on) on public.members to authenticated;

drop policy if exists "classes_teacher" on public.classes;
create policy "classes_teacher" on public.classes for all to authenticated
  using ((select private.is_teacher())) with check ((select private.is_teacher()));

drop policy if exists "members_read" on public.members;
create policy "members_read" on public.members for select to authenticated
  using (id = (select auth.uid()) or (select private.is_teacher()));

drop policy if exists "members_teacher" on public.members;
create policy "members_teacher" on public.members for update to authenticated
  using (role = 'student' and (select private.is_teacher())) with check (role = 'student');

drop policy if exists "posts_teacher" on public.posts;
create policy "posts_teacher" on public.posts for all to authenticated
  using ((select private.is_teacher())) with check ((select private.is_teacher()));

drop policy if exists "posts_student" on public.posts;
create policy "posts_student" on public.posts for select to authenticated
  using (exists (select 1 from public.members m
    where m.id = (select auth.uid()) and m.approved and (posts.class_id is null or posts.class_id = m.class_id)));

-- ── 파일 보관함 (공개하지 않음, 파일 하나에 50MB까지) ──
insert into storage.buckets (id, name, public, file_size_limit) values ('files', 'files', false, 52428800)
  on conflict (id) do update set public = false, file_size_limit = 52428800;

drop policy if exists "files_teacher" on storage.objects;
create policy "files_teacher" on storage.objects for all to authenticated
  using (bucket_id = 'files' and (select private.is_teacher())) with check (bucket_id = 'files' and (select private.is_teacher()));

-- 볼 수 있는 자료(posts)에 붙은 파일만 받을 수 있습니다.
drop policy if exists "files_student" on storage.objects;
create policy "files_student" on storage.objects for select to authenticated
  using (bucket_id = 'files' and exists (select 1 from public.posts p where p.path = objects.name));

-- ── 가입: 코드가 맞으면 회원으로 넣고, 틀리면 가입 자체를 취소합니다 ──
create or replace function private.on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  given text := upper(trim(new.raw_user_meta_data ->> 'code'));
  who text := trim(new.raw_user_meta_data ->> 'name');
  cls text;
begin
  -- 이메일은 받지 않습니다. 아이디 뒤에 붙은 function.invalid는 메일을 보낼 수 없는 가짜 주소입니다.
  if new.email is null or new.email !~ '^[a-z0-9]{4,20}@function\.invalid$' then raise exception '아이디가 잘못되었습니다.'; end if;

  delete from private.teacher_codes where code = given; -- 등록 코드는 한 번만 쓸 수 있습니다.
  if found then
    insert into public.members (id, login, name, role, approved, under14) values (new.id, split_part(new.email, '@', 1), who, 'teacher', true, false);
    return new;
  end if;

  select id into cls from public.classes where code = given;
  if cls is null then raise exception '없는 반 코드입니다.'; end if;
  insert into public.members (id, login, name, class_id, under14)
    values (new.id, split_part(new.email, '@', 1), who, cls, coalesce((new.raw_user_meta_data ->> 'under14')::boolean, true));
  return new;
end $$;

create or replace trigger function_signup after insert on auth.users for each row execute function private.on_signup();

-- 계정이 지워지면 로그인 기록에 남아 있는 아이디와 접속 주소도 함께 지웁니다.
create or replace function private.on_goodbye() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if to_regclass('auth.audit_log_entries') is not null then
    delete from auth.audit_log_entries where payload ->> 'actor_id' = old.id::text;
  end if;
  return old;
end $$;

create or replace trigger function_goodbye after delete on auth.users for each row execute function private.on_goodbye();

-- ── 앱에서 부르는 함수 ──
-- 가입 화면에 보여 줄 반 이름과 선생님 이름. 로그인하기 전에도 부를 수 있지만 반 코드를 알아야 합니다.
create or replace function public.find_class(given text) returns table (class_name text, teacher_name text)
language sql stable security definer set search_path = '' as $$
  select c.name, (select m.name from public.members m where m.role = 'teacher' order by m.created_at limit 1)
  from public.classes c where c.code = upper(trim(given))
$$;

drop function if exists public.me(); -- 돌려주는 칸이 달라지면 지우고 다시 만들어야 합니다.
create function public.me() returns table (id uuid, login text, name text, role text, approved boolean, class_name text, units jsonb, done jsonb)
language sql stable security definer set search_path = '' as $$
  select m.id, m.login, m.name, m.role, m.approved, c.name, case when m.approved then c.units end, m.done
  from public.members m left join public.classes c on c.id = m.class_id where m.id = auth.uid()
$$;

-- 학생이 자기 미션에 표시합니다. feel: 0 표시 지우기, 1 쉬웠어요, 2 할 만했어요, 3 어려웠어요, 4 어려웠지만 다시 해냄
create or replace function public.mark(item text, feel int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  mine jsonb;
begin
  select m.done into mine from public.members m where m.id = auth.uid() and m.role = 'student' and m.approved for update;
  if not found then raise exception '승인된 학생만 할 수 있습니다.' using errcode = '42501'; end if;
  if item is null or feel is null or item !~ '^[A-Za-z0-9.-]{1,80}$' or feel not between 0 and 4
    or (feel = 4 and (mine -> item ->> 0) is distinct from '3')
    or (feel > 0 and mine -> item is null and (select count(*) from jsonb_object_keys(mine)) >= 1000)
  then raise exception '표시할 수 없는 미션입니다.'; end if;
  update public.members m set done = case
    when feel = 0 then mine - item
    when feel = 4 then mine || jsonb_build_object(item, jsonb_build_array(3, mine -> item -> 1, now()))
    else mine || jsonb_build_object(item, jsonb_build_array(feel, coalesce(mine -> item -> 1, to_jsonb(now())))) end
  where m.id = auth.uid();
end $$;

create or replace function public.leave() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid()
$$;

create or replace function public.remove_member(member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_teacher() then raise exception '선생님만 할 수 있습니다.' using errcode = '42501'; end if;
  delete from auth.users where id = (select m.id from public.members m where m.id = member and m.role = 'student');
end $$;

create or replace function public.reset_password(member uuid, new_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_teacher() then raise exception '선생님만 할 수 있습니다.' using errcode = '42501'; end if;
  if char_length(new_password) < 8 then raise exception '비밀번호는 8자 이상이어야 합니다.'; end if;
  update auth.users set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf', 10)), updated_at = now()
    where id = (select m.id from public.members m where m.id = member and m.role = 'student');
  if not found then raise exception '없는 학생입니다.'; end if;
  delete from auth.sessions where user_id = member; -- 이미 로그인된 기기에서도 나가게 합니다.
end $$;

-- 선생님을 더 등록하거나 비밀번호를 잊었을 때: SQL Editor에서  select private.new_teacher_code();
create or replace function private.new_teacher_code() returns text
language sql volatile set search_path = '' as $$
  insert into private.teacher_codes (code)
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + get_byte(b, i) % 31, 1), '' order by i)
  from extensions.gen_random_bytes(12) b, generate_series(0, 11) i
  returning code
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.find_class(text), public.me(), public.mark(text, int), public.leave(), public.remove_member(uuid), public.reset_password(uuid, text) from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_teacher() to authenticated;
grant execute on function public.find_class(text) to anon, authenticated;
grant execute on function public.me(), public.mark(text, int), public.leave(), public.remove_member(uuid), public.reset_password(uuid, text) to authenticated;

-- ── 결과: 선생님 등록 코드 ──
select coalesce(
  (select code from private.teacher_codes limit 1),
  case when exists (select 1 from public.members where role = 'teacher') then '이미 등록한 선생님이 있습니다.' else private.new_teacher_code() end
) as "선생님 등록 코드";
