/* 검색창 추천어 시험 (2027-01-01). node scripts/test_suggest.mjs [jobs.json 경로]
   경로를 주면 진행중 공고로 목록을 만들어, 나오는 공고가 없는 추천어가 하나도 없는지까지 봅니다. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildSuggest } from '../src/suggest.js';
import { anyHit, filtered, newState } from '../src/v2/views.js';
await import('../public/suggest.js');

const { prepare, rank } = globalThis.sjSuggest;
const top = (items, q, only = '') => rank(items, q, 8, only).map((o) => o.w);
const S = (q, f = {}) => { const s = newState(); s.q = q; Object.assign(s.f, f); return s; };

/* 1) 견주기 */
const I = prepare([['해외영업', 100], ['B2B 해외영업', 5], ['해외법인', 20], ['영업', 300], ['영업지원', 30], ['NAVER', 30, 'c', '네이버 naver'], ['가산', 5, 'p'], ['강남', 90, 'p'], ['과장', 1], ['Python', 300], ['C++', 50], ['백엔드 개발자', 40], ['쿠팡', 600, 'c']]);
for (const q of ['해외영', '해외ㅇ', '해외여', '해외영ㅇ', '해외영어', ' 해외 영']) assert.deepEqual(top(I, q).slice(0, 2), ['해외영업', 'B2B 해외영업'], q);   // 한글을 치는 중간 모양
assert.equal(top(I, '해외영'.normalize('NFD'))[0], '해외영업');   // 아이폰·맥이 자모로 나눠 보내도
assert.deepEqual(top(I, '해외영업'), ['B2B 해외영업']);          // 친 말과 똑같은 말은 빼기
assert.deepEqual(top(I, '영'), ['영업', '영업지원']);            // 한 글자는 앞에서만
assert.deepEqual(top(I, '영업'), ['영업지원', '해외영업', 'B2B 해외영업']);
assert.equal(top(I, '네이')[0], 'NAVER'); assert.equal(top(I, 'nav')[0], 'NAVER');
assert.equal(top(I, '가')[0], '가산');                           // 강남보다 가산이 먼저
assert.ok(top(I, '고').includes('과장'));                        // ㅗ 까지 친 「과」
assert.deepEqual(top(I, 'PY'), ['Python']); assert.deepEqual(top(I, 'c+'), ['C++']);
assert.deepEqual(top(I, '백엔드 개'), ['백엔드 개발자']); assert.deepEqual(top(I, '백엔드개'), ['백엔드 개발자']);
assert.deepEqual(top(I, '쿠', 'c'), ['쿠팡']); assert.deepEqual(top(I, '해', 'c'), []);
for (const q of ['', ' ', '(', '[', '\\', '*', '없는말이에요']) assert.deepEqual(top(I, q), [], q);

