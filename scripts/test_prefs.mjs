/* 「내 키워드」 지역·경력 조건(worker/prefs.js) 시험.  node --no-warnings scripts/test_prefs.mjs
   D1 대신 Node 내장 SQLite 로 새 공고 알림을 실제로 만들어 봅니다. 서버에는 보내지 않습니다. */
import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index.js';
import { cleanPrefs } from '../worker/prefs.js';
import { ensureSchema } from '../worker/schema.js';

const sql = new DatabaseSync(':memory:');
const conv = (q, a) => { const p = {}; a.forEach((v, i) => { if (q.includes(`?${i + 1}`)) p[i + 1] = v; }); return Object.keys(p).length ? [p] : a; };
const stmt = (q, a = []) => ({
  bind: (...b) => stmt(q, b),
  all: async () => ({ results: sql.prepare(q).all(...conv(q, a)) }),
  first: async () => sql.prepare(q).get(...conv(q, a)) || null,
  run: async () => sql.prepare(q).run(...conv(q, a)),
});
const DB = { prepare: (q) => stmt(q), batch: async (l) => { for (const s of l) await s.run(); } };
const env = { DB, SITE_ORIGIN: 'https://searchjob.co.kr', NOTIFY_SECRET: 'x' };
await ensureSchema(DB);

const people = {
  1: null,                                              // 조건 없음
  2: { regions: ['서울', '경기'] },                     // 지역만
  3: { regions: ['서울'], skipUnset: true },            // 미표기 빼기
  4: { career: '신입' },
  5: { career: '경력', regions: ['부산'] },
  6: { regions: ['부산'], skipUnset: true, career: '신입' }, // 회사를 팔로우해서 조건과 무관하게 받음
};
for (const [id, p] of Object.entries(people)) {
  sql.prepare("INSERT INTO users (id, provider, provider_uid, created_at, last_login_at, consent_at) VALUES (?, 'kakao', ?, 1, 9999999999, 1)").run(+id, `u${id}`);
  sql.prepare("INSERT INTO keywords VALUES (?, 'role', '영업', 1)").run(+id);
  if (p) { const c = cleanPrefs(p); sql.prepare('INSERT INTO alert_prefs VALUES (?, ?, ?, ?, 1)').run(+id, c.regions.join(','), c.career, c.skipUnset ? 1 : 0); }
}
sql.prepare("INSERT INTO follows VALUES (6, 'co', '회사', 1)").run();
const job = (id, place, car) => ({ id, title: id, co: '회사', slug: 'co', ind: [], role: ['영업'], tag: [], loc: place, place, car });
const fresh = [job('seoul-exp', '서울', '경력'), job('gg-new', '경기 성남', '신입'), job('none-any', '', '무관'), job('hq-exp', '본사', '경력'), job('all-mix', '전국', '신입/경력'), job('busan-exp', '부산', '경력')];
const r = await worker.fetch(new Request('https://searchjob.co.kr/api/internal/new-jobs', { method: 'POST', headers: { Authorization: 'Bearer x', 'Content-Type': 'application/json' }, body: JSON.stringify({ fresh }) }), env);
assert.equal(r.status, 200);
const got = (u) => sql.prepare('SELECT job_id, reason FROM alerts WHERE user_id = ? ORDER BY id').all(u);
const ids = (u) => got(u).map((x) => x.job_id).join(' ');
assert.equal(ids(1), 'seoul-exp gg-new none-any hq-exp all-mix busan-exp');
assert.equal(ids(2), 'seoul-exp gg-new none-any hq-exp all-mix');
assert.equal(ids(3), 'seoul-exp all-mix');
assert.equal(ids(4), 'gg-new none-any all-mix');
assert.equal(ids(5), 'none-any hq-exp all-mix busan-exp');
assert.equal(got(6).length, 6);
assert.ok(got(6).every((x) => x.reason.includes('팔로우')));
assert.equal(got(2)[2].reason, '내 키워드 「영업」 · 지역 미표기');
assert.equal(got(1)[2].reason, '내 키워드 「영업」');
assert.deepEqual(cleanPrefs({ regions: ['서울', "x'; DROP"], career: '사장', skipUnset: 1 }), { regions: ['서울'], career: '', skipUnset: true });
assert.deepEqual(cleanPrefs({}), { regions: [], career: '', skipUnset: false });
console.log('통과: 지역·경력 조건, 지역 미표기 표시·빼기, 전국 공고, 팔로우는 조건과 무관');
