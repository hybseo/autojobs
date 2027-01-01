/*
 * 화면 파일을 못 받았을 때의 시험 (2027-01-01)
 * 돌리는 법: node scripts/test_reload.mjs
 * 1) 서버: 없는 /_astro/ 파일의 「없음」을 브라우저가 기억하지 않는지, 다른 없는 주소는 예전과 같은지
 * 2) 화면: 한 번만 다시 불러오는지, 끝없이 되풀이하지 않는지
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import worker from '../worker/index.js';

let bad = 0;
const is = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) { bad += 1; console.log('틀림', name, got, want); } else console.log('맞음', name); };

/* ── 1) 서버 ── */
const page = () => new Response('<html>404</html>', { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: 'x' } });
const env = { SITE_ORIGIN: 'https://searchjob.co.kr', ASSETS: { fetch: async (r) => (new URL(r.url).pathname === '/404' ? page() : new Response('', { status: 404 })) } };
const ask = async (path) => { const r = await worker.fetch(new Request(`https://searchjob.co.kr${path}`), env, { waitUntil() {} }); return [r.status, r.headers.get('Cache-Control'), (r.headers.get('Content-Type') || '').split(';')[0]]; };
is('없는 스크립트', await ask('/_astro/search.OLD.js'), [404, 'no-store', 'text/plain']);
is('없는 스타일', await ask('/_astro/x.css'), [404, 'no-store', 'text/plain']);
is('없는 화면 주소는 그대로', await ask('/nowhere/'), [404, 'public, max-age=300', 'text/html']);

/* ── 2) 화면 ── */
const src = readFileSync(new URL('../src/layouts/Base.astro', import.meta.url), 'utf8');
const code = src.match(/<script is:inline id="sj-retry">([\s\S]*?)<\/script>/)[1];
is('다른 스크립트보다 먼저', src.indexOf('id="sj-retry"') < Math.min(...[...src.matchAll(/<(?:script|link)[\s>]/g)].map((m) => m.index).filter((i) => src.slice(i, i + 40).indexOf('sj-retry') < 0)), true);
const O = 'https://searchjob.co.kr';
const js = { tagName: 'SCRIPT', type: 'module', src: `${O}/_astro/hoisted.A.js` };
/* fails: 불러올 때마다 실패하는 파일들(없으면 정상). 실제 브라우저처럼 reload 하면 처음부터 다시 실행합니다. */
const visit = (fails, { store = new Map(), blocked = false, limit = 50, clock = { t: 1e12 }, step = 2000 } = {}) => {
  let loads = 0; let again = true;
  while (again && loads < limit) {
    again = false; loads += 1;
    const on = []; const timers = [];
    const sessionStorage = { getItem: (k) => { if (blocked) throw new Error('x'); return store.has(k) ? store.get(k) : null; }, setItem: (k, v) => { if (blocked) throw new Error('x'); store.set(k, v); } };
    vm.runInNewContext(code, { window: { addEventListener: (n, f) => on.push(f) }, location: { origin: O, reload: () => { again = true; } }, sessionStorage, setTimeout: (f) => timers.push(f), Date: { now: () => clock.t }, Number, Math, String });
    for (const t of fails(loads)) on.forEach((f) => f({ target: t }));
    timers.forEach((f) => f());
    clock.t += step;
  }
  return loads;
};
is('정상이면 다시 불러오지 않음', visit(() => []), 1);
is('한 번 실패하면 한 번만 다시', visit((n) => (n === 1 ? [js] : [])), 2);
is('계속 실패해도 두 번째에서 멈춤', visit(() => [js]), 2);
is('여러 파일이 한꺼번에 실패해도 한 번', visit(() => [js, { ...js, src: `${O}/_astro/b.js` }, { tagName: 'LINK', rel: 'stylesheet', href: `${O}/_astro/a.css` }]), 2);
is('스타일만 실패해도 다시', visit((n) => (n === 1 ? [{ tagName: 'LINK', rel: 'stylesheet', href: `${O}/_astro/a.css` }] : [])), 2);
is('화면 안에 적힌 스크립트의 파일이 없어도 다시', visit((n) => (n === 1 ? [{ tagName: 'SCRIPT', type: 'module', src: '', textContent: 'import{m}from"/_astro/search.A.js";' }] : [])), 2);
is('적어 둘 수 없으면 다시 불러오지 않음', visit(() => [js], { blocked: true }), 1);
is('바깥 파일·그림·화면 오류에는 반응 없음', visit(() => [{ tagName: 'SCRIPT', src: 'https://www.googletagmanager.com/gtag/js' }, { tagName: 'SCRIPT', src: 'https://evil.example/_astro/a.js' }, { tagName: 'IMG', src: `${O}/_astro/a.png` }, { tagName: 'SCRIPT', src: `${O}/member.js` }, { tagName: undefined }, null]), 1);
{
  const store = new Map(); const clock = { t: 1e12 };
  visit(() => [js], { store, clock });
  is('5분 안에 다른 화면을 열어도 더 불러오지 않음', visit(() => [js], { store, clock }), 1);
  clock.t += 300000;
  is('5분 뒤에는 다시 한 번만', visit(() => [js], { store, clock }), 2);
}
console.log(bad ? `틀린 것 ${bad}` : '모두 맞음');
process.exit(bad ? 1 : 0);
