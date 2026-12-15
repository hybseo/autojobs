/*
 * 소셜 로그인 (카카오 · 네이버 · 구글)
 * =====================================================================
 * 흐름
 *   1) /auth/{업체}/start      → 업체의 로그인 화면으로 보냄 (state 값을 쿠키에 적어 둠)
 *   2) 업체가 /auth/{업체}/callback?code=…&state=… 로 돌려보냄
 *   3) state 가 쿠키와 같은지 확인 → code 를 토큰으로 바꿈 → 회원 번호·별명을 받음
 *   4) 우리 DB 에 회원을 만들거나 찾고, 로그인 쿠키를 심어 /my/ 로 보냄
 *
 * 업체별 키가 환경변수에 없으면 그 업체는 "준비 중" 으로 보입니다(enabledProviders).
 * 키 이름은 {대문자업체}_CLIENT_ID, {대문자업체}_CLIENT_SECRET 입니다.
 *
 * 받는 정보는 회원 번호와 별명뿐입니다. 이메일은 요청하지 않습니다.
 */
import { cookie, parseCookies, randomToken, safeNext, sha256Hex, now } from './util.js';

export const PROVIDERS = {
  kakao: {
    label: '카카오',
    authorize: 'https://kauth.kakao.com/oauth/authorize',
    token: 'https://kauth.kakao.com/oauth/token',
    me: 'https://kapi.kakao.com/v2/user/me',
    scope: 'profile_nickname',
    parse: (j) => ({
      uid: String(j.id),
      nickname: j.kakao_account?.profile?.nickname || j.properties?.nickname || '',
    }),
  },
  naver: {
    label: '네이버',
    authorize: 'https://nid.naver.com/oauth2.0/authorize',
    token: 'https://nid.naver.com/oauth2.0/token',
    me: 'https://openapi.naver.com/v1/nid/me',
    scope: '',
    parse: (j) => ({
      uid: String(j.response?.id || ''),
      nickname: j.response?.nickname || j.response?.name || '',
    }),
  },
  google: {
    label: '구글',
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    me: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid profile',
    parse: (j) => ({ uid: String(j.sub || ''), nickname: j.name || j.given_name || '' }),
  },
};

// 2026-12-01 대표님: 로그인 상태 유지. 1년짜리 로그인을 주고, 사이트에 올 때마다(하루 한 번) 다시 1년으로 늘립니다.
// 그래서 1년 동안 한 번도 안 오지 않는 한 로그아웃을 누르기 전까지 로그인이 풀리지 않습니다. (전에는 처음 로그인부터 30일)
const SESSION_DAYS = 365;

export function enabledProviders(env) {
  return Object.keys(PROVIDERS).filter((p) => {
    const P = p.toUpperCase();
    return env[`${P}_CLIENT_ID`] && env[`${P}_CLIENT_SECRET`];
  });
}

/* 로그인 완료 후 돌아올 주소. 실제 사이트 주소 또는 지금 요청의 주소. */
export const originOf = (req, env) => (env.SITE_ORIGIN || new URL(req.url).origin).replace(/\/$/, '');

const isLocal = (origin) => /^http:\/\/(localhost|127\.0\.0\.1)/.test(origin);

/*
 * 로그인 업체(카카오·네이버·구글)에 묻는 요청의 제한 시간 (2026-12-01 대표님 지시).
 * 동의 화면까지 1분 정도 걸린다는 제보가 있었습니다. 업체 응답이 늦으면 방문자가
 * 1분씩 빈 화면을 보게 되므로, 10초가 넘으면 끊고 「다시 시도해 주세요」로 보냅니다.
 */
/*
 * 2026-12-01 원인 확인: 서치잡 서버(Cloudflare)에서 카카오·네이버 주소로 보내는 요청이
 * 가끔 응답 없이 멈춥니다. 같은 주소를 연달아 물어보면 1초 안에 오기도 하고 8초가 넘어도
 * 안 오기도 했습니다(구글은 항상 0.1초). 멈춘 연결은 1분쯤 지나야 풀려서, 대표님이 본
 * 「동의 화면까지 1분」이 이것이었습니다.
 *
 * 처음에는 5초씩 차례로 3번 묻게 했다가(같은 날) 아래 「겹쳐 묻기」로 바꿨습니다.
 */
