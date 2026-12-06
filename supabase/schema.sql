-- ============================================================
-- Livly Atelier — Supabase 스키마 + 시드 (문서 4장, 6-7)
-- Supabase 대시보드 > SQL Editor에 전체를 붙여 넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다(idempotent).
-- 이 파일은 scripts/generate-sql.ts로 생성됩니다. 직접 고치지 말고 shared/catalog.ts를 고친 뒤 다시 생성하세요.
-- ============================================================

-- 1. 아이템 메타데이터 ------------------------------------------------
create table if not exists public.items (
  id text primary key,
  name text not null,
  category text not null check (category in ('onepiece','top','bottom','shoes','head','right_hand','body')),
  colors text[] not null,
  color_families text[] not null,
  tags text[] not null,
  image_url text,
  layer_url text,
  layer_order int not null default 0,
  recommendable boolean not null default true,
  sort_order int not null default 0
);

-- 이미 만들어진 테이블에도 컬럼 추가 (착용 시 아바타가 바뀌는 의상 등은 false → AI 추천에서 제외)
alter table public.items add column if not exists recommendable boolean not null default true;

insert into public.items (id, name, category, colors, color_families, tags, layer_order, recommendable, sort_order) values
  ('D01', '고딕 버클 롱코트 의상', 'onepiece', array['블랙', '버건디', '다크 그레이']::text[], array['achromatic', 'red']::text[], array['고딕', '클래식', '다크', '판타지']::text[], 40, true, 1),
  ('D03', '오렌지 캐릭터 슈트', 'onepiece', array['오렌지', '아이보리']::text[], array['yellow_orange', 'neutral_brown']::text[], array['귀여운', '유니크', '장난스러운', '코스튬']::text[], 40, true, 2),
  ('D04', '빅 버튼 크림 원피스', 'onepiece', array['아이보리', '베이지', '브라운']::text[], array['neutral_brown']::text[], array['귀여운', '내추럴', '빈티지', '러블리']::text[], 40, true, 3),
  ('D05', '초록 나뭇잎 의상', 'onepiece', array['라임', '그린']::text[], array['green']::text[], array['내추럴', '유니크', '장난스러운', '코스튬']::text[], 40, true, 4),
  ('D06', '레드 리본 블랙 원피스', 'onepiece', array['블랙', '화이트', '레드']::text[], array['achromatic', 'red']::text[], array['클래식', '프레피', '단정한', '러블리']::text[], 40, true, 5),
  ('D07', '나비넥타이 멜빵 의상', 'onepiece', array['아이보리', '브라운', '옐로우']::text[], array['neutral_brown', 'yellow_orange']::text[], array['빈티지', '클래식', '귀여운', '단정한']::text[], 40, true, 6),
  ('T01', '투 버튼 배색 벌룬 상의', 'top', array['차콜', '아이보리']::text[], array['achromatic', 'neutral_brown']::text[], array['미니멀', '모던', '유니크', '귀여운']::text[], 30, true, 7),
  ('T02', '빅 칼라 퍼프 슬리브 블라우스', 'top', array['모브 그레이', '아이보리']::text[], array['pink_purple', 'neutral_brown']::text[], array['빈티지', '클래식', '러블리', '우아한']::text[], 30, true, 8),
  ('T03', '아이보리 스트라이프 니트', 'top', array['아이보리', '차콜']::text[], array['neutral_brown', 'achromatic']::text[], array['캐주얼', '미니멀', '내추럴', '데일리']::text[], 30, true, 9),
  ('T04', '무지개 프린팅 반팔 티셔츠', 'top', array['아이보리', '옐로우', '그린', '오렌지']::text[], array['neutral_brown', 'yellow_orange', 'green']::text[], array['캐주얼', '귀여운', '경쾌한', '데일리']::text[], 30, true, 10),
  ('T05', '레드 패치 터틀넥 니트', 'top', array['레드', '머스터드']::text[], array['red', 'yellow_orange']::text[], array['빈티지', '캐주얼', '따뜻한', '포인트']::text[], 30, true, 11),
  ('T06', '네이비 LRL 래글런 티셔츠', 'top', array['네이비', '화이트', '골드']::text[], array['blue', 'achromatic', 'yellow_orange']::text[], array['캐주얼', '스포티', '레트로', '데일리']::text[], 30, true, 12),
  ('T07', '블랙 LRL 로고 스웨트셔츠', 'top', array['블랙', '골드']::text[], array['achromatic', 'yellow_orange']::text[], array['캐주얼', '스포티', '스트릿', '데일리']::text[], 30, true, 13),
  ('B01', '버튼 아이보리 플레어 스커트', 'bottom', array['아이보리', '브라운']::text[], array['neutral_brown']::text[], array['내추럴', '빈티지', '러블리', '귀여운']::text[], 40, true, 14),
  ('B02', '레드 라인 미니스커트', 'bottom', array['레드', '아이보리']::text[], array['red', 'neutral_brown']::text[], array['프레피', '레트로', '귀여운', '경쾌한']::text[], 40, true, 15),
  ('B03', '옐로우 체크 쇼츠', 'bottom', array['옐로우', '베이지']::text[], array['yellow_orange', 'neutral_brown']::text[], array['빈티지', '캐주얼', '귀여운', '경쾌한']::text[], 40, true, 16),
  ('B04', '그린 버튼 쇼츠', 'bottom', array['세이지 그린', '브라운']::text[], array['green', 'neutral_brown']::text[], array['내추럴', '빈티지', '캐주얼', '데일리']::text[], 40, true, 17),
  ('B05', '그레이 버튼 멜빵 스커트', 'bottom', array['그레이', '차콜']::text[], array['achromatic']::text[], array['미니멀', '클래식', '프레피', '단정한']::text[], 40, true, 18),
  ('B06', '데님 멜빵바지', 'bottom', array['워시드 블루']::text[], array['blue']::text[], array['캐주얼', '빈티지', '귀여운', '데일리']::text[], 40, true, 19),
  ('B07', '옐로우 라인 트랙 쇼츠', 'bottom', array['블랙', '옐로우']::text[], array['achromatic', 'yellow_orange']::text[], array['스포티', '캐주얼', '스트릿', '경쾌한']::text[], 40, true, 20),
  ('B08', '옐로우 라인 트랙 팬츠', 'bottom', array['블랙', '옐로우']::text[], array['achromatic', 'yellow_orange']::text[], array['스포티', '캐주얼', '스트릿', '데일리']::text[], 40, true, 21),
  ('S01', '브라운 레이스업 부츠', 'shoes', array['브라운', '베이지']::text[], array['neutral_brown']::text[], array['빈티지', '클래식', '내추럴', '따뜻한']::text[], 20, true, 22),
  ('S02', '프릴 양말 메리제인 슈즈', 'shoes', array['블랙', '아이보리']::text[], array['achromatic', 'neutral_brown']::text[], array['클래식', '프레피', '러블리', '단정한']::text[], 20, true, 23),
  ('S03', '블랙 레이스업 스니커즈', 'shoes', array['블랙', '화이트']::text[], array['achromatic']::text[], array['캐주얼', '스포티', '스트릿', '데일리']::text[], 20, true, 24),
  ('H01', '골드 나선형 꽃 머리장식', 'head', array['골드', '옐로우', '화이트']::text[], array['yellow_orange', 'achromatic']::text[], array['판타지', '유니크', '화려한', '포인트']::text[], 70, true, 25),
  ('H02', '시스루 브라운 빅 리본', 'head', array['더스티 브라운', '모브']::text[], array['neutral_brown', 'pink_purple']::text[], array['빈티지', '클래식', '판타지', '러블리', '우아한']::text[], 70, true, 26),
  ('H03', '앤티크 오너먼트 머리장식', 'head', array['네이비', '베이지', '더스티 핑크']::text[], array['blue', 'neutral_brown', 'pink_purple']::text[], array['빈티지', '판타지', '우아한', '유니크']::text[], 70, true, 27),
  ('H04', '무당벌레 머리장식', 'head', array['레드', '블랙']::text[], array['red', 'achromatic']::text[], array['귀여운', '내추럴', '장난스러운', '포인트']::text[], 70, true, 28),
  ('H05', '그린 리본 밀짚모자', 'head', array['베이지', '옐로우', '그린']::text[], array['neutral_brown', 'yellow_orange', 'green']::text[], array['내추럴', '빈티지', '캐주얼', '청량한']::text[], 70, true, 29),
  ('H06', '초록 나뭇잎 머리장식', 'head', array['라임', '그린']::text[], array['green']::text[], array['내추럴', '귀여운', '유니크', '장난스러운', '코스튬']::text[], 70, true, 30),
  ('R01', '스트랩 앤티크 북', 'right_hand', array['브라운', '베이지', '올리브']::text[], array['neutral_brown', 'green']::text[], array['빈티지', '클래식', '판타지', '지적인']::text[], 60, true, 31),
  ('R02', '브라운 비즈 스트랩 미니백', 'right_hand', array['아이보리', '브라운', '더스티 핑크']::text[], array['neutral_brown', 'pink_purple']::text[], array['클래식', '러블리', '귀여운', '단정한']::text[], 60, true, 32),
  ('R03', '빅 실버 안전핀', 'right_hand', array['실버', '그레이']::text[], array['achromatic']::text[], array['스트릿', '펑크', '유니크', '장난스러운', '포인트']::text[], 60, true, 33),
  ('A01', '사과 크로스백', 'body', array['레드', '브라운', '그린']::text[], array['red', 'neutral_brown', 'green']::text[], array['귀여운', '캐주얼', '장난스러운', '포인트']::text[], 50, true, 34),
  ('A02', '오렌지 캐릭터 꼬리 장식', 'body', array['오렌지']::text[], array['yellow_orange']::text[], array['귀여운', '유니크', '장난스러운', '코스튬']::text[], 5, true, 35)
