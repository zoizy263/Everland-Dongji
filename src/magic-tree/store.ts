/**
 * 방문객 소원 저장소 (2026-12-17 수정 요청 6절)
 *
 * - 공용 저장소: Supabase. SDK 없이 REST(PostgREST)로만 부른다.
 *   빌드 환경변수 PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY가 있을 때 켜진다.
 *   anon 키는 브라우저에 공개되도록 만든 키다. 실제 권한은 supabase/schema.sql의 행 수준 보안(RLS)이 정한다:
 *   읽기(숨기지 않은 소원)와 추가만 되고, 고치기·지우기는 안 된다. service_role 키는 어디에도 넣지 않는다.
 * - 설정이 없으면 '이 브라우저에만 저장' 모드로 동작하고 화면에 그렇게 알린다(공유되지 않음).
 * - 액막이 단계의 감정(sessionStorage)은 여기로 절대 보내지 않는다.
 */
export interface Wish {
  id: string;
  text: string;
  design: number;
  created_at: string;
}

export interface WishStore {
  mode: 'shared' | 'local';
  list(): Promise<Wish[]>;
  add(text: string, design: number): Promise<Wish>;
  report(id: string): Promise<void>;
}

export const MAX_WISH = 60;
export const DESIGNS = 5;

export type WishProblem = 'empty' | 'too-long' | 'personal-info';

/** 공개 전에 막는 것: 빈 값, 너무 긴 값, 전화번호·이메일·주소(URL)처럼 보이는 개인정보 */
export function checkWish(raw: string): { ok: true; text: string } | { ok: false; problem: WishProblem } {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, problem: 'empty' };
  if ([...text].length > MAX_WISH) return { ok: false, problem: 'too-long' };
  const email = /[\w.+-]+@[\w-]+\.[\w.-]+/;
  const phone = /(?:\+?\d[\d\s-]{7,}\d)|(?:0\d{1,2}[\s.-]?\d{3,4}[\s.-]?\d{4})/;
  const url = /(https?:\/\/|www\.)\S+/i;
  if (email.test(text) || phone.test(text) || url.test(text)) return { ok: false, problem: 'personal-info' };
  return { ok: true, text };
}

const clampDesign = (n: number) => Math.min(DESIGNS, Math.max(1, Math.round(Number(n) || 1)));

/* ---------- 내 오너먼트 표시용: 내가 건 소원의 id만 이 브라우저에 둔다(내용은 두지 않는다) ---------- */
const MINE_KEY = 'everland-dongji:my-wishes';
export function rememberMine(id: string) {
  try {
    const ids = new Set<string>(JSON.parse(localStorage.getItem(MINE_KEY) ?? '[]'));
    ids.add(id);
    localStorage.setItem(MINE_KEY, JSON.stringify([...ids].slice(-50)));
  } catch {
    /* 저장할 수 없으면 이번 방문에서만 주소의 ?mine=로 표시한다 */
  }
}
export function mineIds(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(MINE_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}

/* ---------- Supabase REST ---------- */
export function supabaseStore(url: string, key: string, fetchImpl: typeof fetch = fetch): WishStore {
  const base = url.replace(/\/+$/, '') + '/rest/v1';
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  const fail = async (res: Response, what: string) => {
    if (res.ok) return;
    throw new Error(`${what} failed (${res.status})`);
  };
  return {
    mode: 'shared',
    async list() {
      const all: Wish[] = [];
      // 많아져도 한 번에 1000개씩 끝까지 받는다(지우지 않고 쌓인다)
      for (let from = 0; ; from += 1000) {
        const res = await fetchImpl(`${base}/wishes?select=id,text,design,created_at&order=created_at.asc,id.asc`, {
          headers: { ...headers, Range: `${from}-${from + 999}`, 'Range-Unit': 'items' },
        });
        await fail(res, 'Loading wishes');
        const page = (await res.json()) as Wish[];
        all.push(...page.map((w) => ({ ...w, design: clampDesign(w.design) })));
        if (page.length < 1000) break;
      }
      return all;
    },
    async add(text, design) {
      const res = await fetchImpl(`${base}/wishes?select=id,text,design,created_at`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=representation' },
        body: JSON.stringify({ text, design: clampDesign(design) }),
      });
      await fail(res, 'Saving the wish');
      const [w] = (await res.json()) as Wish[];
      return w;
    },
    async report(id) {
      const res = await fetchImpl(`${base}/wish_reports`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify({ wish_id: id }),
      });
      await fail(res, 'Reporting');
    },
  };
}

/* ---------- 설정이 없을 때: 이 브라우저에만 ---------- */
export function localStore(storage: Storage = localStorage): WishStore {
  const KEY = 'everland-dongji:wishes-local';
  const read = (): (Wish & { hidden?: boolean })[] => {
    try {
      return JSON.parse(storage.getItem(KEY) ?? '[]');
    } catch {
      return [];
    }
  };
  const write = (items: (Wish & { hidden?: boolean })[]) => storage.setItem(KEY, JSON.stringify(items));
  return {
    mode: 'local',
    async list() {
      return read().filter((w) => !w.hidden);
    },
    async add(text, design) {
      const w: Wish = { id: crypto.randomUUID(), text, design: clampDesign(design), created_at: new Date().toISOString() };
      write([...read(), w]);
      return w;
    },
    async report(id) {
      write(read().map((w) => (w.id === id ? { ...w, hidden: true } : w)));
    },
  };
}

export function createStore(): WishStore {
  const url = import.meta.env.PUBLIC_SUPABASE_URL as string | undefined;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string | undefined;
  if (url && key) return supabaseStore(url, key);
  return localStore();
}
