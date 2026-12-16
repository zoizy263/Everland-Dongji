# 매직트리 공용 소원 저장소 연결 (Supabase)

방문객의 소원과 오너먼트를 여러 기기·브라우저가 함께 보려면 Supabase 프로젝트가 필요하다. 아래는 사용자가 직접 하는 절차다. 비밀 키는 코드나 GitHub에 넣지 않는다.

연결하기 전에는 매직트리 광장이 **"이 브라우저에만 저장" 모드**로 동작하고 화면에 그렇게 표시한다. 이 모드에서는 방문객끼리 공유되지 않는다.

## 1. 프로젝트 만들기

1. https://supabase.com 에 로그인하고 **New project**를 만든다. 무료 요금제로 충분하다. 지역은 Northeast Asia (Seoul)를 권한다.
2. 데이터베이스 비밀번호는 Supabase 안에서만 쓴다. 이 저장소에 적지 않는다.

## 2. 표와 보안 규칙 만들기

1. 왼쪽 메뉴 **SQL Editor** → **New query**를 연다.
2. 이 저장소의 `supabase/schema.sql` 내용을 모두 붙여 넣고 **Run**을 누른다.
3. 만들어지는 것:
   - `wishes` 표: 소원(60자 이하), 오너먼트 디자인(1–5), 만든 시각, 숨김 여부
   - `wish_reports` 표: 신고 기록
   - 행 수준 보안(RLS): 방문객은 숨기지 않은 소원 **읽기**, 새 소원 **추가**, **신고**만 할 수 있다. 고치기와 지우기는 할 수 없다.
   - 신고가 3건 쌓이면 그 소원은 자동으로 숨겨진다.

## 3. 사이트에 연결하기

1. **Project Settings → API**에서 두 값을 복사한다.
   - Project URL (예: `https://abcd1234.supabase.co`)
   - `anon` `public` 키
2. **`service_role` 키는 절대 쓰지 않는다.** 모든 권한을 가진 비밀 키다.
3. 값을 넣는 곳:
   - 내 컴퓨터: 저장소 루트의 `.env.example`을 `.env`로 복사해 두 값을 채운다. `.env`는 `.gitignore`에 있어 GitHub에 올라가지 않는다.
   - 배포 서비스(Netlify, Vercel, Cloudflare Pages 등): 환경 변수에 `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`를 넣고 다시 빌드한다.
4. `anon` 키는 브라우저에 공개되도록 만든 키다. 페이지 코드에 들어가도 위의 RLS 규칙 밖의 일은 할 수 없다. 그래도 저장소에 직접 적지 않고 빌드 환경 변수로만 넣는다.

## 4. 운영: 부적절한 소원 처리

- 방문객: 소원 보기 창의 **Report this wish**로 신고한다. 3건이면 자동으로 숨겨진다.
- 운영자: **Table Editor → wishes**에서 `hidden = true`이거나 `report_count`가 큰 행을 확인한다.
  - 지우기: 행 삭제. 신고 기록도 함께 지워진다.
  - 잘못 숨겨진 소원 되돌리기: `hidden`을 `false`로 바꾼다.
- 개인정보 보호: 입력 단계에서 전화번호, 이메일, 링크가 든 소원은 막는다. 이름 같은 다른 개인정보는 기계적으로 막을 수 없어서, 공개 안내 문구와 신고로 대응한다.

## 5. 저장하지 않는 것

- 액막이 단계에서 적은 부정적인 감정은 이 저장소로 보내지 않는다. 그 탭의 sessionStorage에만 있다.
- 카메라 영상, 접속 기록, 분석 정보는 보내지 않는다.
- 이 브라우저에는 "내 오너먼트" 표시를 위한 소원 id만 저장한다(localStorage `everland-dongji:my-wishes`). 소원 내용은 저장하지 않는다.

## 6. 남은 한계

- 도배를 막는 속도 제한은 없다. 필요하면 Supabase Edge Function이나 캡차를 더해야 하며, 이는 별도 승인이 필요하다.
- 이 작업 환경에서는 실제 Supabase에 접속할 수 없었다. 같은 규칙을 흉내 낸 가짜 서버(`scripts/verify/mock-supabase.mjs`)로만 검증했다.