on conflict (id) do update set
  name = excluded.name,
  category = excluded.category,
  colors = excluded.colors,
  color_families = excluded.color_families,
  tags = excluded.tags,
  layer_order = excluded.layer_order,
  recommendable = excluded.recommendable,
  sort_order = excluded.sort_order;

-- 2. 사용자별 보유 아이템 / 저장한 코디 / 현재 착용 코디 -------------------
create table if not exists public.user_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null references public.items(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create table if not exists public.saved_outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  items jsonb not null,
  item_key text not null,
  reason text,
  scores jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, item_key)
);

create table if not exists public.current_outfits (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  items jsonb not null,
  updated_at timestamptz not null default now()
);

-- 3. 테이블 접근 권한 --------------------------------------------------------
-- 최근 Supabase 프로젝트는 SQL로 만든 테이블에 권한을 자동으로 주지 않으므로 명시적으로 부여한다.
-- (어떤 행을 볼 수 있는지는 아래 RLS가 제한한다)
grant usage on schema public to anon, authenticated;
grant select on public.items to authenticated;
grant select on public.user_items to authenticated;
grant select, insert, delete on public.saved_outfits to authenticated;
grant update (title) on public.saved_outfits to authenticated; -- 코디 이름 변경만 허용
grant select, insert, update on public.current_outfits to authenticated;

