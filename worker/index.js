/*
 * 서치잡 회원 기능 서버 (Cloudflare Worker)
 * =====================================================================
 * 이 서버는 /api/* · /auth/* 주소와, 정적 파일이 없는 주소(404)만 받습니다.
 * wrangler.jsonc 의 assets.run_worker_first 가 /api/* · /auth/* 만 서버로 먼저 보내고,
 * 나머지(공고·기업·산업 페이지 전부)는 서버를 거치지 않고 정적 파일로 나갑니다.
 * 정적 파일이 없는 주소만 서버로 옵니다(assets.not_found_handling = "none").
 * 그래서 일반 방문이 Worker 무료 한도(하루 10만 건)에 잡히지 않습니다.
 *
 * 주소 목록
 *   GET  /auth/{kakao|naver|google}/start       로그인 시작
 *   GET  /auth/{…}/callback                      로그인 마무리 (업체가 돌려보냄)
 *   POST /auth/logout                            로그아웃
 *   GET  /api/me                                 내 정보 + 팔로우·찜·저장검색·알림함
 *   POST /api/consent                            약관·개인정보 동의
 *   POST /api/follow  {slug, name, on}           기업 팔로우 켜기/끄기
 *   POST /api/bookmark {id, title, company, on}  공고 찜 켜기/끄기
 *   POST /api/search  {q, ind, on}               검색 저장 켜기/끄기
 *   POST /api/keyword                            내 키워드(산업·직무·태그, 최대 3개) 등록·해제
 *   POST /api/alert-prefs                        내 키워드 알림의 지역·경력 조건
 *   POST /api/push/subscribe | /api/push/unsubscribe
 *   POST /api/alerts/read                        알림함 비우기
 *   POST /api/account/delete                     회원 탈퇴
 *   POST /api/internal/new-jobs                  (비밀키) 새 공고 → 알림 대상 찾기
 *   POST /api/internal/flush                     (비밀키) 쌓인 알림을 폰으로 보내기
 *   POST /api/internal/stats                     (비밀키) 회원 수 통계(숫자만, 이름·별명 없음)
 *   GET  /api/level                              레벨 진단 화면 상태(로그인·동의·지난 입력·기록·이메일)
 *   GET  /api/level/run?id=                      지난 진단 한 회차(결과 화면 다시 보기)
 *   GET  /api/level/verify                       (예전 확인 메일 링크 — 레벨 진단 화면으로 보냄)
 *   POST /api/level/consent | save | delete      레벨 진단 저장 동의 · 저장 · 기록 삭제
 *   POST /api/level/email | email/remove | send  결과 메일 받기(주소 기억+발송)·주소 삭제·기억한 주소로 보내기
 *   POST /api/error-report                       오류 신고·화면 오류 자동 기록 (로그인 불필요)
 *   POST /api/error-report/note                  방금 보낸 오류 신고에 한마디 덧붙이기 (1시간 안)
 *   POST /api/internal/error-reports             (비밀키) 최근 오류 신고 내용 — 매일 점검용
 *
 * 필요한 설정은 docs 의 「회원기능 설정 안내」 에 있습니다.
 *
 * 없는 주소 (2026-12-15 추가, 2026-12-17 바꿈, 대표님 승인)
 *   정적 파일이 없을 때만 이 서버로 옵니다. /job/{id}/ 이면
 *   dist/job-moves.json(scripts/build_redirects.mjs 가 만듦)을 보고, 보관 기간이
 *   끝나 지운 공고면 그 회사 페이지로 301 을 보냅니다. 그 밖에는 404 화면
 *   (dist/404.html)을 404 로 돌려줍니다.
 *
 *   2026-12-15~16 에는 /job/* 전부를 서버가 먼저 받았습니다(run_worker_first).
 *   그러자 공고 상세 방문 전부가 Worker 요청으로 세어져, 구글이 12-17 메일로
 *   공고 상세의 서버 오류(5xx)를 알렸습니다(예: /job/greeting-vwsai-188443/,
 *   지금은 정상). 무료 한도를 넘으면 run_worker_first 주소는 429 를 받고,
 *   구글은 429 를 서버 오류로 셉니다. 그래서 있는 공고 페이지는 서버를
 *   거치지 않게 되돌리고, 없는 주소만 서버가 받게 바꿨습니다.
 */
import { ensureSchema } from './schema.js';
import {
  PROVIDERS, enabledProviders, startLogin, finishLogin, currentUser, renewSession, logout, originOf,
} from './auth.js';
import { pushReady, sendPush } from './push.js';
import { json, fail, now, clean, safeEqual, allowedPushEndpoint, sha256Hex, randomToken } from './util.js';
import { cleanPrefs, fromRow, passes } from './prefs.js';
import { matcher, slugWords } from '../src/search.js';
import { levelState, levelConsent, levelSave, levelDelete, levelPurgeStatements, levelEmail, levelVerify, levelRun, levelSend, levelEmailRemove, levelStats } from './level.js';

