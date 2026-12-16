// 검증용 가짜 Supabase(PostgREST) 서버: node scripts/verify/mock-supabase.mjs [port]
// 실제 Supabase에 접속할 수 없는 환경에서 공용 저장소 모드를 확인하기 위한 것이다. 배포에는 쓰지 않는다.
// supabase/schema.sql의 규칙을 흉내 낸다: 숨긴 소원은 읽히지 않고, 추가는 text·design만, 신고 3건이면 숨긴다.
import http from 'node:http';
import { randomUUID } from 'node:crypto';

const PORT = Number(process.argv[2] ?? 54321);
const KEY = 'test-anon-key';
const wishes = [];
const log = [];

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
        for (let i = 0; i < n; i++) wishes.push({ id: randomUUID(), text: `Visitor wish ${wishes.length + 1}`, design: (i % 5) + 1, created_at: new Date(Date.now() - 1e7 + wishes.length * 1000).toISOString(), hidden: false, reports: 0 });
        return send(res, 200, { total: wishes.length });
      }
      if (req.headers.apikey !== KEY || req.headers.authorization !== `Bearer ${KEY}`) return send(res, 401, { message: 'bad key' });
      log.push({ method: req.method, path: url.pathname, body: raw });
      const visible = () => wishes.filter((w) => !w.hidden).map(({ id, text, design, created_at }) => ({ id, text, design, created_at }));
      if (url.pathname === '/rest/v1/wishes' && req.method === 'GET') {
        const [from, to] = (req.headers.range ?? '0-999').split('-').map(Number);
        return send(res, 200, visible().slice(from, to + 1));
      }
      if (url.pathname === '/rest/v1/wishes' && req.method === 'POST') {
        const body = JSON.parse(raw || '{}');
        const keys = Object.keys(body).sort().join(',');
        const text = String(body.text ?? '').trim();
        if (keys !== 'design,text' || !text || [...text].length > 60 || !(body.design >= 1 && body.design <= 5)) return send(res, 400, { message: 'rejected by policy' });
        const w = { id: randomUUID(), text, design: body.design, created_at: new Date().toISOString(), hidden: false, reports: 0 };
        wishes.push(w);
        return send(res, 201, [{ id: w.id, text: w.text, design: w.design, created_at: w.created_at }]);
      }
      if (url.pathname === '/rest/v1/wish_reports' && req.method === 'POST') {
        const { wish_id } = JSON.parse(raw || '{}');
        const w = wishes.find((x) => x.id === wish_id);
        if (!w) return send(res, 409, { message: 'unknown wish' });
        w.reports += 1;
        if (w.reports >= 3) w.hidden = true;
        return send(res, 201);
      }
      send(res, 404, { message: 'not found' });
    });
  })
  .listen(PORT, '127.0.0.1', () => console.log(`mock supabase on ${PORT}`));
