// 검증용 가짜 Supabase(PostgREST) 서버: node scripts/verify/mock-supabase.mjs [port] [data.json]
// 실제 Supabase에 접속할 수 없는 환경에서 공용 저장소 모드를 확인하기 위한 것이다. 배포에는 쓰지 않는다.
// supabase/schema.sql의 규칙을 흉내 낸다:
// - 숨긴 소원은 읽히지 않는다. 방문객은 id·text·design만 보낼 수 있다.
// - 같은 id를 다시 보내면 409(기본 키 충돌)로 막는다.
// - 자리(slot)는 순서대로, 매다는 점(pos_x/y/z)은 schema.sql의 tree_anchors 값에서 정한다.
// - 신고 3건이면 숨긴다.
// data.json을 주면 소원을 파일에 저장해, 서버를 껐다 켜도(=재접속) 남는지 확인할 수 있다.
// 검증용 조작: POST /__seed {count}, POST /__fail {count, mode: 'before' | 'after'}, GET /__log
import fs from 'node:fs';
import http from 'node:http';
import { randomUUID } from 'node:crypto';

const PORT = Number(process.argv[2] ?? 54321);
const DATA = process.argv[3];
const KEY = 'test-anon-key';
const sql = fs.readFileSync(new URL('../../supabase/schema.sql', import.meta.url), 'utf8');
const ANCHORS = [...sql.matchAll(/^\s*\((\d+), (-?[\d.]+), (-?[\d.]+), (-?[\d.]+)\)/gm)].map((m) => [Number(m[2]), Number(m[3]), Number(m[4])]);
if (ANCHORS.length === 0) throw new Error('schema.sql에서 tree_anchors 값을 찾지 못했습니다');

const wishes = DATA && fs.existsSync(DATA) ? JSON.parse(fs.readFileSync(DATA, 'utf8')) : [];
let seq = wishes.reduce((m, w) => Math.max(m, w.slot + 1), 0);
const log = [];
let fail = { count: 0, mode: 'before' };
const persist = () => DATA && fs.writeFileSync(DATA, JSON.stringify(wishes));

const place = (w) => {
  w.slot = seq++;
  const [x, y, z] = ANCHORS[w.slot % ANCHORS.length];
  Object.assign(w, { pos_x: x, pos_y: y, pos_z: z });
  return w;
};
const pub = ({ id, text, design, created_at, slot, pos_x, pos_y, pos_z }) => ({ id, text, design, created_at, slot, pos_x, pos_y, pos_z });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const send = (res, status, body, extra = {}) => {
  res.writeHead(status, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'apikey, authorization, content-type, prefer, range, range-unit',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Content-Type': 'application/json',
    ...extra,
  });
  res.end(body === undefined ? '' : JSON.stringify(body));
};

http
  .createServer((req, res) => {
    if (req.method === 'OPTIONS') return send(res, 204);
    const url = new URL(req.url, 'http://x');
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      if (url.pathname === '/__log') return send(res, 200, { log, wishes });
      if (url.pathname === '/__seed' && req.method === 'POST') {
        const n = JSON.parse(raw).count;
        for (let i = 0; i < n; i++) {
          wishes.push(place({ id: randomUUID(), text: `Visitor wish ${wishes.length + 1}`, design: (i % 5) + 1, created_at: new Date(Date.now() - 1e7 + wishes.length * 1000).toISOString(), hidden: false, reports: 0 }));
        }
        persist();
        return send(res, 200, { total: wishes.length });
      }
      if (url.pathname === '/__fail' && req.method === 'POST') {
        fail = { count: 0, mode: 'before', ...JSON.parse(raw || '{}') };
        return send(res, 200, fail);
      }
      if (req.headers.apikey !== KEY || (req.headers.authorization && req.headers.authorization !== `Bearer ${KEY}`)) return send(res, 401, { message: 'bad key' });
      log.push({ method: req.method, path: url.pathname + url.search, body: raw });
      const visible = () => wishes.filter((w) => !w.hidden).sort((a, b) => a.slot - b.slot).map(pub);
      if (url.pathname === '/rest/v1/wishes' && req.method === 'GET') {
        const idEq = url.searchParams.get('id');
        if (idEq?.startsWith('eq.')) return send(res, 200, visible().filter((w) => w.id === idEq.slice(3)));
        const [from, to] = (req.headers.range ?? '0-999').split('-').map(Number);
        return send(res, 200, visible().slice(from, to + 1));
      }
      if (url.pathname === '/rest/v1/wishes' && req.method === 'POST') {
        if (fail.count > 0 && fail.mode === 'before') {
          fail.count -= 1;
          return send(res, 503, { message: 'simulated outage' });
        }
        const body = JSON.parse(raw || '{}');
        const keys = Object.keys(body).sort().join(',');
        const text = String(body.text ?? '').trim();
        // 열 권한(grant insert (id, text, design))과 check 제약을 흉내 낸다
        if (keys !== 'design,id,text' || !UUID.test(body.id) || !text || [...text].length > 60 || !(body.design >= 1 && body.design <= 5)) {
          return send(res, 400, { message: 'rejected by policy' });
        }
        if (wishes.some((w) => w.id === body.id)) return send(res, 409, { code: '23505', message: 'duplicate key value violates unique constraint "wishes_pkey"' });
        const w = place({ id: body.id, text, design: body.design, created_at: new Date().toISOString(), hidden: false, reports: 0 });
        wishes.push(w);
        persist();
        if (fail.count > 0 && fail.mode === 'after') {
          // 저장은 됐지만 응답이 사라진 경우(연결 끊김): 다시 시도해도 두 번 저장되면 안 된다
          fail.count -= 1;
          return send(res, 504, { message: 'simulated lost response' });
        }
        return send(res, 201, [pub(w)]);
      }
      if (url.pathname === '/rest/v1/wish_reports' && req.method === 'POST') {
        const { wish_id } = JSON.parse(raw || '{}');
        const w = wishes.find((x) => x.id === wish_id);
        if (!w) return send(res, 409, { message: 'unknown wish' });
        w.reports += 1;
        if (w.reports >= 3) w.hidden = true;
        persist();
        return send(res, 201);
      }
      send(res, 404, { message: 'not found' });
    });
  })
  .listen(PORT, '127.0.0.1', () => console.log(`mock supabase on ${PORT} (${ANCHORS.length} anchors${DATA ? `, data ${DATA}` : ''})`));