/*
 * 2026-12-01 두 번째 손질: 5초씩 차례로 3번 묻는 방식으로는 네이버가 계속 실패했습니다
 * (카카오 프로필 12.7초, 네이버 토큰 15초 실패). 그래서 「겹쳐 묻기」로 바꿉니다.
 *
 *   0초에 첫 요청 → 1.5초 안에 답이 없으면 두 번째 요청을 새 연결로 추가 → 또 1.5초마다 추가
 *   (최대 6개). 먼저 성공(200)한 답을 쓰고 나머지는 끊습니다. 전체 15초가 넘으면 포기.
 *
 * 멈춘 연결이 풀리기를 기다리지 않고 새 연결을 계속 열어 보는 것입니다.
 * 토큰 요청은 같은 code 로 한 번만 성공하므로, 겹친 요청 중 하나만 200 이고 나머지는 400 이
 * 됩니다. 그래서 200 을 하나라도 받으면 그것을 쓰고, 200 이 없을 때만 400 답을 돌려줍니다.
 */
const HEDGE_EVERY_MS = 1500;
const HEDGE_MAX = 6;
const HEDGE_TOTAL_MS = 15000;
class SlowProvider extends Error {}

/*
 * 2026-12-01 세 번째 손질 — 토큰 요청은 겹쳐 묻지 않습니다.
 * 기록을 보니 겹쳐 물은 토큰 요청이 모두 400 으로 끝났습니다(카카오 10:15, 네이버 10:14).
 * 첫 요청은 업체에 「닿아서」 code 를 써 버렸는데 그 답만 늦게 오는 것이었고, 뒤에 보낸
 * 요청들은 「이미 쓴 code」라 400 이 됐습니다. 즉 멈추는 곳은 연결이 아니라 업체의 답이
 * 돌아오는 길입니다. 그래서 토큰은 한 번만 보내고 답을 오래(60초) 기다립니다.
 * 회원정보(프로필)는 몇 번 물어도 되는 요청이라 겹쳐 묻기를 그대로 씁니다.
 */
const TOKEN_WAIT_MS = 60000;
async function fetchOnce(url, opts, info) {
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), TOKEN_WAIT_MS);
  if (info) info.tries = 1;
  try {
    return await fetch(url, { ...opts, signal: ac.signal });
  } catch (e) {
    if (ac.signal.aborted) throw new SlowProvider('timeout');
    throw e;
  } finally {
    clearTimeout(tm);
  }
}

/*
 * 중계 서버로 묻기 (2026-12-01 대표님 지시 — 2번 방안).
 * relay/api/relay.js (Vercel, 서울) 가 카카오·네이버에 대신 묻고 답을 그대로 돌려줍니다.
 * env.RELAY_URL 이 없으면(스위치 꺼짐) 지금처럼 직접 묻습니다.
 * 중계 서버가 답을 못 주면(꺼짐·오류·시간 초과) 그 자리에서 직접 묻기로 넘어갑니다.
 * 회원 데이터베이스·쿠키·동의 화면은 전혀 관계없습니다 — 바뀌는 것은 통신하는 길뿐입니다.
 */
const RELAY_PROVIDERS = new Set(['kakao', 'naver']);
const RELAY_WAIT_MS = 20000;
async function relayFetch(env, url, opts, info) {
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), RELAY_WAIT_MS);
  try {
    const r = await fetch(env.RELAY_URL, {
      method: 'POST',
      signal: ac.signal,
      headers: { 'Content-Type': 'application/json', ...(env.RELAY_KEY ? { 'x-relay-key': env.RELAY_KEY } : {}) },
      body: JSON.stringify({ url, method: opts.method || 'GET', headers: opts.headers || {}, body: opts.body || '' }),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.ok || typeof j.status !== 'number') return null;
    if (info) info.via = 'relay';
    return new Response(j.body, { status: j.status, headers: { 'Content-Type': 'application/json' } });
  } catch {
    return null;
  } finally {
    clearTimeout(tm);
  }
}
const useRelay = (env, provider) => !!env.RELAY_URL && RELAY_PROVIDERS.has(provider);

