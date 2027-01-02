/*
 * 검색어 시험 (2027-01-02 대표님 「모두 고치기」): 구직자가 칠 만한 말을 쳤을 때 맞는 공고가 나오는가
 * =====================================================================
 * scripts/fixtures/search-words.json 에는 무작위로 뽑은 공고와, 그 공고를 찾는 사람이 칠 만한 검색어가 짝지어
 * 있습니다. 공고가 마감돼도 시험할 수 있게 그때의 공고 내용을 함께 적어 두었습니다.
 * 검색 규칙을 고치다가 전에 나오던 공고가 빠지면 여기서 걸립니다.
 *
 *   node scripts/test_words.mjs
 */
import fs from 'node:fs';
import { matcher, slugWords } from '../src/search.js';
import { termWords } from '../src/term-find.js';

const { words, jobs } = JSON.parse(fs.readFileSync(new URL('./fixtures/search-words.json', import.meta.url), 'utf8'));
const miss = [];
for (const [q, id] of words) {
  const j = jobs[id];
  const kw = [termWords(j.t, j.s, ''), j.tool].filter(Boolean).join(' ') || undefined;
  const cells = [j.t, j.cn || j.n, j.n, j.a, j.l, j.k, kw].concat(j.g);
  if (!matcher(q)(cells, j.r, `${j.lo || ''} ${slugWords(j.c)}`, j.i, j.y || 0, (j.s && (j.s.gist || (j.s.duties || [])[0])) || '')) miss.push(`${q} → ${j.n} 「${j.t}」`);
}
console.log(`검색어 시험: ${words.length}개 가운데 ${miss.length}개에서 맞는 공고가 빠짐`);
miss.forEach((m) => console.log(`  ! ${m}`));
if (miss.length) process.exit(1);
