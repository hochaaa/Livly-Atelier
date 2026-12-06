# Livly Atelier — AI 코디네이터

> 내가 가진 옷만으로, AI가 오늘의 코디를 골라 줘요.

리블리 아일랜드 이용자가 **이미 보유한 의상만으로** 원하는 느낌의 코디를 추천받는 서비스입니다.
"귀엽게", "가을 느낌"처럼 원하는 분위기를 말하면 AI가 옷장 안에서 코디 3개를 골라 이유와 함께 보여 주고,
마음에 드는 코디는 바로 갈아입거나 저장해 둘 수 있습니다. ENSAPIA 해커톤 제출작입니다.

**데모: https://livly-atelier.vercel.app** (아이디·비밀번호로 가입하면 아이템 35개가 담긴 옷장이 바로 지급됩니다)

![Livly Atelier](public/og.png)

## 해결하려는 문제

리블리 아일랜드에서는 보유 의상이 한정돼 있어도 원하는 느낌의 코디를 찾으려면 아이템을 하나씩 직접 입혀 보며 조합해야 합니다.
Livly Atelier는 이 "직접 조합하는 수고"를 줄이는 것을 목표로, 보유 아이템 안에서만 바로 적용할 수 있는 코디를 제안합니다.

## 주요 기능

- **AI 코디 추천**: 키워드 칩(귀여운·빈티지·캐주얼·포인트 아이템·가을 느낌)이나 직접 쓴 문장으로 요청 → 코디 3개를 좌우로 넘겨 보기
- **추천 이유**: 코디마다 1~2문장의 짧은 이유. 요청한 색·스타일 아이템이 부족하면 이유를 먼저 알리고 분위기나 인접 색을 살린 대안을 추천
- **아바타 착용 합성**: 게임과 같은 레이어 순서로 착용 모습을 합성. 숨쉬기·흔들림·눈 깜빡임으로 살짝 움직임
- **이 코디로 적용 / 저장**: 고른 코디로 바로 갈아입거나, 이름을 붙여 저장한 코디 목록에 보관 후 언제든 "바로 착용"
- **다시 추천**: 이미 본 조합은 빼고 새로 추천. 만들 수 있는 조합을 모두 보면 안내
- **옷장에서 직접 갈아입기**: 누르면 입고 다시 누르면 벗기. 같은 종류는 교체, 원피스↔상·하의 자동 대체, 되돌리기
- **작은 미리보기**: 옷장을 스크롤하면 따라오는 미리보기 (끌어서 위치 이동)

## 서비스 플로우

![서비스 플로우](docs/flow.jpg)

## AI 추천 구조

AI가 맡는 일과 코드가 보장하는 일을 나눴습니다. 규칙은 AI에게 지시하는 데서 끝내지 않고 응답을 받은 뒤 코드로 다시 검증합니다.

```
요청(칩·문장)
 → [코드] 키워드 추출, 보유 아이템으로 가능한지 판단 (full / partial / none), 보유 아이템이 60개를 넘으면 후보 사전 필터링
 → [AI]   후보 코디 최대 5개 생성, 색상·스타일·요청 적합도·실루엣 4개 항목 1~10점 채점, 추천 이유 작성 (OpenAI Structured Outputs)
 → [코드] 보유 여부·슬롯·원피스/상하의 규칙·중복·포인트 규칙 검증 → 부족하면 1회 재요청
          요청 강조 유형(색상/스타일/균형)별 가중치로 점수 계산 → 요청 반영도 우선 + 메인 의상이 겹치지 않게 3개 선정
 → 추천 3개 + 아바타 합성
```

- 응답 시간: 서버 마감 19초(재요청은 8초 이상 남았을 때만), 화면 기준 20초. 넘으면 다시 시도 안내
- 다시 추천: 지금까지 보여 준 메인 조합(원피스 또는 상의+하의)을 제외 목록으로 누적

## 추천 품질 점검

`npm run eval`로 앱과 같은 추천 코드를 요청 17종 × 2회 실행하고, 자동 점검과 사람 평가를 함께 했습니다.

- **판정 기준** (이용자가 추천을 받은 뒤 할 행동 기준)
  - 좋음: 요청한 느낌이 메인 의상에서 바로 느껴지고 전체가 어울려 **그대로 적용**할 수 있음
  - 보통: 메인 의상은 맞지만 일부 아이템만 **바꾸면 되는** 수준
  - 별로: 요청과 어긋나 **처음부터 다시** 조합해야 함
- **1차 결과**: 120개 코디 중 좋음 104개(87%), 보통 9개, 별로 7개
- **수정**: 가을 색 기준, 다중 키워드 동시 충족, 요청 반영 우선 선정, 보조 색으로만 있는 색상 처리, 추천 이유와 아이템 불일치 검증 등
- **2차 결과**: 1차에서 보통·별로가 나온 유형이 재발하지 않음. 평균 응답 시간 9.6초
- **자동 점검 항목**: 응답 시간, 후보 수, 충족 수준, 규칙 위반 탈락, 메인 의상 다양성, 요청 반영, 이유 길이, 코디에 없는 아이템 언급, 합성 가능 여부, 다시 추천 중복