const MAX_FOLLOWS = 200;
const MAX_BOOKMARKS = 500;
const MAX_SEARCHES = 20;
const MAX_DEVICES = 10; // 한 회원이 알림을 받을 수 있는 기기 수. 넘으면 가장 오래된 기기부터 지웁니다.
const FLUSH_BATCH = 20; // 한 번에 보낼 사람 수 (Worker 무료 한도: 바깥 호출 50회/실행)

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    // /api/* · /auth/* 가 아니면 정적 파일이 없는 주소입니다 (2026-12-17).
    // 지운 공고면 회사 페이지로 넘겨보내고, 아니면 404 화면을 줍니다.
    if (!path.startsWith('/api/') && !path.startsWith('/auth/')) return notFound(req, env, url);
    // 처리 함수를 await 해야 그 안에서 난 오류도 아래 catch 가 잡아 기록합니다 (2026-12-16 점검).
    try {
      if (!env.DB) return await fail(503, '회원 기능이 아직 켜지지 않았습니다.');
      await ensureSchema(env.DB);

      // ── 로그인 ──
      let m = path.match(/^\/auth\/(kakao|naver|google)\/(start|callback)$/);
      if (m && req.method === 'GET') {
        return await (m[2] === 'start' ? startLogin(req, env, m[1]) : finishLogin(req, env, m[1]));
      }
      if (path === '/auth/logout' && req.method === 'POST') {
        if (!sameOrigin(req, env)) return await fail(403, 'origin');
        // 약관에 동의하지 않고 나가는 사람의 회원번호·별명은 바로 지웁니다.
        const leaving = await currentUser(req, env);
        if (leaving && !leaving.consented) await purgeUser(env, leaving.id);
        const clear = await logout(req, env);
        return await json({ ok: true }, 200, { 'Set-Cookie': clear });
      }

      if (path.startsWith('/api/internal/')) return await internal(req, env, path);

      // ── 내 정보 (로그인 전에도 호출: 어떤 로그인이 열려 있는지 알려 줌) ──
      if (path === '/api/me' && req.method === 'GET') return await me(req, env);
      // 레벨 진단: 화면 상태(로그인 전에도 호출 — 로그인 안내를 띄우려고), 이메일 확인 링크
      if (path === '/api/level' && req.method === 'GET') return await levelState(env, await currentUser(req, env));
      if (path === '/api/level/verify' && req.method === 'GET') return await levelVerify(req, env);
      if (path === '/api/level/run' && req.method === 'GET') return await levelRun(env, await currentUser(req, env), url.searchParams.get('id'));

      // 이하 쓰기 요청은 같은 사이트에서 온 것만 받습니다.
      if (req.method !== 'POST') return await fail(405, 'method');
      if (!sameOrigin(req, env)) return await fail(403, 'origin');

      // 기업 채용담당자의 채용페이지 등록 요청 — 로그인 없이 받습니다.
      if (path === '/api/company-request') return await companyRequest(req, env);
      // 오류 신고 — 로그인 없이 받고, 회원 번호도 받지 않습니다.
      if (path === '/api/error-report') return await errorReport(req, env);
      if (path === '/api/error-report/note') return await errorNote(req, env);
      // 공고별 조회·원문 이동 횟수 — 합계만 셉니다.
      if (path === '/api/hit') return await hit(req, env);

      const user = await currentUser(req, env);
      if (!user) return await fail(401, '로그인이 필요합니다.');

      if (path === '/api/consent') return await consent(env, user);
      if (path === '/api/account/delete') return await deleteAccount(req, env, user);
      // 동의 전에는 팔로우·찜 같은 이용 정보를 저장하지 않습니다(회원번호·별명만 임시로 있음).
      if (!user.consented) return await fail(403, '약관과 개인정보 수집에 동의해 주세요.');

      const body = await req.json().catch(() => ({}));
      if (path === '/api/follow') return await follow(env, user, body);
      if (path === '/api/bookmark') return await bookmark(env, user, body);
      if (path === '/api/search') return await saveSearch(env, user, body);
      if (path === '/api/keyword') return await saveKeyword(env, user, body);
      if (path === '/api/alert-prefs') return await savePrefs(env, user, body);
      if (path === '/api/push/subscribe') return await subscribe(env, user, body);
      if (path === '/api/push/unsubscribe') return await unsubscribe(env, user, body);
      if (path === '/api/alerts/read') return await alertsRead(env, user);
      if (path === '/api/level/consent') return await levelConsent(env, user);
      if (path === '/api/level/save') return await levelSave(env, user, body);
      if (path === '/api/level/delete') return await levelDelete(env, user, body);
      if (path === '/api/level/email') return await levelEmail(req, env, user, body);
      if (path === '/api/level/email/remove') return await levelEmailRemove(env, user);
      if (path === '/api/level/send') return await levelSend(req, env, user, body);
      return await fail(404, 'not found');
    } catch (e) {
      console.error('worker error', e && e.stack ? e.stack : e);
      return fail(500, '일시적인 오류입니다. 잠시 뒤 다시 시도해 주세요.');
    }
  },
};

/* 다른 사이트가 우리 주소로 몰래 요청을 보내는 것을 막습니다. */
function sameOrigin(req, env) {
  const o = req.headers.get('Origin');
  if (!o) return false;
  return o === originOf(req, env) || o === new URL(req.url).origin;
}

async function me(req, env) {
  const providers = enabledProviders(env).map((p) => ({ id: p, label: PROVIDERS[p].label }));
  // 심사 중인 로그인 업체: 버튼만 「심사 중」으로 막습니다. /auth/{업체}/start 주소는 그대로 열려 있어
  // 시험 계정(업체 쪽에 등록된 아이디)은 직접 주소로 로그인할 수 있습니다. 승인되면 이 값을 지웁니다.
  const preview = String(env.PREVIEW_PROVIDERS || '').split(',').map((x) => x.trim()).filter(Boolean);
  const base = { providers, preview, push: pushReady(env), vapid: env.VAPID_PUBLIC_KEY || null };
  const user = await currentUser(req, env);
  if (!user) return json({ ...base, user: null });
  const renewed = await renewSession(req, env, user);
  const hdr = renewed ? { 'Set-Cookie': renewed } : {};
  if (!user.consented) return json({ ...base, user: { nickname: user.nickname, provider: user.provider, consented: false } }, 200, hdr);

  const db = env.DB;
  const [follows, bookmarks, searches, alerts, subs, keywords, alertN, prefs] = await Promise.all([
    db.prepare('SELECT company_slug AS slug, name FROM follows WHERE user_id = ?1 ORDER BY created_at DESC').bind(user.id).all(),
    db.prepare('SELECT job_id AS id, title, company FROM bookmarks WHERE user_id = ?1 ORDER BY created_at DESC').bind(user.id).all(),
    db.prepare('SELECT q, ind FROM saved_searches WHERE user_id = ?1 ORDER BY created_at DESC').bind(user.id).all(),
    db.prepare(
      `SELECT kind, job_id AS id, title, company, reason, created_at AS at FROM alerts
        WHERE user_id = ?1 ORDER BY created_at DESC, id DESC LIMIT 50`,
    ).bind(user.id).all(),
    db.prepare('SELECT COUNT(*) AS n FROM push_subs WHERE user_id = ?1').bind(user.id).first(),
    db.prepare('SELECT kind, value FROM keywords WHERE user_id = ?1 ORDER BY created_at').bind(user.id).all(),
    db.prepare('SELECT COUNT(*) AS n FROM alerts WHERE user_id = ?1').bind(user.id).first(),
    db.prepare('SELECT regions, career, skip_unset FROM alert_prefs WHERE user_id = ?1').bind(user.id).first(),
  ]);
  return json({
    ...base,
    user: { nickname: user.nickname, provider: user.provider, consented: true },
    follows: follows.results,
    bookmarks: bookmarks.results,
    searches: searches.results,
    keywords: keywords.results,
    prefs: fromRow(prefs),
    alerts: alerts.results,
    pushDevices: subs ? subs.n : 0,
    alertCount: alertN ? alertN.n : 0, // 알림함에 쌓인 소식 수(60일) — 알림을 안 켠 회원에게 「켜기」 안내에 씀
  }, 200, hdr);
}

async function consent(env, user) {
  await env.DB.prepare('UPDATE users SET consent_at = ?1 WHERE id = ?2 AND consent_at IS NULL').bind(now(), user.id).run();
  return json({ ok: true });
}

