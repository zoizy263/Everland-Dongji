/**
 * 방문객 소원 저장소 (2026-12-17 수정 요청 6절, 2026-12-18 최종 수정 4·5절)
 *
 * - 공용 저장소: Supabase. SDK 없이 REST(PostgREST)로만 부른다.
 *   빌드 환경변수 PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY가 있을 때 켜진다.
 *   anon 키는 브라우저에 공개되도록 만든 키다. 실제 권한은 supabase/schema.sql의 행 수준 보안(RLS)이 정한다:
 *   읽기(숨기지 않은 소원)와 추가만 되고, 고치기·지우기는 안 된다. service_role 키는 어디에도 넣지 않는다.
 * - 설정이 없으면 '이 브라우저에만 저장' 모드로 동작하고 화면에 그렇게 알린다(공유되지 않음).
 * - 액막이 단계의 감정(sessionStorage)은 여기로 절대 보내지 않는다.
 * - 중복 저장 방지: 저장할 때 브라우저가 만든 id를 함께 보낸다. 버튼을 여러 번 누르거나 실패 후 다시 시도해도
 *   같은 id라 두 번째 저장은 기본 키 충돌(409)로 막히고, 이미 저장된 그 소원을 돌려준다.
 * - 오너먼트 자리(slot)와 매다는 점 좌표(pos_x/y/z)는 서버가 정해 저장한다. 다른 방문객의 자리를 덮어쓰지 않는다.
 */
import { ANCHORS } from './anchors.ts';

export interface Wish {
  id: string;
  text: string;
  design: number;
  created_at: string;
  slot: number;
  pos_x: number | null;
  pos_y: number | null;
  pos_z: number | null;
}

export interface WishStore {
  mode: 'shared' | 'local';
  list(): Promise<Wish[]>;
  /** id: 브라우저가 만든 저장 키. 같은 id로 다시 불러도 한 번만 저장된다 */
  add(text: string, design: number, id: string): Promise<Wish>;
  report(id: string): Promise<void>;
}

export const newWishId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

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
const COLUMNS = 'id,text,design,created_at,slot,pos_x,pos_y,pos_z';
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
function normalize(w: Partial<Wish> & { id: string }, fallbackSlot: number): Wish {
  return {
    id: w.id,
    text: String(w.text ?? ''),
    design: clampDesign(w.design ?? 1),
    created_at: String(w.created_at ?? ''),
    slot: Number.isInteger(w.slot) ? (w.slot as number) : fallbackSlot,
    pos_x: num(w.pos_x),
    pos_y: num(w.pos_y),
    pos_z: num(w.pos_z),
  };
}

export class StoreError extends Error {
  readonly kind: 'network' | 'server';
  constructor(message: string, kind: 'network' | 'server') {
    super(message);
    this.kind = kind;
  }
}

export function supabaseStore(url: string, key: string, fetchImpl: typeof fetch = (...a) => fetch(...a)): WishStore {
  const base = url.replace(/\/+$/, '') + '/rest/v1';
  // 예전 anon 키(JWT, eyJ…)는 Authorization에도 넣는다. 새 publishable 키(sb_publishable_…)는 JWT가 아니라 apikey 헤더만 쓴다.
  const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  const call = async (path: string, init: RequestInit, what: string) => {
    let res: Response;
    try {
      res = await fetchImpl(`${base}${path}`, { ...init, signal: AbortSignal.timeout?.(15000) });
    } catch {
      throw new StoreError(`${what}: network error`, 'network');
    }
    return res;
  };
  const fail = (res: Response, what: string) => {
    if (!res.ok) throw new StoreError(`${what} failed (${res.status})`, 'server');
  };
  const one = async (id: string) => {
    const res = await call(`/wishes?select=${COLUMNS}&id=eq.${encodeURIComponent(id)}`, { headers }, 'Loading the wish');
    fail(res, 'Loading the wish');
    const [w] = (await res.json()) as Wish[];
    return w;
  };
  return {
    mode: 'shared',
    async list() {
      const all: Wish[] = [];
      // 많아져도 한 번에 1000개씩 끝까지 받는다(지우지 않고 쌓인다)
      for (let from = 0; ; from += 1000) {
        const res = await call(`/wishes?select=${COLUMNS}&order=slot.asc,created_at.asc,id.asc`, {
          headers: { ...headers, Range: `${from}-${from + 999}`, 'Range-Unit': 'items' },
        }, 'Loading wishes');
        fail(res, 'Loading wishes');
        const page = (await res.json()) as Wish[];
        all.push(...page.map((w, i) => normalize(w, from + i)));
        if (page.length < 1000) break;
      }
      return all;
    },
    async add(text, design, id) {
      const res = await call(`/wishes?select=${COLUMNS}`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=representation' },
        body: JSON.stringify({ id, text, design: clampDesign(design) }),
      }, 'Saving the wish');
      if (res.status === 409) {
        // 같은 id가 이미 저장됨(앞선 시도가 실제로는 성공): 저장된 그 소원을 돌려준다
        const w = await one(id);
        if (w) return normalize(w, w.slot);
      }
      fail(res, 'Saving the wish');
      const [w] = (await res.json()) as Wish[];
      if (!w) throw new StoreError('Saving the wish: empty response', 'server');
      return normalize(w, w.slot);
    },
    async report(id) {
      const res = await call(`/wish_reports`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify({ wish_id: id }),
      }, 'Reporting');
      fail(res, 'Reporting');
    },
  };
}

/* ---------- 설정이 없을 때: 이 브라우저에만 (공유되지 않음, 화면에 알린다) ---------- */
export function localStore(storage: Storage = localStorage): WishStore {
  const KEY = 'everland-dongji:wishes-local';
  type Row = Wish & { hidden?: boolean };
  const read = (): Row[] => {
    try {
      const rows = JSON.parse(storage.getItem(KEY) ?? '[]') as Row[];
      return rows.map((w, i) => ({ ...normalize(w, i), hidden: w.hidden }));
    } catch {
      return [];
    }
  };
  const write = (items: Row[]) => storage.setItem(KEY, JSON.stringify(items));
  return {
    mode: 'local',
    async list() {
      return read().filter((w) => !w.hidden).sort((a, b) => a.slot - b.slot);
    },
    async add(text, design, id) {
      const rows = read();
      const existing = rows.find((w) => w.id === id);
      if (existing) return existing;
      const slot = rows.reduce((m, w) => Math.max(m, w.slot + 1), 0);
      const [x, y, z] = ANCHORS[slot % ANCHORS.length];
      const w: Wish = { id, text, design: clampDesign(design), created_at: new Date().toISOString(), slot, pos_x: x, pos_y: y, pos_z: z };
      write([...rows, w]);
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
