/**
 * 메인 페이지 챕터 스크립트 — 메인 체험 6단계 (2026-12-18 최종 수정 2절)
 * - 1 → 2: 약 5초 뒤 동지 소개로 자동 전환 (CLAUDE.md 10.3). 가로 진행(hscroll.ts)
 * - 2 → 3: "Begin the Story" → 감정 놓기(Ch02)
 * - 3 → 4: 3단계 기억 입력(또는 건너뛰기) → 3D 액막이(/experience/). Ch03은 넘겨 보다 온 경우의 입구
 * - 4 → 5: 3D 액막이를 마치면 /#ch05로 돌아온다(experience/run.ts)
 * - 5: 오너먼트 디자인을 골라 소망을 적으면 공용 저장소에 저장하고 V6 광장(/magic-tree/)에서 보여 준다
 * - 6: 체험 완료, 다시 체험하기(이 탭의 상태만 처음으로, 공용 소원은 그대로)
 * 사용자가 적은 내용은 이 탭의 sessionStorage에만 둔다(3D 맵으로 넘어가도 유지, 탭을 닫으면 삭제).
 * 전송, localStorage, 쿠키는 쓰지 않는다. (2026-12-16 최종 기획 STEP 2)
 */
import { loadEmotions, saveEmotions } from '../experience/emotions';
import { currentIndex, goToElement, onPanelChange, panelOf } from './hscroll';
import { checkWish, createStore, newWishId, rememberMine, type Wish, type WishProblem } from '../magic-tree/store';
import { KEYS, getItem, removeItem, resetJourney, ritualDone, setItem } from './journey';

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

/* "Begin the Story" → 감정 놓기 */
document.querySelector<HTMLAnchorElement>('[data-begin]')?.addEventListener('click', (e) => {
  const target = document.getElementById('ch02');
  if (!target) return;
  e.preventDefault();
  e.stopPropagation();
  goToElement(target);
  history.replaceState(null, '', '#ch02');
  // 키보드로 눌렀다면 바로 적을 수 있게 입력창으로 (터치에서는 화면 키보드가 갑자기 뜨지 않도록 옮기지 않는다)
  if (e.detail === 0) {
    window.setTimeout(() => target.querySelector<HTMLInputElement>('[data-memory-input]')?.focus({ preventScroll: true }), reduceMotion.matches ? 0 : 700);
  }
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

  // 3D 체험으로: 감정은 sessionStorage로 넘긴다 (STEP 3 → 4). 새 감정이면 액막이를 처음부터 다시 한다
  const goToExperience = () => {
    saveEmotions(memories);
    removeItem(KEYS.ritual);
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
  const status = wishForm.querySelector<HTMLElement>('[data-wish-status]')!;
  const errorText = wishForm.querySelector<HTMLElement>('[data-wish-error-text]')!;
  const retry = wishForm.querySelector<HTMLButtonElement>('[data-wish-retry]')!;
  const MESSAGES: Record<WishProblem | 'save', [string, string]> = {
    empty: ['Please write a wish first.', '소망을 한 줄 적어 주세요.'],
    'too-long': ['Please keep your wish within 60 characters.', '소망은 60자 안으로 적어 주세요.'],
    'personal-info': [
      'Your wish is public, so please remove phone numbers, email addresses or links.',
      '소원은 공개되니 전화번호, 이메일, 링크를 지워 주세요.',
    ],
    save: [
      'Your wish could not be saved to the shared Magic Tree. Check your connection and try again. Nothing was saved twice.',
      '공용 매직트리에 소원을 저장하지 못했습니다. 연결을 확인하고 다시 시도해 주세요. 두 번 저장되지는 않습니다.',
    ],
  };
  const setStatus = (en: string, ko: string) => {
    if (!en) {
      status.replaceChildren();
      return;
    }
    const span = document.createElement('span');
    span.lang = 'ko';
    span.textContent = ko;
    status.replaceChildren(en + ' ', span);
  };
  const showError = (key: WishProblem | 'save') => {
    const [en, ko] = MESSAGES[key];
    const span = document.createElement('span');
    span.lang = 'ko';
    span.textContent = ko;
    errorText.replaceChildren(en + ' ', span);
    error.hidden = false;
    retry.hidden = key !== 'save';
    setStatus('', '');
    if (key === 'save') {
      retry.focus({ preventScroll: true });
      retry.scrollIntoView({ block: 'nearest' });
    }
    else {
      input.setAttribute('aria-invalid', 'true');
      input.focus();
    }
  };
  const localNote = () =>
    setStatus(
      'The shared wish database is not connected yet, so this wish will be saved only in this browser.',
      '공용 소원 저장소가 아직 연결되지 않아 이 소원은 이 브라우저에만 저장됩니다.',
    );
  if (store.mode === 'local') localNote();

  // 중복 저장 방지: 같은 소원(글+디자인)을 다시 보내면 같은 id를 쓴다 → 서버가 한 번만 저장한다
  type Pending = { id: string; text: string; design: number };
  const readJSON = <T,>(key: string): T | null => {
    try {
      return JSON.parse(getItem(key) ?? 'null') as T | null;
    } catch {
      return null;
    }
  };
  const pendingFor = (text: string, design: number): Pending => {
    const p = readJSON<Pending>(KEYS.pendingWish);
    if (p && p.text === text && p.design === design) return p;
    const next = { id: newWishId(), text, design };
    setItem(KEYS.pendingWish, JSON.stringify(next));
    return next;
  };
  let saving = false;
  let lastAttempt: { text: string; design: number } | null = null;

  const save = async (wish: string, designNum: number) => {
    if (saving) return; // 저장 중에는 같은 소원을 두 번 보내지 않는다
    // 이 탭에서 방금 저장한 소원과 같으면 다시 저장하지 않고 그 오너먼트로 간다
    const already = readJSON<Wish>(KEYS.savedWish);
    error.hidden = true;
    input.removeAttribute('aria-invalid');
    saving = true;
    lastAttempt = { text: wish, design: designNum };
    submit.setAttribute('aria-busy', 'true');
    submit.disabled = true;
    retry.disabled = true;
    setStatus('Saving your wish to the Magic Tree…', '소원을 매직트리에 저장하고 있습니다…');
    let saved: Wish;
    try {
      if (already && already.text === wish && already.design === designNum) saved = already;
      else {
        const pending = pendingFor(wish, designNum);
        saved = await store.add(wish, designNum, pending.id);
      }
      rememberMine(saved.id);
      setItem(KEYS.savedWish, JSON.stringify(saved));
      removeItem(KEYS.pendingWish);
    } catch {
      saving = false;
      submit.disabled = false;
      retry.disabled = false;
      submit.removeAttribute('aria-busy');
      showError('save');
      return;
    }
    submit.removeAttribute('aria-busy');
    if (store.mode === 'shared') setStatus('Saved. Your ornament now hangs on the shared Magic Tree.', '저장되었습니다. 공용 매직트리에 오너먼트가 걸렸습니다.');
    else setStatus('Saved in this browser only (the shared database is not connected).', '이 브라우저에만 저장되었습니다(공용 저장소 미연결).');
    hang(wish, String(designNum), saved);
  };

  retry.addEventListener('click', () => {
    if (lastAttempt) void save(lastAttempt.text, lastAttempt.design);
  });

  wishForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const checked = checkWish(input.value);
    if (!checked.ok) {
      showError(checked.problem);
      return;
    }
    const designValue = wishForm.querySelector<HTMLInputElement>('[data-ornament-choice]:checked')?.value ?? '1';
    void save(checked.text, Number(designValue));
  });

  function hang(wish: string, designValue: string, saved: Wish) {
    const slot = SLOTS[count % SLOTS.length];
    count += 1;
    const design = designValue;
    void saved;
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
  }
  // 광장에서 뒤로 가기로 돌아온 경우(bfcache): 저장은 끝났으니 다시 적을 수 있게 되돌린다
  window.addEventListener('pageshow', (ev) => {
    if (!ev.persisted) return;
    saving = false;
    submit.disabled = false;
    retry.disabled = false;
    done.hidden = true;
    if (store.mode === 'local') localNote();
    else setStatus('', '');
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.isComposing) e.preventDefault();
  });
}