/* 2) 화면 조작. 브라우저 없이 흉내 낸 검색창으로 봅니다 (모양은 배포 뒤 화면에서 확인합니다) */
{
  class El {
    constructor(tag) { Object.assign(this, { tag, at: {}, on: {}, children: [], style: {}, hidden: false, value: '', scrollTop: 0, clientHeight: 300, offsetHeight: 36 }); }
    setAttribute(k, v) { this.at[k] = String(v); } getAttribute(k) { return k in this.at ? this.at[k] : null; } removeAttribute(k) { delete this.at[k]; }
    addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); }
    fire(t, e = {}) { const ev = { type: t, target: this, isTrusted: true, stopped: false, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...e }; (this.on[t] || []).forEach((f) => f(ev)); return ev; }
    dispatchEvent(e) { return this.fire(e.type, { isTrusted: false }); }
    appendChild(c) { if (c.tag === 'frag') this.children.push(...c.children); else this.children.push(c); c.up = this; return c; }
    set textContent(v) { this.children = []; this.text = v; } get textContent() { return (this.text || '') + this.children.map((c) => c.textContent).join(''); }
    get offsetTop() { return this.up ? this.up.children.indexOf(this) * 36 : 0; }
    getBoundingClientRect() { return { top: 0, left: 100, right: 400, bottom: 40, width: 300 }; }
    closest() { return this; } contains() { return false; }
  }
  const open = async (path, extra = {}) => {
    const q = new El('input'); const top = new El('header'); const form = new El('form'); const btn = new El('button'); const sent = [];
    btn.click = () => { form.fire('submit'); sent.push(q.value); }; form.querySelector = () => btn; q.form = form;
    const doc = new El('doc');
    Object.assign(doc, { activeElement: q, documentElement: { clientWidth: 1200 }, getElementById: () => q, querySelector: () => top,
      createElement: (t) => new El(t), createDocumentFragment: () => new El('frag'), createTextNode: (t) => { const e = new El('#'); e.text = t; return e; } });
    const win = new El('win'); Object.assign(win, { innerHeight: 800 }, extra);
    const src = fs.readFileSync(new URL('../public/suggest.js', import.meta.url), 'utf8');
    new Function('window', 'document', 'location', 'fetch', 'matchMedia', 'Event', src)(win, doc, { pathname: path },
      () => Promise.resolve({ ok: true, json: () => Promise.resolve([['해외영업', 100], ['B2B 해외영업', 5], ['해외법인', 20], ['해태제과', 9, 'c']]) }), () => ({ matches: false }), class { constructor(t) { this.type = t; } });
    const key = (k, e = {}) => q.fire('keydown', { key: k, keyCode: 0, ...e });
    const type = async (v) => { q.value = v; q.fire('input'); await new Promise((r) => setTimeout(r, 90)); };
    const box = () => top.children[0]; const words = () => (box() && !box().hidden ? box().children.map((c) => c.textContent) : []);
    await new Promise((r) => setTimeout(r, 5));
    return { q, key, type, words, sent, box, form };
  };
  let p = await open('/about/');
  await p.type('해외영'); assert.deepEqual(p.words(), ['해외영업', 'B2B 해외영업']); assert.equal(p.q.at['aria-expanded'], 'true');
  let e = p.key('Enter'); assert.ok(!e.prevented && !p.words().length && p.q.value === '해외영', '고르지 않고 Enter 는 친 그대로');
  await p.type('해외영'); e = p.key('ArrowDown', { isComposing: true }); assert.ok(!e.prevented && !p.q.at['aria-activedescendant'], '조합 중 화살표는 세지 않음');
  p.key('ArrowDown'); assert.equal(p.q.at['aria-activedescendant'], 'sugg-0'); p.key('ArrowDown'); assert.equal(p.q.at['aria-activedescendant'], 'sugg-1');
  p.key('ArrowDown'); assert.equal(p.q.at['aria-activedescendant'], undefined, '끝을 넘으면 친 글자로');
  e = p.key('Enter'); assert.ok(!e.prevented); await p.type('해외영'); p.key('ArrowUp'); assert.equal(p.q.at['aria-activedescendant'], 'sugg-1');
  p.key('ArrowUp'); e = p.key('Enter', { isComposing: true }); assert.deepEqual(p.sent, []); e = p.key('Enter'); assert.ok(e.prevented); assert.deepEqual(p.sent, ['해외영업']); assert.deepEqual(p.words(), []);
  await p.type('해외영'); e = p.key('Escape'); assert.ok(e.prevented && e.stopped && !p.words().length && p.q.value === '해외영'); e = p.key('Escape'); assert.ok(!e.prevented, '둘째 Esc 는 브라우저가');
  await p.type('해외영'); p.box().fire('click', { target: p.box().children[1] }); assert.equal(p.sent.at(-1), 'B2B 해외영업');
  await p.type('해외영'); p.q.fire('blur'); assert.deepEqual(p.words(), []); await p.type('  '); assert.deepEqual(p.words(), []); await p.type('없는말'); assert.deepEqual(p.words(), []);
  /* 기업 목록: 회사만, 고르면 그 자리에서 거르기 */
  p = await open('/companies/'); let n = 0; p.q.addEventListener('input', (x) => { if (!x.isTrusted) n += 1; });
  await p.type('해'); assert.deepEqual(p.words(), ['해태제과']); p.key('ArrowDown'); p.key('Enter'); assert.equal(p.q.value, '해태제과'); assert.equal(n, 1); assert.deepEqual(p.sent, []);
  /* 공고 목록: 고른 조건에서 안 나오는 말은 빼고, 여러 낱말이면 마지막 낱말을 완성 */
  const hits = (on, ok) => ({ sjHits: (w) => (w === '' ? on : w === 'ready' ? true : ok.includes(w)) });
  p = await open('/jobs/', hits(true, ['B2B 해외영업'])); await p.type('해외영'); assert.deepEqual(p.words(), ['B2B 해외영업']);
  p = await open('/jobs/', hits(false, ['서울 해외영업'])); await p.type('서울 해외영'); assert.deepEqual(p.words(), ['서울 해외영업']);
}

/* 3) 목록 만들기 */
const file = process.argv[2];
if (file) {
  const D = JSON.parse(fs.readFileSync(file, 'utf8'));
  const list = buildSuggest(D);
  const items = prepare(list);
  assert.ok(list.length > 1000 && list.length < 5000, `추천어 ${list.length}개`);
  assert.ok(JSON.stringify(list).length < 120000, '목록이 너무 큽니다');
  assert.equal(new Set(list.map((x) => x[0].toLowerCase().replace(/[\s·]+/g, ''))).size, list.length, '같은 말이 두 번');
  const zero = list.filter(([w]) => !anyHit(D, S(w))).map((x) => x[0]);
  assert.deepEqual(zero, [], '골랐을 때 0건인 추천어');
  for (const [w] of list.slice(0, 5)) assert.ok(filtered(D, S(w)).length > 0);
  assert.equal(top(items, '해외영')[0], '해외영업');
  for (const w of list.map((x) => x[0])) assert.ok(!/[<>]/.test(w) && w === w.trim() && w.length <= 40, w);
  console.log(`추천어 ${list.length}개, 0건 없음`);
}
console.log('검색창 추천어: 모두 통과');