async function count(env, table, userId) {
  const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?1`).bind(userId).first();
  return r ? r.n : 0;
}

async function follow(env, user, b) {
  const slug = clean(b.slug, 80);
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(slug)) return fail(400, 'slug');
  if (b.on) {
    if ((await count(env, 'follows', user.id)) >= MAX_FOLLOWS) return fail(400, `팔로우는 ${MAX_FOLLOWS}곳까지 가능합니다.`);
    await env.DB.prepare('INSERT OR IGNORE INTO follows (user_id, company_slug, name, created_at) VALUES (?1, ?2, ?3, ?4)')
      .bind(user.id, slug, clean(b.name, 80), now()).run();
  } else {
    await env.DB.prepare('DELETE FROM follows WHERE user_id = ?1 AND company_slug = ?2').bind(user.id, slug).run();
  }
  return json({ ok: true });
}

async function bookmark(env, user, b) {
  const id = clean(b.id, 60);
  if (!/^[A-Za-z0-9._-]+$/.test(id)) return fail(400, 'id');
  if (b.on) {
    if ((await count(env, 'bookmarks', user.id)) >= MAX_BOOKMARKS) return fail(400, `찜은 ${MAX_BOOKMARKS}건까지 가능합니다. 마이페이지에서 지난 찜을 삭제해 주세요.`);
    await env.DB.prepare('INSERT OR IGNORE INTO bookmarks (user_id, job_id, title, company, created_at) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(user.id, id, clean(b.title, 200), clean(b.company, 80), now()).run();
  } else {
    await env.DB.prepare('DELETE FROM bookmarks WHERE user_id = ?1 AND job_id = ?2').bind(user.id, id).run();
  }
  return json({ ok: true });
}

async function saveSearch(env, user, b) {
  const q = clean(b.q, 80);
  const ind = clean(b.ind, 40);
  if (!q && !ind) return fail(400, '저장할 검색어나 산업이 없습니다.');
  if (b.on) {
    if ((await count(env, 'saved_searches', user.id)) >= MAX_SEARCHES) return fail(400, `저장 검색은 ${MAX_SEARCHES}개까지 가능합니다.`);
    await env.DB.prepare('INSERT OR IGNORE INTO saved_searches (user_id, q, ind, created_at) VALUES (?1, ?2, ?3, ?4)')
      .bind(user.id, q, ind, now()).run();
  } else {
    await env.DB.prepare('DELETE FROM saved_searches WHERE user_id = ?1 AND q = ?2 AND ind = ?3').bind(user.id, q, ind).run();
  }
  return json({ ok: true });
}

const KW_KINDS = ['ind', 'role', 'tag'];
const MAX_KEYWORDS = 3;

async function saveKeyword(env, user, b) {
  const kind = String(b.kind || '');
  const value = clean(b.value, 40);
  if (!KW_KINDS.includes(kind) || !value) return fail(400, '키워드가 올바르지 않습니다.');
  if (b.on) {
    if ((await count(env, 'keywords', user.id)) >= MAX_KEYWORDS) return fail(400, `내 키워드는 ${MAX_KEYWORDS}개까지 가능합니다.`);
    await env.DB.prepare('INSERT OR IGNORE INTO keywords (user_id, kind, value, created_at) VALUES (?1, ?2, ?3, ?4)')
      .bind(user.id, kind, value, now()).run();
  } else {
    await env.DB.prepare('DELETE FROM keywords WHERE user_id = ?1 AND kind = ?2 AND value = ?3').bind(user.id, kind, value).run();
  }
  return json({ ok: true });
}

async function savePrefs(env, user, b) {
  const p = cleanPrefs(b);
  await env.DB.prepare(
    `INSERT INTO alert_prefs (user_id, regions, career, skip_unset, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT (user_id) DO UPDATE SET regions = ?2, career = ?3, skip_unset = ?4, updated_at = ?5`,
  ).bind(user.id, p.regions.join(','), p.career, p.skipUnset ? 1 : 0, now()).run();
  return json({ ok: true, prefs: p });
}

async function subscribe(env, user, b) {
  const endpoint = clean(b.endpoint, 600);
  const p256dh = clean(b.keys?.p256dh, 200);
  const auth = clean(b.keys?.auth, 100);
  // 알림 서버 주소는 브라우저 회사의 알림 서버만 받습니다 (util.js allowedPushEndpoint 참고).
  if (!allowedPushEndpoint(endpoint) || !p256dh || !auth) return fail(400, 'subscription');
  // 같은 기기를 다른 계정으로 쓰는 경우 주인이 바뀝니다.
  await env.DB.prepare(
    `INSERT INTO push_subs (endpoint, user_id, p256dh, auth, created_at) VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = ?2, p256dh = ?3, auth = ?4, created_at = ?5`,
  ).bind(endpoint, user.id, p256dh, auth, now()).run();
  // 기기가 너무 많으면 오래된 것부터 지웁니다.
  await env.DB.prepare(
    `DELETE FROM push_subs WHERE user_id = ?1 AND endpoint NOT IN
       (SELECT endpoint FROM push_subs WHERE user_id = ?1 ORDER BY created_at DESC, rowid DESC LIMIT ?2)`,
  ).bind(user.id, MAX_DEVICES).run();
  return json({ ok: true });
}

async function unsubscribe(env, user, b) {
  const endpoint = clean(b.endpoint, 600);
  await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?1 AND user_id = ?2').bind(endpoint, user.id).run();
  return json({ ok: true });
}

async function alertsRead(env, user) {
  await env.DB.prepare('DELETE FROM alerts WHERE user_id = ?1').bind(user.id).run();
  return json({ ok: true });
}

// 회원 한 명의 모든 기록 삭제 (탈퇴·동의 없이 나감 공용)
async function purgeUser(env, id) {
  const db = env.DB;
  await db.batch([
    db.prepare('DELETE FROM push_subs WHERE user_id = ?1').bind(id),
    db.prepare('DELETE FROM alerts WHERE user_id = ?1').bind(id),
    db.prepare('DELETE FROM saved_searches WHERE user_id = ?1').bind(id),
    db.prepare('DELETE FROM keywords WHERE user_id = ?1').bind(id),
    db.prepare('DELETE FROM alert_prefs WHERE user_id = ?1').bind(id),
    db.prepare('DELETE FROM bookmarks WHERE user_id = ?1').bind(id),
    db.prepare('DELETE FROM follows WHERE user_id = ?1').bind(id),
    ...levelPurgeStatements(db, id),
    db.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(id),
    db.prepare('DELETE FROM users WHERE id = ?1').bind(id),
  ]);
}

async function deleteAccount(req, env, user) {
  const id = user.id;
  const db = env.DB;
  await db.batch([
    db.prepare('DELETE FROM push_subs WHERE user_id = ?1').bind(id),
    db.prepare('DELETE FROM alerts WHERE user_id = ?1').bind(id),
    db.prepare('DELETE FROM saved_searches WHERE user_id = ?1').bind(id),
    db.prepare('DELETE FROM keywords WHERE user_id = ?1').bind(id),
    db.prepare('DELETE FROM alert_prefs WHERE user_id = ?1').bind(id),
    db.prepare('DELETE FROM bookmarks WHERE user_id = ?1').bind(id),
    db.prepare('DELETE FROM follows WHERE user_id = ?1').bind(id),
    ...levelPurgeStatements(db, id),
    db.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(id),
    db.prepare('DELETE FROM users WHERE id = ?1').bind(id),
  ]);
  const clear = await logout(req, env);
  return json({ ok: true }, 200, { 'Set-Cookie': clear });
}

// ───────────────────────── 알림 만들기·보내기 (GitHub 가 호출) ─────────────────────────

async function internal(req, env, path) {
  if (req.method !== 'POST') return fail(405, 'method');
  const given = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!env.NOTIFY_SECRET || !safeEqual(given, env.NOTIFY_SECRET)) return fail(401, 'unauthorized');
  const body = await req.json().catch(() => ({}));
  if (path === '/api/internal/new-jobs') return newJobs(env, body);
  if (path === '/api/internal/flush') return flush(env);
  if (path === '/api/internal/stats') return stats(env);
  if (path === '/api/internal/error-reports') return errorReportsDump(env, body);
  return fail(404, 'not found');
}

/*
 * 새로 올라온 공고와 마감 임박 공고를 받아 알림함에 넣습니다.
 *   body.fresh  [{id, title, co, slug, ind:[…], role, tag, loc, place, car}]  새 공고
 *   body.closing [{id, title, co, days}]          마감 3일 이내 공고
 * 같은 공고를 두 번 보내와도 processed_jobs / alerts 의 UNIQUE 로 한 번만 처리됩니다.
 */
async function newJobs(env, b) {
  const db = env.DB;
  const t = now();
  const fresh = Array.isArray(b.fresh) ? b.fresh.slice(0, 2000) : [];
  const closing = Array.isArray(b.closing) ? b.closing.slice(0, 2000) : [];
  let made = 0;

  // 1) 새 공고 — 이미 처리한 것은 건너뜀
  const seen = new Set();
  if (fresh.length) {
    const ids = fresh.map((j) => String(j.id));
    for (let i = 0; i < ids.length; i += 90) {
      const part = ids.slice(i, i + 90);
      const rs = await db.prepare(`SELECT job_id FROM processed_jobs WHERE job_id IN (${part.map(() => '?').join(',')})`).bind(...part).all();
      rs.results.forEach((r) => seen.add(r.job_id));
    }
  }
  const todo = fresh.filter((j) => !seen.has(String(j.id)));

  if (todo.length) {
    const searches = (await db.prepare('SELECT user_id, q, ind FROM saved_searches').all()).results;
    const kws = (await db.prepare('SELECT user_id, kind, value FROM keywords').all()).results;
    const prefs = new Map((await db.prepare('SELECT user_id, regions, career, skip_unset FROM alert_prefs').all())
      .results.map((r) => [r.user_id, fromRow(r)]));
    const stmts = [];
    const hits = new Map();
    const hitOf = (q) => { if (!hits.has(q)) hits.set(q, matcher(q)); return hits.get(q); };
    for (const j of todo) {
      const id = String(j.id);
      const title = clean(j.title, 200);
      const co = clean(j.co, 80);
      const inds = Array.isArray(j.ind) ? j.ind.map(String) : [];
      // 저장 검색은 사이트의 공고 검색과 같은 범위(제목·회사·직무·기술 태그·근무지)에서 찾습니다.
      // 전에는 제목·회사만 봐서 「백엔드 서울」 같은 검색은 알림이 오지 않았습니다 (2026-12-16 점검).
      const roleList = Array.isArray(j.role) ? j.role.map(String) : [];
      const tagList = Array.isArray(j.tag) ? j.tag.map(String) : [];
      // 맞추는 규칙도 사이트 검색과 같은 파일(src/search.js)을 씁니다 (2026-12-27).
      const cells = [title, co, clean(j.name, 80), clean(j.alias, 120), clean(j.loc, 80), clean(j.car, 20), clean(j.kw, 600)].concat(tagList);
      const spots = `${clean(j.lo, 200)} ${slugWords(clean(j.slug, 80))}`; // 요약의 근무지 칸에서 읽은 동네 이름 (2027-01-01, 사이트 검색과 같게)
      // 팔로우한 기업
      const fs = await db.prepare('SELECT user_id FROM follows WHERE company_slug = ?1').bind(clean(j.slug, 80)).all();
      const targets = new Map(); // user_id → reason
      fs.results.forEach((r) => targets.set(r.user_id, `${co} 팔로우`));
      // 저장 검색: 단어가 모두 들어 있고(q), 산업이 맞으면(ind)
      for (const s of searches) {
        if (targets.has(s.user_id)) continue;
        if (!hitOf(s.q)(cells, roleList, spots, inds, Number(j.y) || 0, clean(j.line, 300))) continue;
        if (s.ind && !inds.includes(s.ind)) continue;
        targets.set(s.user_id, `저장 검색 「${[s.q, s.ind].filter(Boolean).join(' · ')}」`);
      }
      // 내 키워드: 산업·직무·태그 중 하나라도 맞으면 (사람마다 처음 맞은 것 하나만 이유로 적음)
      const roleNames = roleList;
      const tagNames = tagList;
      for (const k of kws) {
        if (targets.has(k.user_id)) continue;
        const hit = k.kind === 'ind' ? inds.includes(k.value)
          : k.kind === 'role' ? roleNames.includes(k.value)
            : tagNames.includes(k.value);
        if (!hit) continue;
        // 회원이 고른 지역·경력 조건 (2026-12-26, worker/prefs.js)
        const pass = passes(prefs.get(k.user_id), { place: clean(j.place, 80), car: clean(j.car, 20) });
        if (pass.ok) targets.set(k.user_id, `내 키워드 「${k.value}」${pass.unset ? ' · 지역 미표기' : ''}`);
      }
      for (const [uid, reason] of targets) {
        stmts.push(db.prepare(
          `INSERT OR IGNORE INTO alerts (user_id, kind, job_id, title, company, reason, created_at, pushed)
           VALUES (?1, 'new', ?2, ?3, ?4, ?5, ?6, 0)`,
        ).bind(uid, id, title, co, reason, t));
      }
      stmts.push(db.prepare('INSERT OR IGNORE INTO processed_jobs (job_id, at) VALUES (?1, ?2)').bind(id, t));
    }
    for (let i = 0; i < stmts.length; i += 80) await db.batch(stmts.slice(i, i + 80));
    made += stmts.length;
  }

  // 2) 마감 임박 — 찜한 사람에게 한 번만
  if (closing.length) {
    const stmts = [];
    for (const j of closing) {
      const id = String(j.id);
      const bs = await db.prepare('SELECT user_id FROM bookmarks WHERE job_id = ?1').bind(id).all();
      const d = Number(j.days);
      const when = d <= 0 ? '오늘 마감' : `${d}일 남음`;
      for (const r of bs.results) {
        stmts.push(db.prepare(
          `INSERT OR IGNORE INTO alerts (user_id, kind, job_id, title, company, reason, created_at, pushed)
           VALUES (?1, 'close', ?2, ?3, ?4, ?5, ?6, 0)`,
        ).bind(r.user_id, id, clean(j.title, 200), clean(j.co, 80), `찜한 공고 · ${when}`, t));
      }
    }
    for (let i = 0; i < stmts.length; i += 80) await db.batch(stmts.slice(i, i + 80));
    made += stmts.length;
  }

  // 3) 오래된 기록 정리: 알림함 60일, 처리 기록 120일, 만료 로그인, 1년 미접속 회원
  await db.batch([
    db.prepare('DELETE FROM alerts WHERE created_at < ?1').bind(t - 60 * 86400),
    db.prepare('DELETE FROM processed_jobs WHERE at < ?1').bind(t - 120 * 86400),
    db.prepare('DELETE FROM sessions WHERE expires_at < ?1').bind(t),
    // 동의하지 않고 하루가 지난 로그인 기록 (회원번호·별명만 있음)
    db.prepare('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE consent_at IS NULL AND last_login_at < ?1)').bind(t - 86400),
    db.prepare('DELETE FROM users WHERE consent_at IS NULL AND last_login_at < ?1').bind(t - 86400),
    /* 오류 신고 30일·등록 요청 1년 — 개인정보처리방침에 적은 기간. 전에는 손으로 돌리는 통계·오류 확인
       작업 때만 지워서, 그 작업을 안 돌리면 약속한 기간을 넘길 수 있었습니다(2026-12-17 문구 점검). */
    db.prepare('DELETE FROM error_reports WHERE created_at < ?1').bind(t - REPORT_KEEP),
    db.prepare('DELETE FROM company_requests WHERE created_at < ?1').bind(t - 365 * 86400),
  ]);
  const old = (await db.prepare('SELECT id FROM users WHERE last_login_at < ?1 LIMIT 50').bind(t - 365 * 86400).all()).results;
  for (const u of old) {
    await db.batch([
      db.prepare('DELETE FROM push_subs WHERE user_id = ?1').bind(u.id),
      db.prepare('DELETE FROM alerts WHERE user_id = ?1').bind(u.id),
      db.prepare('DELETE FROM saved_searches WHERE user_id = ?1').bind(u.id),
      db.prepare('DELETE FROM keywords WHERE user_id = ?1').bind(u.id),
      db.prepare('DELETE FROM alert_prefs WHERE user_id = ?1').bind(u.id),
      db.prepare('DELETE FROM bookmarks WHERE user_id = ?1').bind(u.id),
      db.prepare('DELETE FROM follows WHERE user_id = ?1').bind(u.id),
      ...levelPurgeStatements(db, u.id),
      db.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(u.id),
      db.prepare('DELETE FROM users WHERE id = ?1').bind(u.id),
    ]);
  }
  return json({ ok: true, fresh: fresh.length, handled: todo.length, rows: made, purged: old.length });
}

/*
 * 아직 폰으로 안 보낸 알림을 사람별로 묶어 한 통씩 보냅니다.
 * 한 번 호출에 FLUSH_BATCH 명까지만 처리하고 남았는지(remaining)를 알려 주므로,
 * 호출하는 쪽이 remaining 이 0 이 될 때까지 반복합니다.
 */
async function flush(env) {
  if (!pushReady(env)) return json({ ok: true, skipped: 'push keys not set', remaining: 0 });
  const db = env.DB;
  const users = (await db.prepare(
    `SELECT DISTINCT a.user_id FROM alerts a
       JOIN push_subs p ON p.user_id = a.user_id
      WHERE a.pushed = 0 LIMIT ?1`,
  ).bind(FLUSH_BATCH).all()).results;

  let sent = 0;
  let gone = 0;
  for (const { user_id: uid } of users) {
    const alerts = (await db.prepare(
      'SELECT id, kind, job_id, title, company FROM alerts WHERE user_id = ?1 AND pushed = 0 ORDER BY id LIMIT 30',
    ).bind(uid).all()).results;
    if (!alerts.length) continue;
    const news = alerts.filter((a) => a.kind === 'new');
    const close = alerts.filter((a) => a.kind === 'close');
    const lines = [];
    if (news.length) lines.push(`새 공고 ${news.length}건`);
    if (close.length) lines.push(`마감 임박 ${close.length}건`);
    const first = alerts[0];
    const message = {
      title: 'SEARCHJOB',
      body: `${lines.join(' · ')} — ${first.company ? `${first.company} ` : ''}${first.title}`.slice(0, 160),
      url: alerts.length === 1 ? `/job/${first.job_id}/` : '/my/',
    };
    const subs = (await db.prepare('SELECT endpoint, p256dh, auth FROM push_subs WHERE user_id = ?1 LIMIT 5').bind(uid).all()).results;
    for (const s of subs) {
      const r = await sendPush(s, message, env);
      if (r === 'ok') sent += 1;
      if (r === 'gone') { gone += 1; await db.prepare('DELETE FROM push_subs WHERE endpoint = ?1').bind(s.endpoint).run(); }
    }
    // 보내기를 시도했으면 다시 시도하지 않게 표시합니다(알림함에는 그대로 남음).
    await db.prepare(`UPDATE alerts SET pushed = 1 WHERE user_id = ?1 AND id IN (${alerts.map(() => '?').join(',')})`)
      .bind(uid, ...alerts.map((a) => a.id)).run();
  }
  // 알림을 받을 기기가 없는 사람의 알림은 보낼 곳이 없으니 보낸 것으로 처리합니다.
  await db.prepare(
    'UPDATE alerts SET pushed = 1 WHERE pushed = 0 AND user_id NOT IN (SELECT user_id FROM push_subs)',
  ).run();
  const rem = await db.prepare(
    `SELECT COUNT(DISTINCT a.user_id) AS n FROM alerts a JOIN push_subs p ON p.user_id = a.user_id WHERE a.pushed = 0`,
  ).first();
  return json({ ok: true, sent, gone, remaining: rem ? rem.n : 0 });
}


/*
 * 회원 수 통계 — 숫자만 돌려줍니다(이름·별명·번호는 나가지 않음).
 * 가입자 = 약관에 동의한 회원(consent_at 있음). 동의 전 임시 기록은 pending 으로 따로 셉니다.
 */
/*
 * 기업 채용담당자의 「채용페이지 등록 요청」 (2026-11-13 대표님 지시)
 *
 * 받는 것: 회사명·채용페이지 주소(필수)·담당자 이메일(필수, 결과 회신용)·이름·메모(선택).
 * 막는 것: 자동 입력 프로그램(숨은 칸 website 에 값이 있으면 조용히 성공처럼 답하고 버림),
 *          같은 접속 주소에서 하루 5건 넘게 보내기. 접속 주소는 해시만 저장합니다.
 * 결과는 매일 아침 회원 통계 보고(stats)에 「기업 등록 요청」으로 함께 나갑니다.
 */
const REQ_PER_DAY = 5;
async function companyRequest(req, env) {
  const b = await req.json().catch(() => ({}));
  if (clean(b.website, 200)) return json({ ok: true });   // 숨은 칸 — 사람은 채우지 않습니다
  const company = clean(b.company, 80);
  const url = clean(b.url, 300);
  const email = clean(b.email, 120);
  const name = clean(b.name, 40);
  const message = clean(String(b.message ?? '').replace(/\r?\n/g, ' '), 1000);
  if (company.length < 2) return fail(400, '회사명을 적어 주세요.');
  let u;
  try { u = new URL(url); } catch { u = null; }
  if (!u || !/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return fail(400, '채용페이지 주소를 http(s):// 로 시작하는 전체 주소로 적어 주세요.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, '회신받을 이메일을 확인해 주세요.');
  if (b.agree !== true) return fail(400, '개인정보 수집·이용에 동의해 주세요.');

  const ip = req.headers.get('CF-Connecting-IP') || '';
  const ipHash = ip ? (await sha256Hex(`${ip}|${env.NOTIFY_SECRET || 'searchjob'}`)).slice(0, 32) : '';
  const t = now();
  if (ipHash) {
    const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM company_requests WHERE ip_hash = ?1 AND created_at >= ?2')
      .bind(ipHash, t - 86400).first();
    if (r && r.n >= REQ_PER_DAY) return fail(429, '오늘은 요청을 더 받을 수 없습니다. 내일 다시 보내 주시거나 이메일로 연락해 주세요.');
  }
  await env.DB.prepare(
    'INSERT INTO company_requests (company, career_url, email, name, message, ip_hash, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)',
  ).bind(company, u.href.slice(0, 300), email, name || null, message || null, ipHash || null, t).run();
  return json({ ok: true });
}

/*
 * 공고별 조회(v)·원문 이동(c) 횟수 (2026-12-26 대표님 승인). public/hit.js 가 보냅니다.
 * 날짜·공고별 합계에 1 을 더할 뿐, 회원 번호·접속 주소·브라우저 정보는 읽어서 저장하지 않습니다.
 * 검색로봇·AI 로봇은 세지 않습니다. 형식이 틀리면 조용히 버립니다(화면에 영향 없음).
 */
const HIT_BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|python|curl|wget|facebookexternalhit/i;
async function hit(req, env) {
  const done = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  if (HIT_BOT.test(req.headers.get('User-Agent') || 'bot')) return done();
  const b = await req.json().catch(() => ({}));
  const id = String(b.j || ''); const slug = String(b.c || '');
  if (!/^[A-Za-z0-9_.-]{3,160}$/.test(id) || !/^[a-z0-9-]{1,60}$/.test(slug) || (b.t !== 'v' && b.t !== 'c')) return done();
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const v = b.t === 'v' ? 1 : 0;
  await env.DB.prepare(
    `INSERT INTO job_hits (day, job_id, slug, views, clicks) VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(day, job_id) DO UPDATE SET views = views + ?4, clicks = clicks + ?5`,
  ).bind(day, id, slug, v, 1 - v).run();
  return done();
}

/* 최근 7일(오늘 포함) 합계와 많이 본 회사·공고. */
async function hitStats(db) {
  const from = new Date(Date.now() + 9 * 3600e3 - 6 * 86400e3).toISOString().slice(0, 10);
  const all = async (sql, ...b) => (await db.prepare(sql).bind(...b).all()).results;
  return {
    from,
    days: await all('SELECT day, SUM(views) AS v, SUM(clicks) AS c, COUNT(*) AS jobs FROM job_hits WHERE day >= ?1 GROUP BY day ORDER BY day', from),
    companies: await all('SELECT slug, SUM(views) AS v, SUM(clicks) AS c FROM job_hits WHERE day >= ?1 GROUP BY slug ORDER BY c DESC, v DESC LIMIT 15', from),
    jobs: await all('SELECT job_id AS id, slug, SUM(views) AS v, SUM(clicks) AS c FROM job_hits WHERE day >= ?1 GROUP BY job_id, slug ORDER BY c DESC, v DESC LIMIT 10', from),
  };
}

async function stats(env) {
  const db = env.DB;
  const t = now();
  await db.prepare('DELETE FROM error_reports WHERE created_at < ?1').bind(t - REPORT_KEEP).run();
  // 등록 요청은 1년이 지나면 지웁니다(개인정보처리방침 3번).
  await db.prepare('DELETE FROM company_requests WHERE created_at < ?1').bind(t - 365 * 86400).run();
  const KST = 9 * 3600;
  const dayStart = Math.floor((t + KST) / 86400) * 86400 - KST; // 오늘 0시(한국시간)
  const one = async (sql, ...b) => (await db.prepare(sql).bind(...b).first()) || {};
  const total = await one('SELECT COUNT(*) AS n FROM users WHERE consent_at IS NOT NULL');
  const pending = await one('SELECT COUNT(*) AS n FROM users WHERE consent_at IS NULL');
  const byProv = (await db.prepare('SELECT provider, COUNT(*) AS n FROM users WHERE consent_at IS NOT NULL GROUP BY provider').all()).results;
  const today = await one('SELECT COUNT(*) AS n FROM users WHERE consent_at >= ?1', dayStart);
  const week = await one('SELECT COUNT(*) AS n FROM users WHERE consent_at >= ?1', dayStart - 6 * 86400);
  const active7 = await one('SELECT COUNT(*) AS n FROM users WHERE consent_at IS NOT NULL AND last_login_at >= ?1', t - 7 * 86400);
  const pushUsers = await one('SELECT COUNT(DISTINCT user_id) AS n FROM push_subs');
  const pushDevices = await one('SELECT COUNT(*) AS n FROM push_subs');
  const usersWith = async (table) => (await one(`SELECT COUNT(DISTINCT user_id) AS n FROM ${table}`)).n || 0;
  const rows = async (table) => (await one(`SELECT COUNT(*) AS n FROM ${table}`)).n || 0;
  return json({
    ok: true,
    members: total.n || 0,
    byProvider: Object.fromEntries(byProv.map((r) => [r.provider, r.n])),
    signedUpToday: today.n || 0,
    signedUpLast7Days: week.n || 0,
    loggedInLast7Days: active7.n || 0,
    pendingConsent: pending.n || 0,
    pushUsers: pushUsers.n || 0,
    pushDevices: pushDevices.n || 0,
    usersUsing: {
      follow: await usersWith('follows'),
      bookmark: await usersWith('bookmarks'),
      savedSearch: await usersWith('saved_searches'),
      keyword: await usersWith('keywords'),
      prefs: (await one("SELECT COUNT(*) AS n FROM alert_prefs WHERE regions != '' OR career != ''")).n || 0,
    },
    companyRequests: {
      last24h: (await one('SELECT COUNT(*) AS n FROM company_requests WHERE created_at >= ?1', t - 86400)).n || 0,
      total: (await one('SELECT COUNT(*) AS n FROM company_requests')).n || 0,
      // 최근 7일 요청의 회사명·주소만(이메일·이름은 보고에 넣지 않습니다. D1 콘솔에서 확인).
      recent: (await db.prepare('SELECT company, career_url AS url, created_at AS at FROM company_requests WHERE created_at >= ?1 ORDER BY created_at DESC LIMIT 20')
        .bind(t - 7 * 86400).all()).results,
    },
    level: await levelStats(db, t),
    hits: await hitStats(db),
    // 2026-12-01 점검: 이 서버(Cloudflare)에서 로그인 업체 주소까지 실제로 닿는지, 몇 ms 걸리는지.
    // 가짜 값으로 묻기 때문에 업체는 400/401 을 돌려주는 게 정상입니다(응답이 오는지만 봅니다).
    providerPing: await (async () => {
      const targets = [
        ['kakao_token', 'https://kauth.kakao.com/oauth/token', 'POST'],
        ['kakao_me', 'https://kapi.kakao.com/v2/user/me', 'GET'],
        ['naver_token', 'https://nid.naver.com/oauth2.0/token', 'POST'],
        ['naver_me', 'https://openapi.naver.com/v1/nid/me', 'GET'],
        ['google_token', 'https://oauth2.googleapis.com/token', 'POST'],
        ['google_me', 'https://www.googleapis.com/oauth2/v3/userinfo', 'GET'],
        ['example', 'https://example.com/', 'GET'],
      ];
      return Promise.all(targets.map(async ([name, url, method]) => {
        const ac = new AbortController();
        const tmr = setTimeout(() => ac.abort(), 8000);
        const k = Date.now();
        try {
          const r = await fetch(url, method === 'POST'
            ? { method, signal: ac.signal, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=authorization_code&client_id=x&code=x' }
            : { method, signal: ac.signal, headers: { Authorization: 'Bearer x' } });
          return { name, status: r.status, ms: Date.now() - k };
        } catch (e) {
          return { name, status: ac.signal.aborted ? 'timeout' : `error ${String(e && e.message || e).slice(0, 80)}`, ms: Date.now() - k };
        } finally { clearTimeout(tmr); }
      }));
    })(),
    // 2026-12-01 로그인 단계별 걸린 시간(최근 7일, 최근 30건). 개인정보 없음.
    loginTimings: await (async () => {
      await db.prepare('DELETE FROM login_timings WHERE at < ?1').bind(t - 7 * 86400).run();
      return (await db.prepare(`SELECT at, provider, outcome, at_provider_ms AS atProvider, token_ms AS token,
        profile_ms AS profile, db_ms AS db, total_ms AS total, new_user AS newUser
        FROM login_timings ORDER BY at DESC LIMIT 30`).all()).results;
    })(),
    errorReports: {
      manual24h: (await one("SELECT COUNT(*) AS n FROM error_reports WHERE kind = 'manual' AND created_at >= ?1", t - 86400)).n || 0,
      auto24h: (await one("SELECT COUNT(*) AS n FROM error_reports WHERE kind = 'auto' AND created_at >= ?1", t - 86400)).n || 0,
      total: (await one('SELECT COUNT(*) AS n FROM error_reports')).n || 0,
    },
    rows: {
      follows: await rows('follows'),
      bookmarks: await rows('bookmarks'),
      savedSearches: await rows('saved_searches'),
      keywords: await rows('keywords'),
      alerts: await rows('alerts'),
    },
  });
}


/*
 * 오류 신고 (2026-11-20 대표님 지시)
 * ---------------------------------------------------------------------
 * 이용자는 버튼만 누르고 아무것도 고르거나 적지 않습니다. 원인은 함께 온 정보로 우리가 찾습니다.
 *   kind=manual  「오류 신고」 버튼을 눌러 보낸 것
 *   kind=auto    화면 오류가 나서 자동으로 보낸 것 (한 방문에 같은 오류는 한 번만)
 * 받는 것: 페이지 주소·제목, 브라우저 정보, 화면 크기, 화면 오류 기록(최대 10개),
 *          최근 동작(최대 20개: 연 페이지·누른 메뉴·검색어·필터), 덧붙인 말(선택, 나중에 /note 로).
 * 받지 않는 것: 회원 번호·별명, 접속 주소 원본(해시만), 입력 칸에 적은 이메일 등.
 * 막는 것: 같은 접속 주소에서 하루 버튼 신고 10건·자동 기록 20건 초과, 같은 오류 하루 1번 넘게 자동 기록.
 * 30일이 지나면 지웁니다. 개인정보처리방침 1·3번과 맞춰 두었습니다.
 */
const REPORT_KEEP = 30 * 86400;
const REPORT_MANUAL_PER_DAY = 10;
const REPORT_AUTO_PER_DAY = 20;

function slimList(list, max, spec) {
  if (!Array.isArray(list)) return [];
  return list.slice(-max).map((x) => {
    const o = {};
    for (const [k, n] of Object.entries(spec)) {
      if (x && x[k] !== undefined && x[k] !== null && x[k] !== '') o[k] = clean(x[k], n);
    }
    return o;
  }).filter((o) => Object.keys(o).length);
}

async function reportIpHash(req, env) {
  const ip = req.headers.get('CF-Connecting-IP') || '';
  return ip ? (await sha256Hex(`report|${ip}|${env.NOTIFY_SECRET || 'searchjob'}`)).slice(0, 32) : '';
}

async function errorReport(req, env) {
  const raw = await req.text();
  if (raw.length > 30000) return fail(413, '보낼 내용이 너무 깁니다.');
  let b;
  try { b = JSON.parse(raw); } catch { return fail(400, 'bad request'); }
  const kind = b.kind === 'auto' ? 'auto' : 'manual';
  const page = clean(b.page, 300);
  if (!page.startsWith('/')) return fail(400, 'page');
  const errors = slimList(b.errors, 10, { t: 10, m: 300, src: 200, st: 800, at: 30 });
  const actions = slimList(b.actions, 20, { t: 10, v: 200, at: 30 });
  const sig = kind === 'auto' ? clean(b.sig, 300) : '';
  if (kind === 'auto' && !errors.length) return json({ ok: true, skipped: true });

  const db = env.DB;
  const t = now();
  const ipHash = await reportIpHash(req, env);
  if (ipHash) {
    const r = await db.prepare('SELECT COUNT(*) AS n FROM error_reports WHERE ip_hash = ?1 AND kind = ?2 AND created_at >= ?3')
      .bind(ipHash, kind, t - 86400).first();
    const cap = kind === 'auto' ? REPORT_AUTO_PER_DAY : REPORT_MANUAL_PER_DAY;
    if (r && r.n >= cap) {
      if (kind === 'auto') return json({ ok: true, skipped: true });
      return fail(429, '오늘은 신고를 더 받을 수 없습니다. searchjob.kr@gmail.com 으로 알려 주세요.');
    }
    if (kind === 'auto' && sig) {
      const dup = await db.prepare('SELECT 1 FROM error_reports WHERE ip_hash = ?1 AND sig = ?2 AND created_at >= ?3 LIMIT 1')
        .bind(ipHash, sig, t - 86400).first();
      if (dup) return json({ ok: true, skipped: true });
    }
  }
  const token = kind === 'manual' ? randomToken(16) : '';
  const res = await db.prepare(
    `INSERT INTO error_reports (kind, page, title, ua, screen, errors, actions, sig, token_hash, ip_hash, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`,
  ).bind(
    kind, page, clean(b.title, 150) || null, clean(b.ua, 300) || null, clean(b.scr, 40) || null,
    JSON.stringify(errors), JSON.stringify(actions), sig || null,
    token ? await sha256Hex(token) : null, ipHash || null, t,
  ).run();
  const id = res && res.meta ? res.meta.last_row_id : null;
  return json(kind === 'manual' ? { ok: true, id, token } : { ok: true });
}

/* 버튼 신고 뒤 「더 알려주실 게 있으면」 칸에 적은 말을 덧붙입니다. 보낸 그 브라우저만(토큰), 1시간 안, 한 번만. */
async function errorNote(req, env) {
  const b = await req.json().catch(() => ({}));
  const id = Number(b.id);
  const token = clean(b.token, 64);
  const note = clean(String(b.note ?? '').replace(/\r?\n/g, ' '), 500);
  if (!Number.isInteger(id) || !token || !note) return fail(400, 'bad request');
  const r = await env.DB.prepare(
    'UPDATE error_reports SET note = ?1 WHERE id = ?2 AND token_hash = ?3 AND note IS NULL AND created_at >= ?4',
  ).bind(note, id, await sha256Hex(token), now() - 3600).run();
  if (!r || !r.meta || !r.meta.changes) return fail(404, '덧붙일 신고를 찾지 못했습니다.');
  return json({ ok: true });
}

/* 매일 점검용(비밀키). 지난 since(초, 기본 26시간) 이후 신고 전체. 접속 주소 해시·토큰은 내보내지 않습니다. */
async function errorReportsDump(env, b) {
  const db = env.DB;
  const t = now();
  await db.prepare('DELETE FROM error_reports WHERE created_at < ?1').bind(t - REPORT_KEEP).run();
  const hours = Math.min(Math.max(Number(b.hours) || 26, 1), 24 * 30);
  const rows = (await db.prepare(
    `SELECT id, kind, page, title, ua, screen, errors, actions, note, sig, created_at AS at
       FROM error_reports WHERE created_at >= ?1 ORDER BY created_at DESC LIMIT 300`,
  ).bind(t - hours * 3600).all()).results;
  const parse = (v) => { try { return JSON.parse(v || '[]'); } catch { return []; } };
  return json({
    ok: true,
    hours,
    total: (await db.prepare('SELECT COUNT(*) AS n FROM error_reports').first()).n || 0,
    reports: rows.map((r) => ({ ...r, errors: parse(r.errors), actions: parse(r.actions) })),
  });
}


/* ── 공고 상세: 지운 공고 넘겨보내기 (2026-12-15) ─────────────────────── */
let JOB_MOVES = null;
let JOB_MOVES_AT = 0;
const JOB_MOVES_TTL = 10 * 60 * 1000;

async function loadJobMoves(env, url) {
  const t = Date.now();
  if (JOB_MOVES && t - JOB_MOVES_AT < JOB_MOVES_TTL) return JOB_MOVES;
  try {
    const r = await env.ASSETS.fetch(new Request(new URL('/job-moves.json', url).toString()));
    if (r.ok) {
      JOB_MOVES = await r.json();
      JOB_MOVES_AT = t;
    }
  } catch (e) {
    console.error('job-moves load', e && e.stack ? e.stack : e);
  }
  return JOB_MOVES;
}

/* 없는 주소 (2026-12-17). 여기서 오류가 나도 서버 오류(5xx)가 아니라 404 로 답합니다. */
async function notFound(req, env, url) {
  try {
    const m = url.pathname.match(/^\/job\/([A-Za-z0-9._~-]+)\/?$/);
    if (m && (req.method === 'GET' || req.method === 'HEAD')) {
      const moves = await loadJobMoves(env, url);
      const to = moves && Object.prototype.hasOwnProperty.call(moves, m[1]) ? moves[m[1]] : '';
      if (typeof to === 'string' && to.startsWith('/') && !to.startsWith('//')) {
        return new Response(null, {
          status: 301,
          headers: { Location: new URL(to, url).toString(), 'Cache-Control': 'public, max-age=86400' },
        });
      }
    }
  } catch (e) {
    console.error('job redirect', e && e.stack ? e.stack : e);
  }
  return notFoundPage(req, env, url);
}

/* dist/404.html 을 404 상태로 돌려줍니다. 정적 파일에서는 /404 주소로 열립니다. */
async function notFoundPage(req, env, url) {
  /*
   * 화면 파일(/_astro/)은 404 화면을 주지 않고, 브라우저가 기억하지 않게 합니다 (2027-01-01).
   * 새 버전을 올리는 순간 파일이 잠깐 없을 수 있는데, 아래의 max-age=300 이 붙으면
   * 브라우저가 「없음」을 5분 동안 기억해 그동안 검색과 필터가 멈췄습니다.
   */
  if (url.pathname.startsWith('/_astro/')) {
    return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  try {
    for (const p of ['/404', '/404.html']) {
      const r = await env.ASSETS.fetch(new Request(new URL(p, url).toString()));
      if (r.status === 200) {
        const headers = new Headers(r.headers);
        headers.delete('ETag');
        headers.set('Cache-Control', 'public, max-age=300');
        return new Response(req.method === 'HEAD' ? null : r.body, { status: 404, headers });
      }
    }
  } catch (e) {
    console.error('404 page', e && e.stack ? e.stack : e);
  }
  return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
