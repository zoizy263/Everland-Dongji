-- 에버랜드 동지의 밤 · 매직트리 공용 소원 저장소
-- Supabase 대시보드 → SQL Editor → New query에 이 파일 전체를 붙여 넣고 Run을 한 번 누른다.
-- 여러 번 실행해도 안전하다(이미 있는 표와 소원은 지우지 않고, 빠진 열·정책만 더한다).
--
-- 방문객(anon 키)이 할 수 있는 일: 숨기지 않은 소원 읽기, 새 소원 더하기, 신고하기. 고치기·지우기는 할 수 없다.
-- 오너먼트 자리(slot, pos_x/y/z)는 방문객이 정하지 않는다. 서버가 순서대로 정해 저장하므로
-- 새로고침, 재접속, 다른 기기에서도 같은 자리에 걸리고 다른 방문객의 오너먼트를 덮어쓰지 않는다.
-- 삭제와 숨김 해제는 운영자가 Table Editor에서 한다(docs/SUPABASE_SETUP.md).

create extension if not exists pgcrypto;

-- 1) 소원 ---------------------------------------------------------------
create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(btrim(text)) between 1 and 60),
  design smallint not null check (design between 1 and 5),
  created_at timestamptz not null default now(),
  hidden boolean not null default false,
  report_count integer not null default 0
);
-- 2차 버전에서 만든 표에도 자리 열을 더한다
alter table public.wishes add column if not exists slot integer;
alter table public.wishes add column if not exists pos_x real;
alter table public.wishes add column if not exists pos_y real;
alter table public.wishes add column if not exists pos_z real;

create table if not exists public.wish_reports (
  id bigint generated always as identity primary key,
  wish_id uuid not null references public.wishes(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 2) 오너먼트를 매다는 자리 ---------------------------------------------
-- V6 나무 잎 덩어리 아래쪽 면의 점(나무 밑동이 원점). 한 화면에 60개, 61번째부터는 다음 화면의 같은 자리.
create table if not exists public.tree_anchors (
  anchor smallint primary key,
  x real not null,
  y real not null,
  z real not null
);
-- anchors:begin (자동 생성: node scripts/tree/make-anchors.mjs)
insert into public.tree_anchors (anchor, x, y, z) values
  (0, -0.45, 9.3, 10.05),
  (1, -0.45, 8.1, 8.25),
  (2, 0.75, 8.4, 8.85),
  (3, 1.05, 9.6, 9.75),
  (4, -1.35, 8.4, 9.15),
  (5, 1.35, 7.5, 7.95),
  (6, -2.55, 8.7, 8.55),
  (7, -2.25, 7.8, 7.05),
  (8, 3.15, 7.8, 8.25),
  (9, 2.85, 7.2, 7.05),
  (10, -3.75, 8.1, 7.35),
  (11, 4.65, 9.6, 8.55),
  (12, -3.45, 7.2, 5.85),
  (13, -4.95, 8.7, 7.65),
  (14, -4.95, 7.8, 6.45),
  (15, 5.25, 8.7, 6.75),
  (16, 6.15, 9.9, 7.05),
  (17, 5.55, 7.8, 5.85),
  (18, -6.15, 7.5, 5.85),
  (19, -7.65, 7.8, 6.15),
  (20, 7.35, 9.6, 5.85),
  (21, 5.55, 7.5, 4.35),
  (22, -6.15, 6.9, 4.35),
  (23, 7.05, 7.8, 4.35),
  (24, -7.65, 7.2, 4.35),
  (25, 7.95, 7.5, 3.45),
  (26, 7.05, 6.9, 2.55),
  (27, -6.45, 6.9, 2.25),
  (28, -8.25, 7.5, 2.85),
  (29, 8.85, 7.8, 2.55),
  (30, -8.25, 7.8, 1.35),
  (31, -9.45, 8.7, 1.35),
  (32, 7.65, 7.2, 1.05),
  (33, 9.75, 8.1, 1.05),
  (34, 6.15, 6.9, 0.15),
  (35, -8.85, 8.4, 0.15),
  (36, -10.35, 9.6, -0.45),
  (37, 9.15, 8.1, -0.45),
  (38, 7.95, 8.1, -1.65),
  (39, -8.85, 9, -1.95),
  (40, 8.25, 8.7, -2.85),
  (41, -7.05, 9.3, -3.45),
  (42, 6.75, 8.4, -3.45),
  (43, -7.95, 9.9, -4.35),
  (44, 7.95, 9, -5.55),
  (45, -6.15, 9, -5.55),
  (46, -7.05, 9.6, -6.45),
  (47, 7.05, 8.1, -6.75),
  (48, -6.15, 9.3, -7.35),
  (49, 5.55, 7.8, -7.05),
  (50, 4.65, 7.5, -6.15),
  (51, -5.85, 10.5, -8.55),
  (52, -4.65, 9.3, -8.25),
  (53, 3.75, 8.7, -8.25),
  (54, -3.15, 9.9, -8.25),
  (55, 3.15, 8.7, -9.45),
  (56, -1.95, 9.3, -8.55),
  (57, 1.95, 8.1, -8.85),
  (58, 1.05, 9, -9.75),
  (59, -0.15, 8.4, -8.25)
on conflict (anchor) do update set x = excluded.x, y = excluded.y, z = excluded.z;
-- anchors:end

-- 3) 자리 정하기: 새 소원마다 다음 번호(slot)를 주고, 그 번호의 매다는 점을 pos_x/y/z에 저장한다
create sequence if not exists public.wish_slot_seq minvalue 0 start 0;

