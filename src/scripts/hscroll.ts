/**
 * 메인 페이지 가로 진행 (2026-12-17 수정 요청 3절)
 * - 섹션(data-panel)은 화면 한 장 크기로 좌우로 이어진다. 넘김 자체는 브라우저의 scroll-snap이 맡는다
 *   → 트랙패드 가로 쓸기와 모바일 스와이프는 기본 동작 그대로다.
 * - 마우스 휠(세로)은 다음/이전 섹션으로 바꾼다. 섹션 안에 더 내려볼 내용이 있으면 먼저 세로로 내린다.
 * - 키보드: ←/→, PageUp/PageDown, Home/End (입력 중에는 동작하지 않는다).
 * - 감정·소원 입력과 오너먼트 선택 중([data-hscroll-lock] 안에 포커스)에는 가로 이동을 잠근다.
 * - 축소 모션: 부드러운 이동 대신 즉시 이동 + 짧은 페이드.
 * 2026-12-18 최종 수정 1·3절:
 * - 장의 위치를 '번호 × 화면 폭'으로 어림하지 않고 실제 장의 위치(소수점 포함)로 잰다. 브라우저 확대·축소에서
 *   폭이 소수점이 되면 어림값이 조금씩 어긋나 이웃 장이 몇 픽셀 비쳐 보였다.
 * - 스크롤이 멈추면(scrollend) 가장 가까운 장에 정확히 다시 맞춘다.
 * - 지금 단계를 이 탭의 sessionStorage에 둔다. 동지 풍습·오시는 길 페이지를 보고 돌아오면 그 단계로 돌아온다.
 */
import { KEYS } from './journey';

const track = document.querySelector<HTMLElement>('main[data-hscroll]');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

export const panels: HTMLElement[] = track ? Array.from(track.querySelectorAll<HTMLElement>('[data-panel]')) : [];

const PROGRESS_KEY = KEYS.step;

