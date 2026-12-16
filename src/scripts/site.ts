/**
 * 모든 페이지 공통 스크립트 (약 2KB)
 * 1) 메뉴 근접 전환: 기본은 영어. 마우스가 항목 40px 안으로 오면 한국어, 64px 밖으로 나가면 영어 (INTERACTION_PLAN 5.2)
 * 2) 터치: 누르는 순간 한국어. 본문 블록(.bi-host[data-bi-tap])은 탭할 때마다 언어를 바꾼다
 * 3) 전체 메뉴 시트: <dialog> 열기/닫기, 닫으면 포커스가 버튼으로 돌아간다(dialog 기본 동작)
 * 4) 히어로를 지나면 메뉴 바탕을 깐다
 */

const ENTER = 40;
const EXIT = 64;
const fine = window.matchMedia('(hover: hover) and (pointer: fine)');

/* 기본 언어는 영어다(2026-12-16 최종 기획). 'ko'면 한국어로 바꾸고, 'en'이면 기본으로 되돌린다. */
function setLang(host: Element, lang: 'ko' | 'en') {
  host.querySelectorAll<HTMLElement>('[data-bi]').forEach((el) => {
    if (lang === 'ko') el.dataset.lang = 'ko';
    else delete el.dataset.lang;
  });
}

function distanceToRect(x: number, y: number, r: DOMRect) {
  const dx = Math.max(r.left - x, 0, x - r.right);
  const dy = Math.max(r.top - y, 0, y - r.bottom);
  return Math.hypot(dx, dy);
}

/* ---------- 1. 메뉴 근접 감지 ---------- */
const nearLinks = Array.from(document.querySelectorAll<HTMLElement>('[data-near]'));
const nearState = new WeakMap<HTMLElement, boolean>();
let px = -1e4;
let py = -1e4;
let queued = false;

function updateNear() {
  queued = false;
  for (const link of nearLinks) {
    const d = distanceToRect(px, py, link.getBoundingClientRect());
    const was = nearState.get(link) ?? false;
    const now = was ? d < EXIT : d < ENTER;
    if (now !== was) {
      nearState.set(link, now);
      setLang(link, now ? 'ko' : 'en');
    }
  }
}

window.addEventListener(
  'pointermove',
  (e) => {
    if (e.pointerType !== 'mouse' || !fine.matches) return;
    px = e.clientX;
    py = e.clientY;
    // 메뉴 바 근처에서만 계산한다
    if (py > 260 && !nearLinks.some((l) => nearState.get(l))) return;
    if (!queued) {
      queued = true;
      requestAnimationFrame(updateNear);
    }
  },
  { passive: true },
);

document.documentElement.addEventListener('pointerleave', () => {
  px = py = -1e4;
  updateNear();
});

/* ---------- 2. 터치 ---------- */
document.addEventListener(
  'pointerdown',
  (e) => {
    if (e.pointerType === 'mouse') return;
    const link = (e.target as Element).closest<HTMLElement>('[data-near]');
    if (link) {
      setLang(link, 'ko');
      window.setTimeout(() => setLang(link, 'en'), 900);
    }
  },
  { passive: true },
);

document.addEventListener('click', (e) => {
  const host = (e.target as Element).closest<HTMLElement>('[data-bi-tap]');
  if (!host || fine.matches) return;
  if ((e.target as Element).closest('a, button, input, textarea, label')) return;
  const toKo = host.dataset.shown !== 'ko';
  host.dataset.shown = toKo ? 'ko' : 'en';
  setLang(host, toKo ? 'ko' : 'en');
});

/* ---------- 3. 전체 메뉴 시트 ---------- */
const sheet = document.querySelector<HTMLDialogElement>('[data-menu-sheet]');
const openBtn = document.querySelector<HTMLButtonElement>('[data-menu-open]');
openBtn?.addEventListener('click', () => {
  sheet?.showModal();
  openBtn.setAttribute('aria-expanded', 'true');
});
sheet?.querySelector('[data-menu-close]')?.addEventListener('click', () => sheet.close());
sheet?.addEventListener('click', (e) => {
  if ((e.target as Element).closest('a')) sheet.close();
});
sheet?.addEventListener('close', () => openBtn?.setAttribute('aria-expanded', 'false'));
openBtn?.setAttribute('aria-expanded', 'false');

/* ---------- 4. 메뉴 바탕 ---------- */
// 세로 페이지는 창 스크롤, 메인의 가로 진행은 트랙과 지금 섹션의 세로 스크롤을 본다
const root = document.documentElement;
const track = document.querySelector<HTMLElement>('main[data-hscroll]');
const onScroll = () => {
  let past = window.scrollY > window.innerHeight * 0.6;
  if (track) {
    const w = track.clientWidth || 1;
    const panel = track.querySelectorAll<HTMLElement>('[data-panel]')[Math.round(track.scrollLeft / w)];
    past = track.scrollLeft > w * 0.6 || (panel?.scrollTop ?? 0) > window.innerHeight * 0.6;
  }
  if (past) root.dataset.scrolled = '';
  else delete root.dataset.scrolled;
};
window.addEventListener('scroll', onScroll, { passive: true });
track?.addEventListener('scroll', onScroll, { passive: true, capture: true });
onScroll();

/* ---------- 5. 메뉴바 높이 (2026-12-18 최종 수정 1절) ---------- */
// 가로 진행의 각 장은 이 높이만큼 위를 비우고 내용을 놓는다. 확대·축소와 창 크기에 따라 다시 잰다.
const header = document.querySelector<HTMLElement>('[data-header]');
if (header) {
  const measure = () => root.style.setProperty('--header-h', `${Math.ceil(header.getBoundingClientRect().height)}px`);
  measure();
  window.addEventListener('resize', measure);
  if (typeof ResizeObserver === 'function') new ResizeObserver(measure).observe(header);
}
