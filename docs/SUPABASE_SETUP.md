# 매직트리 공용 소원 저장소 연결하기 (Supabase, 처음 하는 사람용)

방문객이 건 소원과 오너먼트를 **새로고침, 브라우저 재시작, 다른 기기에서도 그대로 보이게** 하려면 Supabase 프로젝트를 하나 만들어 사이트와 연결해야 한다. 아래 순서대로 하면 된다. 30분 정도 걸린다.

> 연결하기 전에는 매직트리가 **"이 브라우저에만 저장" 모드**로 동작하고 화면에도 그렇게 표시된다. 이 모드에서는 다른 방문객과 공유되지 않는다. 최종 제출용으로는 반드시 아래 연결을 마쳐야 한다.

준비물: 이메일 또는 GitHub 계정, 이 저장소, 사이트를 배포한 서비스(Netlify, Vercel, Cloudflare Pages 등)의 관리 화면.

---

## 1단계. Supabase 프로젝트 만들기

1. https://supabase.com 에 접속해 **Start your project** → GitHub 또는 이메일로 가입한다.
2. **New project**를 누른다.
   - Organization: 처음이면 자동으로 하나 만들어진다.
   - Project name: 예) `everland-dongji`
   - Database Password: **Generate a password**를 눌러 만든 뒤 개인 메모장 같은 안전한 곳에 적어 둔다. 이 비밀번호는 사이트에 쓰지 않는다. 이 저장소나 채팅에도 적지 않는다.
   - Region: **Northeast Asia (Seoul)**
   - 요금제: Free로 충분하다.
3. **Create new project**를 누르고 1–2분 기다린다. 대시보드가 열리면 끝이다.

## 2단계. 표와 보안 규칙 만들기 (SQL 한 번 실행)

1. 왼쪽 메뉴에서 **SQL Editor**를 누른다. 아이콘은 `>_` 모양이다.
2. **New query**(또는 `+`)를 누른다.
3. 이 저장소의 **`supabase/schema.sql`** 파일을 열어 내용을 **처음부터 끝까지 모두** 복사한다.
   - GitHub에서 열면 파일 위의 **Copy raw file** 버튼으로 한 번에 복사할 수 있다.
4. SQL Editor에 붙여 넣고 오른쪽 아래 **Run**을 누른다(또는 Ctrl/Cmd + Enter).
5. 아래쪽에 `Success. No rows returned`가 나오면 성공이다.
   - "destructive operation" 경고 창이 나오면 **Run this query**를 눌러도 된다. 이 파일은 기존 소원을 지우지 않는다. 정책과 트리거를 다시 만드는 `drop ... if exists` 문 때문에 나오는 경고다.
6. 확인: 왼쪽 **Table Editor**에 `wishes`, `wish_reports`, `tree_anchors` 표 세 개가 보여야 한다. `tree_anchors`에는 60행이 있어야 한다.

이 SQL이 만드는 것:

| 이름 | 역할 |
|---|---|
| `wishes` | 소원(60자 이하), 오너먼트 디자인(1–5), 만든 시각, 자리 번호(`slot`), 나무 기준 좌표(`pos_x/y/z`), 숨김 여부, 신고 수 |
| `tree_anchors` | V6 나무의 잎 덩어리 아래쪽에서 고른 매다는 점 60개 |
| `place_wish` 트리거 | 새 소원마다 다음 번호를 주고 그 번호의 매다는 점을 좌표로 저장한다. 방문객은 자리를 정할 수 없다. 61번째 소원부터는 "나무 2" 화면의 같은 자리에 걸린다 |
| 행 수준 보안(RLS) | 방문객은 숨기지 않은 소원 **읽기**, 새 소원 **추가**, **신고**만 할 수 있다. 고치기와 지우기는 할 수 없다 |
| 신고 트리거 | 신고가 3건 쌓이면 그 소원을 자동으로 숨긴다 |