-- 4. RLS: 사용자는 자기 데이터만 조회·수정 -----------------------------------
alter table public.items enable row level security;
alter table public.user_items enable row level security;
alter table public.saved_outfits enable row level security;
alter table public.current_outfits enable row level security;

drop policy if exists "items: read" on public.items;
create policy "items: read" on public.items for select to authenticated using (true);

drop policy if exists "user_items: read own" on public.user_items;
create policy "user_items: read own" on public.user_items for select to authenticated using (auth.uid() = user_id);

drop policy if exists "saved: read own" on public.saved_outfits;
drop policy if exists "saved: insert own" on public.saved_outfits;
drop policy if exists "saved: delete own" on public.saved_outfits;
drop policy if exists "saved: update own" on public.saved_outfits;
create policy "saved: read own" on public.saved_outfits for select to authenticated using (auth.uid() = user_id);
create policy "saved: insert own" on public.saved_outfits for insert to authenticated with check (auth.uid() = user_id);
create policy "saved: delete own" on public.saved_outfits for delete to authenticated using (auth.uid() = user_id);
create policy "saved: update own" on public.saved_outfits for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "current: read own" on public.current_outfits;
drop policy if exists "current: insert own" on public.current_outfits;
drop policy if exists "current: update own" on public.current_outfits;
create policy "current: read own" on public.current_outfits for select to authenticated using (auth.uid() = user_id);
create policy "current: insert own" on public.current_outfits for insert to authenticated with check (auth.uid() = user_id);
create policy "current: update own" on public.current_outfits for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 5. 옷장 지급 (가입 시 보유 아이템 36개) ------------------------------------
-- 이전 버전의 시연용 옷장 전환 함수 정리
drop function if exists public.reset_wardrobe(text);
drop function if exists public.grant_wardrobe(uuid, text);

create or replace function public.grant_wardrobe(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_items (user_id, item_id)
    select p_user, id from public.items
    on conflict do nothing;
  insert into public.current_outfits (user_id, items)
    values (p_user, '{"onepiece":"D07","top":null,"bottom":null,"shoes":"S01","head":null,"right_hand":null,"body":null}'::jsonb)
    on conflict (user_id) do nothing;
end;
$$;

revoke all on function public.grant_wardrobe(uuid) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.grant_wardrobe(new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 6. 서비스에서 뺀 아이템 정리 (D02) ------------------------------
-- 지금 입은 코디에서는 그 슬롯만 비우고, 그 아이템이 들어간 저장 코디는 삭제, 마지막으로 아이템 자체를 삭제(보유 목록은 자동 삭제)
update public.current_outfits c
set items = (
      select jsonb_object_agg(e.key, case when e.value #>> '{}' = any(array['D02']::text[]) then 'null'::jsonb else e.value end)
      from jsonb_each(c.items) as e
    ),
    updated_at = now()
where exists (select 1 from jsonb_each_text(c.items) t where t.value = any(array['D02']::text[]));

delete from public.saved_outfits s
where exists (select 1 from jsonb_each_text(s.items) t where t.value = any(array['D02']::text[]));

delete from public.items where id = any(array['D02']::text[]);

-- 7. 이미 가입한 계정에도 보유 아이템 전체 지급 (빠진 아이템만 채움) ----------------
select public.grant_wardrobe(u.id) from auth.users u;
