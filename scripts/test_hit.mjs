/* 공고별 조회·원문 이동 집계(worker/index.js hit) 시험.  node scripts/test_hit.mjs
   D1 대신 Node 내장 SQLite 로 같은 문장을 돌립니다. 실제 서버에는 보내지 않습니다. */
import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index.js';

const sql = new DatabaseSync(':memory:');
const conv = (q, a) => { const p = {}; a.forEach((v, i) => { if (q.includes(`?${i + 1}`)) p[i + 1] = v; }); return p; };
const stmt = (q, a = []) => ({
  bind: (...b) => stmt(q, b),
  all: async () => ({ results: sql.prepare(q).all(conv(q, a)) }),
  first: async () => sql.prepare(q).get(conv(q, a)) || null,
  run: async () => sql.prepare(q).run(conv(q, a)),
});
const DB = { prepare: (q) => stmt(q), batch: async (l) => { for (const s of l) await s.run(); }, exec: async (q) => sql.exec(q) };
const env = { DB, SITE_ORIGIN: 'https://searchjob.co.kr' };
const hit = (body, h = {}) => worker.fetch(new Request('https://searchjob.co.kr/api/hit', {
  method: 'POST', body: JSON.stringify(body),
  headers: { Origin: 'https://searchjob.co.kr', 'User-Agent': 'Mozilla/5.0 (iPhone)', 'Content-Type': 'application/json', ...h },
}), env);
const rows = () => sql.prepare('SELECT * FROM job_hits ORDER BY job_id').all();

assert.equal((await hit({ t: 'v', j: 'greeting-deepx-1', c: 'deepx' })).status, 204);
await hit({ t: 'v', j: 'greeting-deepx-1', c: 'deepx' });
await hit({ t: 'c', j: 'greeting-deepx-1', c: 'deepx' });
assert.equal(rows().length, 1);
assert.equal(rows()[0].views, 2); assert.equal(rows()[0].clicks, 1);
await hit({ t: 'v', j: 'greeting-deepx-1', c: 'deepx' }, { 'User-Agent': 'Googlebot/2.1' });   // 로봇
await hit({ t: 'x', j: 'greeting-deepx-1', c: 'deepx' });                                       // 틀린 종류
await hit({ t: 'v', j: "a'; DROP TABLE job_hits;--", c: 'deepx' });                              // 틀린 번호
assert.equal((await hit({ t: 'v', j: 'greeting-deepx-1', c: 'deepx' }, { Origin: 'https://evil.example' })).status, 403);
assert.equal(rows()[0].views, 2); assert.equal(rows().length, 1);
assert.deepEqual(Object.keys(rows()[0]).sort(), ['clicks', 'day', 'job_id', 'slug', 'views']);   // 개인을 가리키는 칸이 없음
console.log('통과: 조회·이동 집계, 로봇·잘못된 값·다른 사이트 거르기');