- **여러 번 실행해도 안전하다.** 2차 버전 표가 이미 있으면 빠진 열만 더하고, 기존 소원에 만든 순서대로 자리를 준다.
- 중복 저장 방지: 브라우저가 소원마다 고유 id를 만들어 보낸다. 저장 버튼을 여러 번 누르거나 실패 후 다시 시도해도 같은 id라서 한 번만 저장된다.

## 3단계. 사이트에 넣을 두 값 복사하기

1. 왼쪽 아래 톱니바퀴 **Project Settings**를 누른다.
2. **Project URL** 복사
   - **Data API** 메뉴(화면에 따라 **API**)에 있는 `https://영문자.supabase.co` 형태의 주소다.
   - 대시보드 위쪽 **Connect** 버튼 창에도 나온다.
3. **공개용(anon / publishable) 키** 복사: **API Keys** 메뉴에서 아래 둘 중 하나를 복사한다.
   - **Publishable key**: `sb_publishable_`로 시작한다.
   - **Legacy API Keys** 탭의 **anon public** 키: `eyJ`로 시작하는 긴 문자열이다.
   - 이 사이트는 두 형식을 모두 지원한다.
4. ⚠️ **절대 복사하지 말 것**
   - `service_role` 키
   - `sb_secret_`로 시작하는 Secret key
   - 데이터베이스 비밀번호

   모든 권한을 가진 비밀 값이다. 사이트, GitHub, 채팅 어디에도 넣지 않는다.

공개용 키는 원래 브라우저에 공개되도록 만든 키다. 이 키로는 2단계의 RLS 규칙이 허락한 일(읽기, 추가, 신고)만 할 수 있다.

## 4단계. 사이트에 값 넣고 다시 빌드하기

변수 이름은 정확히 아래 두 개다.

| 변수 이름 | 넣을 값 |
|---|---|
| `PUBLIC_SUPABASE_URL` | 3단계의 Project URL |
| `PUBLIC_SUPABASE_ANON_KEY` | 3단계의 공개용 키(publishable 또는 anon) |

### 배포 사이트

배포 서비스 관리 화면에서 환경 변수를 추가하고 **다시 배포**한다. Astro는 빌드할 때 값을 페이지에 넣으므로, 값을 넣은 뒤 반드시 다시 빌드해야 한다.

- **Netlify**: Site configuration → Environment variables → Add a variable → Deploys → Trigger deploy
- **Vercel**: Project → Settings → Environment Variables → Deployments → Redeploy
- **Cloudflare Pages**: Settings → Variables and Secrets → Add → Deployments → Retry deployment

### 내 컴퓨터에서 확인할 때

1. 저장소 루트의 `.env.example`을 복사해 이름을 `.env`로 바꾼다.
2. 두 값을 채운다.

   ```
   PUBLIC_SUPABASE_URL=https://abcd1234.supabase.co
   PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
   ```

3. `npm run dev`(개발) 또는 `npm run build`(배포용)를 다시 실행한다.

`.env`는 `.gitignore`에 있어 GitHub에 올라가지 않는다. 커밋하기 전에 `git status`에 `.env`가 보이지 않는지 확인한다.

## 5단계. 연결되었는지 확인하기 (기기 두 대)

1. 사이트의 매직트리 단계(5/6)로 간다. "이 브라우저에만 저장됩니다"라는 안내가 **보이지 않으면** 연결된 것이다.
2. 휴대폰 A에서 소원을 적고 **Hang the ornament**를 누른다. 다음을 확인한다.
   - "Saved. Your ornament now hangs on the shared Magic Tree. / 저장되었습니다…"가 나온다.
   - 매직트리 광장에서 내 오너먼트가 빛난다.
