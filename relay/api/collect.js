/*
 * 서치잡 수집 중계 서버 (Vercel, 서울) — 2026-12-15 대표님 지시
 * =====================================================================
 *
 * 왜 있나
 *   워크데이(Workday) 다수 기업·더존ICT그룹·다우기술이 2026-12-02 무렵부터
 *   깃허브 액션(해외 서버)에서 보내는 수집 요청만 막기 시작했습니다.
 *   2026-12-15 대표님이 직접 같은 주소를 국내 접속(휴대폰·PC)으로 열어
 *   전부 정상 응답을 확인했습니다 — 국내/해외 접속 여부로 거르는 것이지,
 *   헤더나 자동화 여부를 보는 것이 아니라는 뜻입니다.
 *
 *   그래서 이 세 곳만, 지금 수집기가 쓰는 헤더·User-Agent 를 그대로 두고
 *   보내는 위치만 서울로 옮깁니다. 사람인 척 꾸미는 것이 아니라
 *   서치잡이 원래 한국 서비스이니 한국에서 보내는 것뿐입니다.
 *
 * 하는 일
 *   POST 로 { url, method, headers, body } 를 받아 그대로 그 주소에
 *   보내고 응답(상태 코드·본문)을 그대로 돌려줍니다. 아무것도 저장하지
 *   않고, 로그에 요청 내용을 남기지 않습니다.
 *
 * 지키는 것
 *   - 아래 ALLOW_SUFFIX 에 적은 세 곳의 호스트 말고는 보내지 않습니다.
 *     (워크데이는 기업마다 하위도메인이 달라 접미사로 검사합니다)
 *   - 헤더는 화이트리스트(HEADER_OK)에 있는 것만 그대로 전달합니다.
 *     수집기가 보내는 User-Agent·Accept 등은 지금 코드 그대로입니다 —
 *     이 서버가 따로 브라우저처럼 꾸미지 않습니다.
 *   - 환경 변수 COLLECT_RELAY_KEY 가 있으면, 같은 값을 x-collect-key
 *     머리글로 보낸 요청(= 깃허브 액션)만 받습니다.
 *
 * 점검
 *   GET /api/collect?ping=1 — 이 서버가 실행 중인 리전을 돌려줍니다.
 *
 * 서치잡 쪽 사용처: scripts/relay_client.py 의 relay_request().
 */

const ALLOW_SUFFIX = [
  '.myworkdayjobs.com',
  'recruit.douzone.com',
  'recruit.daou.co.kr',
  // 2026-12-15 대표님 지시: 나인하이어도 헤더를 바꾸지 않고 서울에서 보냅니다.
  // 나인하이어 기본 주소와, 회사가 자기 도메인을 연결한 채용 사이트들입니다
  // (companies.json 의 ninehire 회사 domain 값과 같아야 합니다).
  '.ninehire.site',
  'apr-careers.com',
  'career.megazone.com',
  'recruit.boryung.co.kr',
  'careers.ildong.com',
  'career.kohyoung.com',
  'recruit.livsmed.com',
  'clobotroas-recruit.com',
  // 2026-12-22 대표님 지시("우리 국내 중계 서버로 하면 되잖아"): 아래 세 곳이
  // 12-17~18 부터 깃허브 액션(해외)에서 보내는 요청을 사이트 첫 화면까지
  // 403·인증서 오류로 막습니다. 헤더는 그대로 두고 보내는 위치만 서울로 옮깁니다.
  'www.woorifg.com',
  'join.poongsan.co.kr',
  'recruit.sfa.co.kr',
  // 2026-12-22: 목록 API 가 424 를 돌려줘, 국내에서 물으면 다른지 확인하려고 추가.
  'ecoprorecruit.co.kr',
];

// 수집기가 실제로 보내는 헤더만 통과시킵니다. 그 외(예: Host, Cookie)는
// 이 서버가 대상 주소에 맞춰 알아서 넣어야 하므로 받지 않습니다.
const HEADER_OK = new Set([
  'user-agent', 'accept', 'accept-language', 'accept-encoding',
  'content-type', 'referer', 'x-workday-client', 'cache-control',
]);

const WAIT_MS = 25000;

function pickHeaders(h) {
  const out = {};
  for (const [k, v] of Object.entries(h || {})) {
    if (HEADER_OK.has(k.toLowerCase()) && typeof v === 'string') out[k] = v;
  }
  return out;
}

function hostAllowed(urlStr) {
  let host;
  try {
    host = new URL(urlStr).hostname.toLowerCase();
  } catch {
    return false;
  }
  // 점(.) 경계까지 맞아야 합니다. 글자 끝만 보면 'evil-apr-careers.com' 처럼
  // 허용 주소로 끝나는 남의 주소도 통과합니다 (2026-12-22 코드 점검).
  return ALLOW_SUFFIX.some((suf) => {
    const base = suf.replace(/^\./, '');
    return host === base || host.endsWith(`.${base}`);
  });
}

async function timed(url, init) {
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), WAIT_MS);
  const t = Date.now();
  try {
    const r = await fetch(url, { ...init, signal: ac.signal, redirect: 'follow' });
    const buf = Buffer.from(await r.arrayBuffer());
    return {
      status: r.status,
      bodyBase64: buf.toString('base64'),
      contentType: r.headers.get('content-type') || '',
      ms: Date.now() - t,
    };
  } catch (e) {
    // fetch 는 이유를 cause 에 담습니다. 'fetch failed' 만으로는 인증서 문제인지
    // 접속 거부인지 알 수 없어 함께 돌려줍니다 (2026-12-22).
    const why = e && e.cause && (e.cause.code || e.cause.message);
    const msg = String(e && e.message || e) + (why ? ` (${why})` : '');
    return { status: 0, error: ac.signal.aborted ? 'timeout' : msg, ms: Date.now() - t };
  } finally {
    clearTimeout(tm);
  }
}

function readJson(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 2_000_000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const key = process.env.COLLECT_RELAY_KEY || '';

  if (req.method === 'GET' && req.query && req.query.ping) {
    return res.status(200).json({ ok: true, region: process.env.VERCEL_REGION || '', keySet: !!key });
  }

  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method' });
  if (key && req.headers['x-collect-key'] !== key) return res.status(403).json({ ok: false, error: 'key' });

  const j = await readJson(req);
  if (typeof j.url !== 'string' || !hostAllowed(j.url)) {
    return res.status(400).json({ ok: false, error: 'url' });
  }
  const method = j.method === 'POST' ? 'POST' : 'GET';
  const headers = pickHeaders(j.headers);
  const bodyBase64 = typeof j.bodyBase64 === 'string' ? j.bodyBase64 : '';

  const r = await timed(j.url, {
    method,
    headers,
    body: method === 'POST' ? Buffer.from(bodyBase64, 'base64') : undefined,
  });
  if (!r.status) return res.status(504).json({ ok: false, error: r.error || 'unreachable', ms: r.ms });
  return res.status(200).json({ ok: true, status: r.status, bodyBase64: r.bodyBase64, contentType: r.contentType, ms: r.ms });
}
