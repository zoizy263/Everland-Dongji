# EVERLAND — 동지의 밤

에버랜드 브랜드 경험을 동지(冬至)를 주제로 재해석한 인터랙티브 웹사이트입니다.
**공식 에버랜드 사이트가 아닌, 대학 수업(브랜디드 콘텐츠) 기말 프로젝트용 학업 목적 프로토타입입니다.**

## 실행 방법

필요 환경: **Node.js 22.23.4 이상** (npm 포함)

```bash
git clone https://github.com/zoizy263/Everland-Dongji.git
cd Everland-Dongji
npm install
npm run dev
```

브라우저에서 http://localhost:4321 을 엽니다. 메인은 좌우로 넘기는 가로 진행입니다(휠, 트랙패드, 스와이프, ←/→ 키). 화면 아래 "Step n / 6"이 진행 단계입니다.

| 단계 | 내용 | 위치 |
|---|---|---|
| 1 | 메인 | `/` |
| 2 | 동지 소개(가장 긴 밤, 새로운 시작) | `/#ch01-intro` |
| 3 | 감정 놓기(지난 한 해의 부정적인 기억) | `/#ch02` |
| 4 | 3D 팥 액막이 안내 → V7 체험 | `/#ch03` → `/experience/` (마치면 5단계로 돌아옴) |
| 5 | 매직트리 소원·오너먼트 | `/#ch05` → V6 광장 `/magic-tree/` |
| 6 | 체험 완료·다시 체험하기 | `/#ch06` |

자세한 동지 풍습(팥, 팥죽, 액막이, 달력, 24절기)은 단계 밖의 별도 페이지 **한국의 동지 풍습** `/traditions/`에 있습니다(햄버거 메뉴). 돌아오면 보던 단계에서 이어집니다.

**방문객 소원 공유**를 켜려면 Supabase 연결이 필요합니다 → `docs/SUPABASE_SETUP.md`. 연결 전에는 소원이 그 브라우저에만 저장되고 화면에 그렇게 표시됩니다.
손 인식은 카메라 권한이 필요하며 `localhost` 또는 HTTPS에서만 동작합니다. 카메라가 없으면 마우스·터치·스페이스 키로 진행합니다.

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 (http://localhost:4321) |
| `npm run build` | 정적 사이트를 `dist/`에 빌드 |
| `npm run preview` | 빌드 결과 미리보기 |
| `npm test` | 체험 모듈(감정·팥·손동작·진행) 단위 테스트 |
| `node scripts/verify/final.mjs` | 3차 최종 검증(정렬·잘림 12개 크기, 흐름, 중복 저장·재시도, 재접속·다른 기기 유지, 오너먼트 자리, 다시 체험하기, 풍습 페이지, 입력 중 잠금) |
| `node scripts/verify/interactions.mjs` | 전체 동작 검증(메뉴, 3D 체험, 매직트리, 신고 등) |
| `node scripts/tree/make-anchors.mjs` | V6 나무의 실제 잎·가지에서 오너먼트 매다는 점 60개를 다시 계산해 `src/magic-tree/anchors.ts`와 `supabase/schema.sql`에 씀(미리보기 서버 필요) |

검증 스크립트는 가짜 Supabase로 돌립니다. 아래 세 명령을 각각 다른 터미널에서 실행한 뒤 위 스크립트를 실행합니다.

```bash
node scripts/verify/mock-supabase.mjs 54321
```

```bash
PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 PUBLIC_SUPABASE_ANON_KEY=test-anon-key npm run build
```

```bash
npm run preview -- --port 4321 --host 127.0.0.1
```

## 배포

배포 서비스의 환경 변수에 `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`를 넣은 뒤(`docs/SUPABASE_SETUP.md`) `npm run build`로 만든 `dist/` 폴더는 정적 파일이라 GitHub Pages, Netlify, Vercel 등 정적 호스팅에 그대로 올릴 수 있습니다. 카메라 사용 때문에 **HTTPS**로 배포해야 합니다. MediaPipe WASM과 모델(약 22MB)이 `dist/mediapipe/`에 함께 들어갑니다.

## 구성

- `src/pages/` — 메인(`/`), 3D 체험(`/experience/`), 매직트리 광장(`/magic-tree/`), 동지 풍습(`/traditions/`), 정보 페이지(`/animals/`, `/attractions/`, `/guide/`, `/directions/`)
- `src/components/` — 헤더, 푸터, 2개 국어 텍스트(`Bi`), 단계 화면(Ch01 메인·소개, Ch02 감정, Ch03Gate 액막이 안내, Ch05 매직트리, Ch06 완료), 풍습(CustomsIntro, Ch04), 정보 페이지 틀
- `src/styles/` — 디자인 토큰과 전역 스타일
- `src/scripts/` — 메뉴 언어 전환, 챕터 진행 스크립트
- `src/v7/main.js` — everland-v7 3D 맵(원본과 같고 연결용으로 3군데만 수정)
- `src/v6/main.js` — 매직트리 V6 3D 광장(원본은 `magic-tree-v6/`, 연결용 훅 4개만 추가)
- `src/magic-tree/` — 소원 저장소(Supabase REST / 브라우저 저장), 오너먼트 자리 계산, 광장 실행 `run.ts`
- `src/scripts/hscroll.ts` — 메인의 가로 진행(장 정렬, 진행 단계 저장), `src/scripts/journey.ts` — 탭 단위 진행 상태와 감정 삭제·다시 체험하기
- `supabase/schema.sql` — 공용 소원 표와 보안 규칙, `docs/SUPABASE_SETUP.md` — 연결 절차
- `src/experience/` — 3D 체험(감정 보관, 팥 발사·충돌, 손 인식, 손동작 판정, 구역 점등 진행, 실행 `run.ts`). 통합 기록은 `docs/FINAL_INTEGRATION.md`
- `public/mediapipe/` — 손 인식 WASM과 모델(외부 CDN 없이 직접 제공), `public/audio/` — 배경 음악
- `v7/`, 루트의 이미지·음원 — 사용자가 올린 원본 자료(`assets/`와 중복, 보존)
- `public/images/` — 화면에 쓰는 가공 이미지(WebP)
- `assets/figma/` — Figma에서 받은 원본 이미지 (`scripts/assets/prepare_images.py`로 `public/images/` 재생성)
- `scripts/verify/` — Playwright 검증 스크립트(선택, 전역 Playwright 필요)
- 문서: `PROJECT_BRIEF.md`, `DESIGN_SYSTEM.md`, `INTERACTION_PLAN.md`, `CLAUDE.md`, `docs/`

## 개인정보

입력한 기억은 현재 브라우저 탭의 sessionStorage에만 보관되고(3D 의식을 마치거나, 다시 체험하기를 누르거나, 탭을 닫으면 삭제), 소망과 함께 외부로 전송하지 않습니다. 카메라 영상은 브라우저 안에서 손 위치만 읽고 전송·저장하지 않으며, 페이지를 떠나면 카메라를 끕니다. **매직트리에 건 소원과 오너먼트는 공용 저장소(Supabase)에 저장되어 다른 방문객에게 공개됩니다.** 전화번호·이메일·링크가 든 소원은 막고, 부적절한 소원은 신고할 수 있습니다(3건이면 자동 숨김). 분석 도구나 서드파티 스크립트는 없습니다. 폰트는 npm 패키지(@fontsource)로 직접 호스팅합니다.
