/*
 * 서치잡 로그인 중계 서버 (Vercel, 서울) — 2026-12-01 대표님 지시
 * =====================================================================
 *
 * 왜 있나
 *   서치잡 서버(Cloudflare Worker)에서 카카오·네이버에 로그인 확인을 물으면
 *   답이 가끔 1분까지 늦게 왔습니다. 같은 주소를 Cloudflare 밖에서 물으면 매번
 *   1초 안에 답이 왔습니다(2026-12-01 GitHub 서버에서 8번 확인). 그래서 카카오·
 *   네이버에 묻는 일만 이 중계 서버가 대신 합니다.
 *
 * 하는 일 (두 가지뿐)
 *   1. 로그인 확인(토큰) 요청을 카카오·네이버에 그대로 보내고 답을 그대로 돌려줌
 *   2. 회원번호·별명(프로필) 요청을 그대로 보내고 답을 그대로 돌려줌
 *   아무것도 저장하지 않고, 기록(로그)에 요청 내용을 남기지 않습니다.
 *
 * 지키는 것
 *   - 아래 ALLOW 에 적은 카카오·네이버 주소 네 개 말고는 보내지 않습니다.
 *   - 환경 변수 RELAY_KEY 가 있으면, 같은 값을 x-relay-key 머리글로 보낸
 *     요청(= 서치잡 서버)만 받습니다. 값은 대표님이 Vercel 과 Cloudflare 에 직접 넣습니다.
 *
 * 점검
 *   GET /api/relay?ping=1  — 이 서버에서 네 주소까지 몇 ms 걸리는지 (가짜 값으로 물음)
 *
 * 서치잡 쪽 사용처: worker/auth.js 의 relayFetch.
 */
const ALLOW = new Set([
  'https://kauth.kakao.com/oauth/token',
  'https://kapi.kakao.com/v2/user/me',
  'https://nid.naver.com/oauth2.0/token',
  'https://openapi.naver.com/v1/nid/me',
]);
const WAIT_MS = 15000;

async function timed(url, init) {
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), WAIT_MS);
  const t = Date.now();
  try {
    const r = await fetch(url, { ...init, signal: ac.signal });
    const body = await r.text();
    return { status: r.status, body, ms: Date.now() - t };
  } catch (e) {
    return { status: ac.signal.aborted ? 'timeout' : 'error', body: '', ms: Date.now() - t };
  } finally {
    clearTimeout(tm);
  }
}

function readJson(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 20000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const key = process.env.RELAY_KEY || '';

  if (req.method === 'GET' && req.query && req.query.ping) {
    const dummyPost = { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=authorization_code&client_id=x&code=x' };
    const dummyGet = { method: 'GET', headers: { Authorization: 'Bearer x' } };
    const out = await Promise.all([...ALLOW].map(async (u) => {
      const r = await timed(u, u.includes('token') ? dummyPost : dummyGet);
      return { url: u, status: r.status, ms: r.ms };
    }));
    return res.status(200).json({ ok: true, region: process.env.VERCEL_REGION || '', keySet: !!key, ping: out });
  }

  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method' });
  if (key && req.headers['x-relay-key'] !== key) return res.status(403).json({ ok: false, error: 'key' });

  const j = await readJson(req);
  if (!ALLOW.has(j.url)) return res.status(400).json({ ok: false, error: 'url' });
  const method = j.method === 'GET' ? 'GET' : 'POST';
  const headers = {};
  for (const [k, v] of Object.entries(j.headers || {})) {
    if (/^(content-type|accept|authorization)$/i.test(k) && typeof v === 'string') headers[k] = v;
  }
  const r = await timed(j.url, { method, headers, body: method === 'POST' ? String(j.body || '') : undefined });
  if (typeof r.status !== 'number') return res.status(504).json({ ok: false, error: r.status, ms: r.ms });
  return res.status(200).json({ ok: true, status: r.status, body: r.body, ms: r.ms });
}