-- 이미 있는 소원(2차 버전)에 만든 순서대로 번호와 자리를 준다
with ordered as (
  select id, (select coalesce(max(slot) + 1, 0) from public.wishes) + row_number() over (order by created_at, id) - 1 as n
  from public.wishes where slot is null
)
update public.wishes w set slot = o.n from ordered o where w.id = o.id;
update public.wishes w
   set pos_x = a.x, pos_y = a.y, pos_z = a.z
  from public.tree_anchors a
 where w.pos_x is null and a.anchor = w.slot % (select count(*) from public.tree_anchors);
select setval('public.wish_slot_seq', coalesce((select max(slot) + 1 from public.wishes), 0), false);

create unique index if not exists wishes_slot_key on public.wishes (slot);
drop index if exists public.wishes_visible_order;
create index wishes_visible_order on public.wishes (slot) where not hidden;

create or replace function public.place_wish() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  total integer;
begin
  -- 같은 소원을 다시 보낸 경우(재시도): 번호를 쓰지 않는다. 이 삽입은 id 중복(409)으로 거절되고 저장된 소원이 그대로 남는다.
  if exists (select 1 from public.wishes where id = new.id) then
    return new;
  end if;
  select count(*) into total from public.tree_anchors;
  new.slot := nextval('public.wish_slot_seq');
  select x, y, z into new.pos_x, new.pos_y, new.pos_z
    from public.tree_anchors where anchor = new.slot % greatest(total, 1);
  new.created_at := now();
  new.hidden := false;
  new.report_count := 0;
  return new;
end $$;

drop trigger if exists on_wish_insert on public.wishes;
create trigger on_wish_insert before insert on public.wishes
  for each row execute function public.place_wish();

-- 4) 행 수준 보안(RLS) ---------------------------------------------------
alter table public.wishes enable row level security;
alter table public.wish_reports enable row level security;
alter table public.tree_anchors enable row level security;

drop policy if exists "read visible wishes" on public.wishes;
create policy "read visible wishes" on public.wishes for select to anon using (not hidden);

drop policy if exists "add wishes" on public.wishes;
create policy "add wishes" on public.wishes for insert to anon
  with check (hidden = false and report_count = 0);

drop policy if exists "add reports" on public.wish_reports;
create policy "add reports" on public.wish_reports for insert to anon with check (true);

-- 방문객이 보낼 수 있는 열을 제한한다.
-- id는 브라우저가 만든 값을 받는다: 저장 버튼을 여러 번 누르거나 다시 시도해도 같은 id라 두 번 저장되지 않는다.
revoke all on public.wishes from anon;
grant select (id, text, design, created_at, slot, pos_x, pos_y, pos_z) on public.wishes to anon;
grant insert (id, text, design) on public.wishes to anon;
revoke all on public.wish_reports from anon;
grant insert (wish_id) on public.wish_reports to anon;
revoke all on public.tree_anchors from anon;
revoke all on sequence public.wish_slot_seq from anon;

-- 5) 신고 3건이면 자동으로 숨긴다 ----------------------------------------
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