function fetchT(url, opts, info) {
  return new Promise((resolve, reject) => {
    const acs = [];
    let started = 0;
    let pending = 0;
    let done = false;
    let lastBad = null;
    let lastErr = null;
    const timers = [];
    const finish = (fn, v) => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      acs.forEach((ac) => { try { ac.abort(); } catch { /* 무시 */ } });
      if (info) info.tries = started;
      fn(v);
    };
    const launch = () => {
      if (done || started >= HEDGE_MAX) return;
      started++;
      pending++;
      const ac = new AbortController();
      acs.push(ac);
      // 답(성공이든 아니든)이 왔는데 기다리는 다른 요청이 없으면 그 답으로 끝냅니다.
      // 진짜 오류(잘못된 code 등)를 6번씩 되묻지 않게 하려는 것입니다.
      fetch(url, { ...opts, signal: ac.signal }).then((r) => {
        pending--;
        if (r.ok) { acs.splice(acs.indexOf(ac), 1); return finish(resolve, r); }
        lastBad = r;
        if (!pending) finish(resolve, r);
      }, (e) => {
        pending--;
        if (!ac.signal.aborted) lastErr = e;
        if (!pending && (lastBad || lastErr)) finish(lastBad ? resolve : reject, lastBad || lastErr);
      });
      if (started < HEDGE_MAX) timers.push(setTimeout(launch, HEDGE_EVERY_MS));
    };
    timers.push(setTimeout(() => finish(lastBad ? resolve : reject, lastBad || new SlowProvider('timeout')), HEDGE_TOTAL_MS));
    launch();
  });
}

/* 로그인 단계별 걸린 시간을 남깁니다 (2026-12-01). 개인정보는 넣지 않습니다.
   Cloudflare 요청 기록(console)과 데이터베이스(login_timings) 두 곳에 남깁니다. */
