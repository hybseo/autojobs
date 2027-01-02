/*
 * 열린 공고 모두의 제목으로 검색 시험 (2027-01-02 대표님 「모두 고치기」)
 * ------------------------------------------------------------------
 * 제목 앞 한 낱말·두 낱말·세 낱말, 제목 전체, 「회사 이름 + 첫 낱말」을 쳤을 때 그 공고가 나오는지 모두 봅니다.
 * 2027-01-01 검색을 고치면서 제목대로 쳐도 안 나오는 공고가 42건 생겼는데, 정해 둔 낱말로만 시험해 몰랐습니다.
 * 검색(src/search.js · terms.js)을 고치면 test_search.mjs 와 함께 돌립니다. 새벽 갱신 뒤에도 돕니다(daily.yml).
 *   node scripts/test_titles.mjs
 */
import fs from 'node:fs';
import { matcher } from '../src/search.js';

const doc = JSON.parse(fs.readFileSync(new URL('../src/data/jobs.json', import.meta.url), 'utf8'));
const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
const jobs = (doc.jobs || doc).filter((j) => !j.closedAt && !(j.closesAt && j.closesAt < today));
const STOP = /^(채용|모집|담당자|담당|경력|신입|사원|및|정규직|계약직|상시|수시|경력직|공고|각|부문|팀|외|the|of|and|for|in|to|a|양산|화성|인재영입|\d+년차?|[a-z]{1,2})$/i;
const miss = [];
let n = 0;
for (const j of jobs) {
  const cells = [j.title, j.company, j.company, '', j.location || '', j.career || '', ''];
  const w = j.title.replace(/\[[^\]]*\]|\([^)]*\)|\d{4}년/g, ' ').replace(/[^\p{L}\p{N}+#&]+/gu, ' ').trim().split(/\s+/).filter((x) => x && !STOP.test(x));
  const qs = new Set([w.slice(0, 1), w.slice(0, 2), w.slice(0, 3), w.slice(-2), [j.company].concat(w.slice(0, 1)), [j.title]].map((x) => x.join(' ').trim()).filter((x) => x && !STOP.test(x)));
  for (const q of qs) { n += 1; if (!matcher(q)(cells, [], '', [], 0)) miss.push(`「${q}」 ${j.company} · ${j.title}`); }
}
console.log(`제목 검색: 공고 ${jobs.length}건, 검색어 ${n}번 가운데 ${miss.length}번 안 나옴`);
miss.slice(0, 40).forEach((m) => console.log(`  ${m}`));
if (miss.length) process.exit(1);