/** 트랙 안에서 i번째 장의 왼쪽 끝(스크롤 좌표, 소수점 포함) */
const leftOf = (i: number) => {
  if (!track || !panels[i]) return 0;
  return panels[i].getBoundingClientRect().left - track.getBoundingClientRect().left + track.scrollLeft;
};
export const currentIndex = () => {
  if (!track || !panels.length) return 0;
  const x = track.scrollLeft;
  let best = 0;
  let bestD = Infinity;
  panels.forEach((_, i) => {
    const d = Math.abs(leftOf(i) - x);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
};
const stepOf = (i: number) => Number(panels[i]?.dataset.step ?? i + 1);
const TOTAL_STEPS = () => Math.max(...panels.map((_, i) => stepOf(i)));

function saveProgress(i: number) {
  try {
    sessionStorage.setItem(PROGRESS_KEY, String(stepOf(i)));
  } catch {
    /* 저장할 수 없으면 돌아왔을 때 처음 장면부터 본다 */
  }
}
function savedIndex(): number {
  try {
    const step = Number(sessionStorage.getItem(PROGRESS_KEY));
    return step ? panels.findIndex((_, i) => stepOf(i) === step) : -1;
  } catch {
    return -1;
  }
}
export const panelOf = (el: Element | null) => (el ? panels.findIndex((p) => p.contains(el)) : -1);

const listeners = new Set<(i: number) => void>();
export const onPanelChange = (fn: (i: number) => void) => listeners.add(fn);

export function isLocked() {
  return !!track?.hasAttribute('data-locked');
}

export function goTo(i: number, opts: { instant?: boolean } = {}) {
  if (!track) return;
  const idx = Math.max(0, Math.min(panels.length - 1, i));
  const instant = opts.instant || reduce.matches;
  track.scrollTo({ left: leftOf(idx), behavior: instant ? 'auto' : 'smooth' });
  if (instant && reduce.matches && !opts.instant) {
    panels[idx].animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease' });
  }
}

export function goToElement(el: Element | null, opts: { instant?: boolean } = {}) {
  const i = panelOf(el);
  if (i < 0) return;
  goTo(i, opts);
  // 긴 섹션 안의 대상이면 그 위치까지 세로로 내린다
  const panel = panels[i];
  if (el && el !== panel) {
    const top = el.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
    panel.scrollTo({ top: Math.max(0, top - 8), behavior: opts.instant || reduce.matches ? 'auto' : 'smooth' });
  }
}

if (track && panels.length) {
  const root = document.documentElement;
  root.dataset.hscrollPage = '';

  /* ---- 현재 섹션 추적 ---- */
  let last = -1;
  const notify = () => {
    const i = currentIndex();
    if (i === last) return;
    last = i;
    panels.forEach((p, k) => {
      // 화면 밖 섹션은 탭 순서에서 빼지 않는다(포커스가 들어오면 그 섹션으로 넘어간다)
      p.toggleAttribute('data-current', k === i);
    });
    saveProgress(i);
    listeners.forEach((fn) => fn(i));
  };
  track.addEventListener('scroll', notify, { passive: true });

  /* ---- 멈추면 정확히 맞춘다 ---- */
  let settleTimer = 0;
  const settle = () => {
    const i = currentIndex();
    const target = leftOf(i);
    if (Math.abs(track.scrollLeft - target) > 0.5) track.scrollTo({ left: target, behavior: 'auto' });
  };
  if ('onscrollend' in window) track.addEventListener('scrollend', settle);
  else
    track.addEventListener(
      'scroll',
      () => {
        window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(settle, 180);
      },
      { passive: true },
    );

  /* ---- 휠: 세로 → 가로 ---- */
  let acc = 0;
  let quietUntil = 0; // 한 번 넘긴 뒤, 휠이 멈출 때까지 같은 제스처(관성 포함)는 무시한다
  let lastWheel = 0;
  const canScrollInside = (target: EventTarget | null, dy: number) => {
    let el = target instanceof Element ? target : null;
    while (el && el !== track) {
      const style = getComputedStyle(el);
      const scrollable = /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
      if (scrollable) {
        if (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
        if (dy < 0 && el.scrollTop > 0) return true;
      }
      el = el.parentElement;
    }
    return false;
  };
  // 창 전체에서 받는다: 고정된 메뉴나 이전/다음 버튼 위에서 휠을 굴려도 넘어간다
  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey) return; // 확대 제스처
      if ((e.target as Element).closest?.('dialog[open]')) return; // 전체 메뉴 시트 안
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // 트랙패드 가로 쓸기는 기본 스크롤
      if (isLocked()) return; // 입력 중: 섹션 안 세로 스크롤만
      if (canScrollInside(e.target, e.deltaY)) return;
      e.preventDefault();
      const now = performance.now();
      const gap = now - lastWheel;
      lastWheel = now;
      if (now < quietUntil) {
        if (gap < 260) quietUntil = now + 260; // 관성이 이어지는 동안 연장
        return;
      }
      if (gap > 260) acc = 0;
      acc += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      if (Math.abs(acc) < 36) return;
      const dir = Math.sign(acc);
      acc = 0;
      quietUntil = now + 520;
      goTo(currentIndex() + dir);
    },
    { passive: false },
  );

  /* ---- 키보드 ---- */
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target as Element;
    if (t.closest('input, textarea, select, [contenteditable], dialog[open]')) return;
    if (isLocked()) return;
    const map: Record<string, number | 'first' | 'last'> = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1, Home: 'first', End: 'last' };
    const step = map[e.key];
    if (step === undefined) return;
    e.preventDefault();
    if (step === 'first') goTo(0);
    else if (step === 'last') goTo(panels.length - 1);
    else goTo(currentIndex() + step);
  });

  /* ---- 입력 중 잠금 ---- */
  const lockZones = Array.from(document.querySelectorAll<HTMLElement>('[data-hscroll-lock]'));
  const updateLock = () => {
    const active = document.activeElement;
    const inZone = lockZones.some((z) => z.contains(active) && active?.matches('input, textarea, select, button, [tabindex]'));
    if (inZone) {
      if (!isLocked()) {
        // 잠그기 전에 그 입력이 있는 섹션에 정확히 맞춘다
        const i = panelOf(active);
        if (i >= 0 && i !== currentIndex()) goTo(i, { instant: true });
        track.setAttribute('data-locked', '');
      }
    } else track.removeAttribute('data-locked');
  };
  document.addEventListener('focusin', updateLock);
  document.addEventListener('focusout', () => requestAnimationFrame(updateLock));

  /* ---- 이전/다음 버튼과 진행 표시 ---- */
  const prev = document.querySelector<HTMLButtonElement>('[data-hs-prev]');
  const next = document.querySelector<HTMLButtonElement>('[data-hs-next]');
  const count = document.querySelector<HTMLElement>('[data-hs-count]');
  prev?.addEventListener('click', () => goTo(currentIndex() - 1));
  next?.addEventListener('click', () => goTo(currentIndex() + 1));
  onPanelChange((i) => {
    if (prev) prev.disabled = i === 0;
    if (next) next.disabled = i === panels.length - 1;
    if (count) {
      const label = document.createElement('span');
      label.className = 'visually-hidden';
      label.textContent = 'Step ';
      count.replaceChildren(label, `${stepOf(i)} / ${TOTAL_STEPS()}`);
    }
  });

  /* ---- 주소의 #으로 바로 가기 (예: 3D 체험을 마치고 /#ch05) ---- */
  const fromHash = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    const el = id ? document.getElementById(id) : null;
    if (el) goToElement(el, { instant: true });
  };
  window.addEventListener('hashchange', fromHash);
  // 같은 페이지 안 링크(#…)는 세로로 튀지 않게 가로로 옮긴다
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"], a[href^="/#"]');
    if (!a || (a.pathname !== location.pathname && a.getAttribute('href')!.startsWith('/'))) return;
    const el = document.getElementById(decodeURIComponent(a.hash.slice(1)));
    if (!el || panelOf(el) < 0) return;
    e.preventDefault();
    history.replaceState(null, '', a.hash);
    goToElement(el);
  });
  // 창 크기·확대 비율이 바뀌면 지금 섹션에 다시 맞춘다
  let resizeIdx = 0;
  window.addEventListener('resize', () => {
    resizeIdx = last < 0 ? 0 : last;
    requestAnimationFrame(() => goTo(resizeIdx, { instant: true }));
  });

  // 주소에 #이 없으면, 이 탭에서 보던 단계로 돌아간다(정보 페이지를 보고 돌아온 경우)
  if (location.hash) fromHash();
  else {
    const i = savedIndex();
    if (i > 0) goTo(i, { instant: true });
  }
  notify();
}