async function logTiming(env, row) {
  try { console.log(JSON.stringify({ kind: 'login_timing', ...row })); } catch { /* 무시 */ }
  try {
    await env.DB.prepare(
      `INSERT INTO login_timings (at, provider, outcome, at_provider_ms, token_ms, profile_ms, db_ms, total_ms, new_user)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
    ).bind(now(), row.provider, row.outcome, row.atProviderMs ?? null, row.tokenMs ?? null,
      row.profileMs ?? null, row.dbMs ?? null, row.totalMs ?? null, row.newUser == null ? null : (row.newUser ? 1 : 0)).run();
  } catch { /* 기록 실패는 로그인에 영향 주지 않습니다 */ }
}

export function startLogin(req, env, provider) {
  const cfg = PROVIDERS[provider];
  const P = provider.toUpperCase();
  const origin = originOf(req, env);
  if (!cfg || !env[`${P}_CLIENT_ID`] || !env[`${P}_CLIENT_SECRET`]) {
    return Response.redirect(`${origin}/my/?err=not_ready`, 302);
  }
  const url = new URL(req.url);
  const state = randomToken(24);
  const next = safeNext(url.searchParams.get('next') || '/my/');
  const params = new URLSearchParams({
    client_id: env[`${P}_CLIENT_ID`],
    redirect_uri: `${origin}/auth/${provider}/callback`,
    response_type: 'code',
    state,
  });
  if (cfg.scope) params.set('scope', cfg.scope);
  if (provider === 'google') params.set('prompt', 'select_account');
  const headers = new Headers({ Location: `${cfg.authorize}?${params}` });
  headers.append(
    'Set-Cookie',
    // t0: 업체 화면으로 보낸 시각(ms). 돌아왔을 때 업체 화면에서 머문 시간을 잽니다.
    cookie('sj_oauth', JSON.stringify({ state, provider, next, t0: Date.now() }), { maxAge: 600, secure: !isLocal(origin) }),
  );
  headers.set('Cache-Control', 'no-store');
  return new Response(null, { status: 302, headers });
}

async function exchangeCode(cfg, provider, env, origin, code, state, info) {
  // (아래 요청 본문을 만든 뒤 중계 서버 → 직접 순서로 보냅니다)
  const P = provider.toUpperCase();
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: env[`${P}_CLIENT_ID`],
    client_secret: env[`${P}_CLIENT_SECRET`],
    redirect_uri: `${origin}/auth/${provider}/callback`,
    code,
  });
  if (provider === 'naver') body.set('state', state);
  const tokenOpts = {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: body.toString(),
  };
  const relayed = useRelay(env, provider) ? await relayFetch(env, cfg.token, tokenOpts, info) : null;
  const r = relayed || await fetchOnce(cfg.token, tokenOpts, info);
  /* 중계 서버가 늦게 답하다 끊긴 뒤 직접 다시 보내면, 그 로그인 코드는 이미 쓰였을 수 있어
     업체가 거절합니다(한 번만 쓰는 코드). 그때는 「처리 실패」가 아니라 「응답이 늦었으니 다시
     시도」로 안내합니다 (2026-12-16 점검). */
  if (!r.ok && useRelay(env, provider) && !relayed) throw new SlowProvider('relay');
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  return j && j.access_token ? j.access_token : null;
}

export async function finishLogin(req, env, provider) {
  const T0 = Date.now();
  const tm = {};
  try {
    return await finishLoginInner(req, env, provider, tm);
  } catch (e) {
    const origin = originOf(req, env);
    const slow = e instanceof SlowProvider;
    tm.outcome = slow ? 'timeout' : `error:${String(e && e.message || e).slice(0, 60)}`;
    return Response.redirect(`${origin}/my/?err=${slow ? 'slow' : 'token'}`, 302);
  } finally {
    tm.totalMs = Date.now() - T0;
    const tries = [tm.via ? `중계:${tm.via}` : '', tm.tokenTries > 1 ? `토큰${tm.tokenTries}회` : '', tm.profileTries > 1 ? `프로필${tm.profileTries}회` : ''].filter(Boolean).join(',');
    if (PROVIDERS[provider]) await logTiming(env, { provider, ...tm, outcome: (tm.outcome || 'ok') + (tries ? `(${tries})` : '') });
  }
}

async function finishLoginInner(req, env, provider, tm) {
  const cfg = PROVIDERS[provider];
  const origin = originOf(req, env);
  const back = (err) => { tm.outcome = err; return Response.redirect(`${origin}/my/?err=${err}`, 302); };
  if (!cfg) return back('bad_provider');

  const url = new URL(req.url);
  if (url.searchParams.get('error')) return back('denied'); // 사용자가 동의 화면에서 취소
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  let saved = null;
  try { saved = JSON.parse(parseCookies(req).sj_oauth || 'null'); } catch { saved = null; }
  if (saved && saved.t0) tm.atProviderMs = Math.max(0, Date.now() - saved.t0);
  if (!code || !state || !saved || saved.state !== state || saved.provider !== provider) return back('state');

  let k = Date.now();
  const ti = {};
  const token = await exchangeCode(cfg, provider, env, origin, code, state, ti).finally(() => { tm.tokenTries = ti.tries; });
  if (useRelay(env, provider)) tm.via = ti.via === 'relay' ? '토큰O' : '토큰X';
  tm.tokenMs = Date.now() - k;
  if (!token) return back('token');
  k = Date.now();
  const pi = {};
  const meOpts = { method: 'GET', headers: { Authorization: `Bearer ${token}` } };
  let meRes;
  try {
    meRes = (useRelay(env, provider) && await relayFetch(env, cfg.me, meOpts, pi)) || await fetchT(cfg.me, meOpts, pi);
  } finally {
    tm.profileTries = pi.tries;
  }
  const me = meRes.ok ? cfg.parse(await meRes.json().catch(() => ({}))) : {};
  tm.profileMs = Date.now() - k;
  if (useRelay(env, provider)) tm.via += pi.via === 'relay' ? '·프로필O' : '·프로필X';
  if (!meRes.ok || !me.uid) return back('profile');

  k = Date.now();
  const t = now();
  const nickname = (me.nickname || '').slice(0, 40) || '회원';
  await env.DB.prepare(
    `INSERT INTO users (provider, provider_uid, nickname, created_at, last_login_at)
     VALUES (?1, ?2, ?3, ?4, ?4)
     ON CONFLICT (provider, provider_uid) DO UPDATE SET last_login_at = ?4`,
  ).bind(provider, me.uid, nickname, t).run();
  const user = await env.DB.prepare('SELECT id, consent_at FROM users WHERE provider = ?1 AND provider_uid = ?2')
    .bind(provider, me.uid).first();
  tm.newUser = !user.consent_at;

  const raw = randomToken(32);
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)')
    .bind(await sha256Hex(raw), user.id, t, t + SESSION_DAYS * 86400).run();
  tm.dbMs = Date.now() - k;
  tm.outcome = 'ok';

  /* 2026-12-16 점검: 약관 동의 전인 회원(처음 가입)을 공고·기업 페이지로 바로 돌려보내면
     동의 화면을 건너뛰어, 누르고 온 알림·찜이 「동의해 주세요」로 거절되고 그 가입 기록은
     다음 날 지워졌습니다. 동의 전이면 마이페이지(동의 화면)를 거쳐 원래 페이지로 돌아갑니다.
     동의를 마치면 member.js finishSignup 이 next 로 보내고, 하려던 일을 그 페이지가 이어서 합니다. */
  const next = safeNext(saved.next);
  const dest = !user.consent_at && !/^\/my\/?(\?|$)/.test(next)
    ? `/my/?next=${encodeURIComponent(next)}`
    : next;
  const headers = new Headers({ Location: `${origin}${dest}` });
  headers.append('Set-Cookie', cookie('sj_sess', raw, { maxAge: SESSION_DAYS * 86400, secure: !isLocal(origin) }));
  /* 화면 표시용 쿠키: 돌아온 페이지가 「방금 로그인했다」를 알아채 머리줄을 마이페이지로 바꿉니다.
     값은 1 뿐이고 회원을 가리키지 않습니다. 화면이 읽자마자 지웁니다(5분 뒤 저절로 사라짐). */
  headers.append('Set-Cookie', cookie('sj_in', '1', { maxAge: 300, secure: !isLocal(origin), httpOnly: false }));
  headers.append('Set-Cookie', cookie('sj_oauth', '', { maxAge: 0, secure: !isLocal(origin) }));
  headers.set('Cache-Control', 'no-store');
  return new Response(null, { status: 302, headers });
}

/* 요청의 로그인 쿠키로 회원을 찾습니다. 없거나 만료면 null. */
export async function currentUser(req, env) {
  const raw = parseCookies(req).sj_sess;
  if (!raw) return null;
  const hash = await sha256Hex(raw);
  const row = await env.DB.prepare(
    `SELECT u.id, u.nickname, u.provider, u.consent_at, s.expires_at, s.token_hash
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?1`,
  ).bind(hash).first();
  if (!row || row.expires_at < now()) return null;
  return { id: row.id, nickname: row.nickname, provider: row.provider, consented: !!row.consent_at, hash, raw, exp: row.expires_at };
}

/* 로그인 늘리기 (2026-12-01). 마지막으로 늘린 지 하루가 지났으면 만료를 오늘부터 SESSION_DAYS 일로 다시 잡고,
   회원의 last_login_at 도 오늘로 바꿉니다(1년 미접속 회원 정리가 「마지막으로 온 날」 기준이 되도록).
   새 쿠키(Set-Cookie 값)를 돌려주고, 늘릴 필요가 없으면 null. */
export async function renewSession(req, env, user) {
  if (!user || !user.raw) return null;
  const t = now();
  if (user.exp - t > (SESSION_DAYS - 1) * 86400) return null;
  await env.DB.batch([
    env.DB.prepare('UPDATE sessions SET expires_at = ?1 WHERE token_hash = ?2').bind(t + SESSION_DAYS * 86400, user.hash),
    env.DB.prepare('UPDATE users SET last_login_at = ?1 WHERE id = ?2').bind(t, user.id),
  ]);
  return cookie('sj_sess', user.raw, { maxAge: SESSION_DAYS * 86400, secure: !isLocal(originOf(req, env)) });
}

export async function logout(req, env) {
  const raw = parseCookies(req).sj_sess;
  if (raw) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(await sha256Hex(raw)).run();
  const origin = originOf(req, env);
  return cookie('sj_sess', '', { maxAge: 0, secure: !isLocal(origin) });
}
