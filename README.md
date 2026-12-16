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

브라우저에서 http://localhost:4321 을 엽니다.

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 (http://localhost:4321) |
| `npm run build` | 정적 사이트를 `dist/`에 빌드 |
| `npm run preview` | 빌드 결과 미리보기 |
| `npm test` | 체험 모듈(감정·팥·손동작·진행) 단위 테스트 |

## 구성

- `src/pages/` — 메인 체험(`/`)과 정보 페이지(`/animals/`, `/attractions/`, `/guide/`, `/directions/`)
- `src/components/` — 헤더, 푸터, 2개 국어 텍스트(`Bi`), 챕터 Ch01–Ch05, 정보 페이지 틀
- `src/styles/` — 디자인 토큰과 전역 스타일
- `src/scripts/` — 메뉴 언어 전환, 챕터 진행 스크립트
- `src/experience/` — 3D 체험용 독립 모듈(감정 보관, 팥 발사·충돌, 손동작 판정, 액막이 진행). 통합 현황은 `docs/FINAL_INTEGRATION.md`
- `public/images/` — 화면에 쓰는 가공 이미지(WebP)
- `assets/figma/` — Figma에서 받은 원본 이미지 (`scripts/assets/prepare_images.py`로 `public/images/` 재생성)
- `scripts/verify/` — Playwright 검증 스크립트(선택, 전역 Playwright 필요)
- 문서: `PROJECT_BRIEF.md`, `DESIGN_SYSTEM.md`, `INTERACTION_PLAN.md`, `CLAUDE.md`, `docs/`

## 개인정보

입력한 기억은 현재 브라우저 탭의 sessionStorage에만 보관되고(탭을 닫으면 삭제), 소망과 함께 외부로 전송하지 않습니다. 분석 도구나 서드파티 스크립트는 없습니다. 폰트는 npm 패키지(@fontsource)로 직접 호스팅합니다.
