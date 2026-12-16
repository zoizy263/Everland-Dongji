-- 에버랜드 동지의 밤 · 매직트리 공용 소원 저장소 (Supabase SQL Editor에 그대로 붙여 넣어 한 번 실행)
-- 방문객(anon)은 숨기지 않은 소원을 읽고, 새 소원을 더하고, 신고만 할 수 있다. 고치기·지우기는 할 수 없다.
-- 삭제와 숨김 해제는 운영자가 Supabase 대시보드(Table Editor)에서 한다.

create extension if not exists pgcrypto;

create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(btrim(text)) between 1 and 60),
  design smallint not null check (design between 1 and 5),
  created_at timestamptz not null default now(),
  hidden boolean not null default false,
  report_count integer not null default 0
);

create table if not exists public.wish_reports (
  id bigint generated always as identity primary key,
  wish_id uuid not null references public.wishes(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists wishes_visible_order on public.wishes (created_at, id) where not hidden;

alter table public.wishes enable row level security;
alter table public.wish_reports enable row level security;

-- 읽기: 숨기지 않은 소원만
drop policy if exists "read visible wishes" on public.wishes;
create policy "read visible wishes" on public.wishes for select to anon using (not hidden);

-- 쓰기: 새 소원 추가만 (숨김·신고 수는 방문객이 정할 수 없다)
drop policy if exists "add wishes" on public.wishes;
create policy "add wishes" on public.wishes for insert to anon
  with check (hidden = false and report_count = 0);

-- 신고: 추가만, 읽기 불가
drop policy if exists "add reports" on public.wish_reports;
create policy "add reports" on public.wish_reports for insert to anon with check (true);

-- 방문객이 보낼 수 있는 열을 제한한다 (id, created_at, hidden, report_count는 서버가 정한다)
revoke all on public.wishes from anon;
grant select (id, text, design, created_at) on public.wishes to anon;
grant insert (text, design) on public.wishes to anon;
revoke all on public.wish_reports from anon;
grant insert (wish_id) on public.wish_reports to anon;

-- 신고가 3건 쌓이면 자동으로 숨긴다 (운영자가 대시보드에서 확인 후 삭제하거나 hidden을 false로 되돌린다)
create or replace function public.count_wish_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.wishes
     set report_count = report_count + 1,
         hidden = hidden or report_count + 1 >= 3
   where id = new.wish_id;
  return new;
end $$;

drop trigger if exists on_wish_report on public.wish_reports;
create trigger on_wish_report after insert on public.wish_reports
  for each row execute function public.count_wish_report();
