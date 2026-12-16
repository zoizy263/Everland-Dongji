/**
 * 메인 페이지 챕터 스크립트 (정적 단계)
 * - Ch01: 약 5초 뒤 장면 B(동지 소개)로 자동 전환 (CLAUDE.md 10.3). 2026-12-17부터 가로 진행(hscroll.ts)
 * - "Begin the Story" → 동지 풍습 설명 장면 (최종 기획 STEP 1)
 * - Ch02: 3단계 기억 입력, 건너뛰기 → 3D 체험(/experience/)으로 이동 (STEP 2 → 3)
 * - Ch05: 오너먼트 디자인을 골라 소망을 적으면 공용 저장소에 저장하고 매직트리에 건 뒤 V6 광장(/magic-tree/)으로 간다 (STEP 7–9)
 * 사용자가 적은 내용은 이 탭의 sessionStorage에만 둔다(3D 맵으로 넘어가도 유지, 탭을 닫으면 삭제).
 * 전송, localStorage, 쿠키는 쓰지 않는다. (2026-12-16 최종 기획 STEP 2)
 */
import { loadEmotions, saveEmotions } from '../experience/emotions';
import { currentIndex, goToElement, panelOf } from './hscroll';
import { checkWish, createStore, rememberMine, type WishProblem } from '../magic-tree/store';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Ch01: 약 5초 뒤 동지 소개로 자동 전환 (가로 진행) ---------- */
const intro = document.getElementById('ch01-intro');
if (intro) {
  const DELAY = 5000;
  let remaining = DELAY;
  let started = performance.now();
  let timer = 0;
  const fire = () => {
    // 주소에 #이 있거나(다른 장면으로 바로 온 경우) 이미 소개 장면 이후에 있으면 아무것도 하지 않는다
    if (location.hash || currentIndex() >= panelOf(intro)) return;
    goToElement(intro);
  };
  const start = () => {
    started = performance.now();
    timer = window.setTimeout(fire, remaining);
  };
  const pause = () => {
    window.clearTimeout(timer);
    remaining = Math.max(0, remaining - (performance.now() - started));
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') pause();
    else if (remaining > 0) start();
  });
  if (document.visibilityState === 'visible') start();
}

/* "Begin the Story" → 동지 풍습 설명 장면 */
document.querySelector<HTMLAnchorElement>('[data-begin]')?.addEventListener('click', (e) => {
  const target = document.getElementById('customs-intro');
  if (!target) return;
  e.preventDefault();
  e.stopPropagation();
  goToElement(target);
  history.replaceState(null, '', '#customs-intro');
  window.setTimeout(() => target.querySelector<HTMLElement>('[tabindex]')?.focus({ preventScroll: true }), reduceMotion.matches ? 0 : 700);
});

/* ---------- Ch02: 기억 입력 ---------- */
const memories: string[] = loadEmotions().map((e) => e.text); // 새로고침·뒤로 가기에도 이어진다
const form = document.querySelector<HTMLFormElement>('[data-memory-form]');
if (form) {
  const input = form.querySelector<HTMLInputElement>('[data-memory-input]')!;
  const error = form.querySelector<HTMLElement>('[data-memory-error]')!;
  const dots = Array.from(form.querySelectorAll<HTMLElement>('[data-step-dot]'));
  const status = form.querySelector<HTMLElement>('[data-step-status]')!;
  const list = form.querySelector<HTMLUListElement>('[data-memory-list]')!;
  const finish = form.querySelector<HTMLButtonElement>('[data-memory-finish]')!;
  const skip = form.querySelector<HTMLButtonElement>('[data-memory-skip]')!;
  const labelEn = form.querySelector<HTMLElement>('.submit-label [lang=en]')!;
  const labelKo = form.querySelector<HTMLElement>('.submit-label [lang=ko]')!;
  const TOTAL = dots.length;

  const render = () => {
    const step = Math.min(memories.length, TOTAL - 1);
    dots.forEach((d, i) => {
      d.classList.toggle('is-done', i < memories.length);
      d.classList.toggle('is-current', i === step && memories.length < TOTAL);
    });
    status.textContent = `Step ${Math.min(memories.length + 1, TOTAL)} of ${TOTAL}`;
    finish.hidden = memories.length === 0;
    const last = memories.length === TOTAL - 1;
    labelEn.textContent = last ? 'Let go of all' : 'Let go';
    labelKo.textContent = last ? '모두 내려놓기' : '내려놓기';
    list.replaceChildren(
      ...memories.map((m) => {
        const li = document.createElement('li');
        li.textContent = m;
        return li;
      }),
    );
  };

  // 3D 체험으로: 감정은 sessionStorage로 넘긴다 (최종 기획 STEP 2 → 3)
  const goToExperience = () => {
    saveEmotions(memories);
    location.assign('/experience/');
  };

  input.addEventListener('input', () => {
    if (!error.hidden && input.value.trim()) {
      error.hidden = true;
      input.removeAttribute('aria-invalid');
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const value = input.value.trim();
    if (!value) {
      error.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    memories.push(value);
    saveEmotions(memories);
    input.value = '';
    render();
    if (memories.length >= TOTAL) goToExperience();
    else input.focus();
  });

  // 한글 조합 중 Enter는 제출하지 않는다
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.isComposing) e.preventDefault();
  });

  finish.addEventListener('click', goToExperience);
  skip.addEventListener('click', () => {
    memories.length = 0;
    render();
    goToExperience();
  });
  render();
}