## 기술 스택

| 구분 | 사용 기술 |
|---|---|
| 프론트엔드 | React 19, TypeScript, Vite, React Router |
| 인증·DB | Supabase Auth, PostgreSQL (RLS) |
| 이미지 | Supabase Storage (착용 레이어), 정적 파일 (썸네일) |
| 서버 | Vercel 서버리스 함수 `api/recommend.ts` |
| AI | OpenAI API (`gpt-4.1-mini`, Structured Outputs) |
| 테스트 | Vitest (단위 테스트 44개) |

## 폴더 구조

```
api/recommend.ts          Vercel 함수 (POST 추천, GET 예열)
api/_lib/handler.ts       추천 처리 흐름, 마감 시간·재요청 관리
api/_lib/engine.ts        충족 수준, 조합 소진, 사전 필터링, 검증, 가중치, 다양성·요청 반영 선정
api/_lib/keywords.ts      키워드 칩·자연어 사전 (색상 계열, 스타일 태그)
api/_lib/llm.ts           프롬프트, 응답 스키마, OpenAI 호출
shared/catalog.ts         아이템 35개 메타데이터와 색상 계열 (단일 원본)
shared/avatar.ts          레이어 순서·조합 전용 레이어·합성 규칙
shared/outfit.ts          코디 데이터 처리, 옷장 갈아입기 규칙
src/                      화면 (로그인, 홈·옷장, 추천 입력·로딩·결과, 저장한 코디)
supabase/schema.sql       DB 스키마 + 시드 + RLS (scripts/generate-sql.ts로 생성)
scripts/                  품질 점검, 레이어 업로드·정리, SQL 생성
assets/wearable_v1/       착용 레이어 원본 (512×800 캔버스)
public/items/             아이템 썸네일
tests/                    단위 테스트
docs/                     서비스 플로우 이미지
```

## 로컬에서 실행하기

### 1. Supabase 준비 (한 번만)

1. Supabase **SQL Editor**에서 `supabase/schema.sql` 전체를 실행합니다. (테이블, RLS, 아이템 시드, 가입 시 옷장 지급 트리거. 여러 번 실행해도 안전)
2. **Authentication → Sign In / Providers → Email**에서 **Confirm email을 끕니다.** 앱은 아이디·비밀번호로 가입하고, 아이디를 메일이 가지 않는 내부 주소(`아이디@users.livly-atelier.invalid`)로 바꿔 Supabase Auth에 저장하기 때문입니다.
3. **Authentication → URL Configuration**에 배포 주소와 `http://localhost:5173/**`를 등록합니다.

### 2. 환경 변수 (`.env.local`, `.env.example` 참고)

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=...
OPENAI_API_KEY=sk-...           # 서버(/api)에서만 사용. VITE_ 접두사 금지
OPENAI_MODEL=gpt-4.1-mini       # 선택
SUPABASE_SERVICE_ROLE_KEY=...   # 레이어 업로드 스크립트 전용. 배포 환경에는 넣지 않음
```

### 3. 착용 레이어 업로드 (한 번만)

```bash
npm run upload:wearables   # wearables 버킷 생성, 레이어 업로드, items.layer_url·layer_order 연결
```

### 4. 실행

```bash
npm install
npm run dev      # http://localhost:5173 (/api/recommend도 함께 동작)
npm test         # 단위 테스트
npm run build    # 타입 검사 + 빌드
npm run eval     # 추천 품질 점검 (OpenAI 호출 비용 발생, 결과는 eval-results/)
```

## 배포 (Vercel)

1. `npx vercel link`로 프로젝트 연결 (또는 GitHub 저장소 Import)
2. Vercel **Settings → Environment Variables**에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `OPENAI_API_KEY`, (선택) `OPENAI_MODEL` 등록
3. `npx vercel --prod`. `vercel.json`이 SPA 라우팅과 함수 실행 시간(최대 30초)을 설정합니다.

## 계획 대비 변경 사항

- 서버 로직: Supabase Edge Function → Vercel 함수
- 응답 시간: 화면 기준 10초 → 20초 (실제 AI 응답 시간 반영)
- 아이템: 36개 → 35개 (착용하면 아바타 자체가 바뀌는 흔들목마 의상 삭제)
- 아바타 합성: 계획의 1안(레이어 합성) 채택. 레이어가 없는 경우를 대비해 썸네일 격자로 자동 대체
- 뽑기 유도 플로우(선택 기능): 구현하지 않고 확장 계획으로 남김

## 에셋 안내

아이템 썸네일과 착용 레이어는 리블리 아일랜드 화면을 캡처해 만든 것으로, 저작권은 원저작자에게 있으며 해커톤 시연 목적으로만 사용합니다.