/* ---------- STEP 4 입구: 지금 상태를 알린다 ---------- */
const gate = document.getElementById('ch03');
if (gate) {
  const en = gate.querySelector<HTMLElement>('[data-gate-en]')!;
  const ko = gate.querySelector<HTMLElement>('[data-gate-ko]')!;
  const back = gate.querySelector<HTMLElement>('[data-gate-back]')!;
  const tree = gate.querySelector<HTMLElement>('[data-gate-tree]')!;
  const update = () => {
    const n = loadEmotions().filter((e) => !e.removed).length;
    if (ritualDone()) {
      en.textContent = 'You have cleared the dark. Everland shines again.';
      ko.textContent = '어둠을 걷어 냈습니다. 에버랜드가 다시 빛납니다.';
    } else if (n > 0) {
      en.textContent = n === 1 ? '1 memory is waiting in the dark.' : `${n} memories are waiting in the dark.`;
      ko.textContent = `내려놓은 기억 ${n}개가 어둠 속에서 기다립니다.`;
    } else {
      en.textContent = 'You have not let go of any memories yet. You can still walk through the dark.';
      ko.textContent = '아직 내려놓은 기억이 없습니다. 기억 없이도 어둠 속을 걸을 수 있습니다.';
    }
    back.hidden = n > 0 || ritualDone();
    tree.hidden = !ritualDone();
  };
  update();
  onPanelChange(update);
}

/* ---------- STEP 6: 다시 체험하기 ---------- */
document.querySelector<HTMLButtonElement>('[data-replay]')?.addEventListener('click', () => {
  resetJourney(); // 이 탭의 감정·진행 상태만. 공용 매직트리의 소원·오너먼트는 그대로 둔다
  location.assign('/');
});