/* ---------- Ch05: 소망 → 오너먼트 ---------- */
const SLOTS = [
  { x: 33, y: 9 },
  { x: 52, y: 4 },
  { x: 68, y: 10 },
  { x: 25, y: 20 },
  { x: 44, y: 17 },
  { x: 61, y: 21 },
  { x: 76, y: 19 },
  { x: 38, y: 27 },
];
const wishForm = document.querySelector<HTMLFormElement>('[data-wish-form]');
if (wishForm) {
  const input = wishForm.querySelector<HTMLInputElement>('[data-wish-input]')!;
  const error = wishForm.querySelector<HTMLElement>('[data-wish-error]')!;
  const layer = document.querySelector<HTMLElement>('[data-ornaments]')!;
  const done = document.querySelector<HTMLElement>('[data-wish-done]')!;
  let count = 0;

  const store = createStore();
  const submit = wishForm.querySelector<HTMLButtonElement>('.wish-submit')!;
  const MESSAGES: Record<WishProblem | 'save', [string, string]> = {
    empty: ['Please write a wish first.', '소망을 한 줄 적어 주세요.'],
    'too-long': ['Please keep your wish within 60 characters.', '소망은 60자 안으로 적어 주세요.'],
    'personal-info': [
      'Your wish is public, so please remove phone numbers, email addresses or links.',
      '소원은 공개되니 전화번호, 이메일, 링크를 지워 주세요.',
    ],
    save: ['Your wish could not be saved. Check your connection and try again.', '소원을 저장하지 못했습니다. 연결을 확인하고 다시 걸어 주세요.'],
  };
  const showError = (key: WishProblem | 'save') => {
    const [en, ko] = MESSAGES[key];
    const span = document.createElement('span');
    span.lang = 'ko';
    span.textContent = ko;
    error.replaceChildren(en + ' ', span);
    error.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  };
  let saving = false;

  wishForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (saving) return; // 저장 중에는 같은 소원을 두 번 보내지 않는다
    const checked = checkWish(input.value);
    if (!checked.ok) {
      showError(checked.problem);
      return;
    }
    const wish = checked.text;
    error.hidden = true;
    input.removeAttribute('aria-invalid');
    const designValue = wishForm.querySelector<HTMLInputElement>('[data-ornament-choice]:checked')?.value ?? '1';
    saving = true;
    submit.setAttribute('aria-busy', 'true');
    submit.disabled = true;
    let saved: { id: string };
    try {
      saved = await store.add(wish, Number(designValue));
      rememberMine(saved.id);
    } catch {
      saving = false;
      submit.disabled = false;
      submit.removeAttribute('aria-busy');
      showError('save');
      return;
    }
    const slot = SLOTS[count % SLOTS.length];
    count += 1;
    const design = designValue;
    layer.querySelectorAll('.ornament.is-new').forEach((o) => o.classList.remove('is-new'));

    const wrap = document.createElement('div');
    wrap.className = 'ornament is-new';
    wrap.dataset.design = design;
    wrap.style.left = `${slot.x}%`;
    wrap.style.top = `${slot.y}%`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ornament-button';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', `Read wish ${count} (${count}번째 소망 보기)`);
    const img = document.createElement('img');
    img.src = `/images/final/ornament-${design}-160.webp`;
    img.srcset = `/images/final/ornament-${design}-160.webp 160w, /images/final/ornament-${design}-320.webp 320w`;
    img.sizes = '84px';
    img.width = 160;
    img.height = 270;
    img.alt = '';
    btn.append(img);
    const glow = document.createElement('span');
    glow.className = 'ornament-glow';
    glow.setAttribute('aria-hidden', 'true');
    const bubble = document.createElement('p');
    bubble.className = 'ornament-wish';
    bubble.id = `wish-${count}`;
    bubble.hidden = true;
    bubble.textContent = wish;
    btn.setAttribute('aria-controls', bubble.id);
    btn.addEventListener('click', () => {
      const open = bubble.hidden;
      layer.querySelectorAll<HTMLElement>('.ornament-wish').forEach((b) => (b.hidden = true));
      layer.querySelectorAll('.ornament-button').forEach((b) => b.setAttribute('aria-expanded', 'false'));
      bubble.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    });
    btn.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        bubble.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
      }
    });
    wrap.append(glow, btn, bubble);
    layer.append(wrap);
    input.value = '';
    done.hidden = false;
    // 거는 순간을 보여 준 뒤 V6 매직트리 광장으로 넘어간다(STEP 9)
    const to = `/magic-tree/?mine=${encodeURIComponent(saved.id)}`;
    done.querySelector<HTMLAnchorElement>('[data-wish-go]')?.setAttribute('href', to);
    window.setTimeout(() => location.assign(to), reduceMotion.matches ? 700 : 1900);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.isComposing) e.preventDefault();
  });
}