3. Supabase **Table Editor → wishes**를 새로 고친다. 방금 소원이 한 줄 생기고 `slot`과 `pos_x/y/z`가 채워져 있어야 한다.
4. 다른 기기 B(또는 다른 브라우저)에서 `/magic-tree/`를 연다. A의 오너먼트가 **같은 자리**에 보여야 한다.
5. A를 새로고침하거나 브라우저를 껐다 켜도 오너먼트가 그대로 있어야 한다.
6. B에서도 소원을 걸면 A의 오너먼트는 그대로 있고, 새 오너먼트는 **다른 자리**에 생겨야 한다.
   - 이미 열려 있는 화면에는 30초 안에 나타난다.

## 6단계. 운영: 부적절한 소원 처리

- 방문객은 소원 보기 창의 **Report this wish** 버튼으로 신고한다. 3건이 모이면 자동으로 숨겨진다.
- 운영자는 **Table Editor → wishes**에서 처리한다.
  - `hidden`이 `true`이거나 `report_count`가 큰 행을 먼저 본다.
  - **숨기기**: `hidden` 칸을 `true`로 바꾸고 Save를 누른다.
  - **되돌리기**: 잘못 숨겨진 소원은 `false`로 바꾼다.
  - **완전히 지우기**: 행 왼쪽 체크 → Delete. 신고 기록도 함께 지워진다. 그 자리는 빈 채로 남고, 다른 오너먼트는 움직이지 않는다.
- 개인정보
  - 입력 단계에서 전화번호, 이메일, 링크가 든 소원은 막는다.
  - 이름 같은 다른 개인정보는 기계적으로 막을 수 없다. 소원 입력란 아래의 공개 안내와 신고로 대응한다.
- 삭제 요청: 방문객이 자기 소원을 지워 달라고 하면 소원 문구로 `wishes`에서 찾아 지운다.

## 7단계. 문제가 생겼을 때

| 증상 | 확인할 것 |
|---|---|
| 계속 "이 브라우저에만 저장" 안내가 나온다 | 환경 변수 이름 철자(`PUBLIC_` 포함), 값을 넣은 뒤 **다시 배포**했는지 |
| "공용 매직트리에 소원을 저장하지 못했습니다" | 2단계 SQL을 실행했는지, URL 끝에 `/rest/v1` 같은 경로를 붙이지 않았는지(주소만), 키를 잘못 복사하지 않았는지 |
| 401 / `Invalid API key` | service_role이 아니라 **공개용 키**인지, 키 앞뒤에 공백이 없는지 |
| 소원이 표에 생기는데 화면에 안 보인다 | 그 행의 `hidden`이 `true`인지 |
| 무료 프로젝트가 일시 중지됐다 | Supabase 무료 프로젝트는 오래 쓰지 않으면 멈춘다. 대시보드에서 **Restore project**를 누른다 |

## 저장하지 않는 것

- 액막이 단계에서 적은 부정적인 감정은 이 저장소로 보내지 않는다.
  - 그 탭의 sessionStorage에만 있고, 3D 의식을 마치거나 "다시 체험하기"를 누르거나 탭을 닫으면 지워진다.
- 카메라 영상, 접속 기록, 분석 정보는 보내지 않는다.
- 브라우저에는 "내 오너먼트" 표시를 위한 소원 id만 저장한다(localStorage `everland-dongji:my-wishes`). 소원 내용은 저장하지 않는다.

## 남은 한계

- 도배를 막는 속도 제한은 없다. 필요하면 캡차나 Supabase Edge Function을 더해야 하며, 별도 승인이 필요하다.
- **이 작업 환경에서는 실제 Supabase에 접속할 수 없었다.**
  - 같은 규칙(자리 번호, 좌표, 중복 409, 공개 열, 신고 숨김)을 흉내 낸 가짜 서버 `scripts/verify/mock-supabase.mjs`로만 검증했다.
  - `schema.sql`도 실제 PostgreSQL에서 실행해 보지 못했다.
  - 5단계 확인을 꼭 직접 해 보고, 오류가 나면 화면의 문구와 Supabase의 오류 메시지를 알려 주면 된다.
