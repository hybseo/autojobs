/*
 * 레벨 진단 화면 시험 (2027-01-02)
 * 돌리는 법: node scripts/test_level.mjs            jsdom 이 있어야 합니다(JSDOM=경로 로 알려 줄 수 있음)
 * 로그인은 흉내 내고, 실제 화면 파일(src/pages/level.astro 의 본문 + public/level/level.js)을 그대로 돌립니다.
 *   1) 영어 점수·기술 년수·학교 칸의 안내  2) 날짜가 오늘 기준인지  3) 결과의 공고 링크  4) 결과 문구
 */
import fs from 'node:fs';
const { JSDOM } = await import(process.env.JSDOM || 'jsdom').then((m) => m.default || m);
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
let bad = 0; let good = 0;
const ok = (name, v, more = '') => { if (v) good += 1; else { bad += 1; console.log('틀림 ·', name, more); } };

const astro = read('src/pages/level.astro');
const html = `<!doctype html><body><a id="login-link"></a>${astro.slice(astro.indexOf('<main id="lv">'), astro.indexOf('</main>') + 7).replace(/\{\/\*[\s\S]*?\*\/\}/g, '')}</body>`;
const code = read('public/level/level.js');
export async function open({ url = 'https://searchjob.co.kr/level/', now, runs = {}, member = false } = {}) {
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; const saved = [];
  w.scrollTo = () => {};
  if (now) { const R = w.Date; const t = Date.parse(now); w.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } }; }
  if (member) w.localStorage.setItem('sj_member', '1');
  const J = (d, s = 200) => ({ ok: s < 400, status: s, json: async () => d });
  w.fetch = async (u, o) => {
    if (u.startsWith('/level/')) return J(JSON.parse(read(`public${u}`)));
    if (u === '/api/level') return J({ user: { nickname: '시험' }, consented: true, levelConsent: true, history: [], last: null, mail: false });
    if (u.startsWith('/api/level/run')) { const r = runs[u.split('=')[1]]; return r ? J(r) : J({}, 404); }
    if (u === '/api/level/save') { saved.push(JSON.parse(o.body)); return J({ ok: true, id: saved.length, prev: null }); }
    return J({});
  };
  w.eval(code);
  const wait = (n = 30) => new Promise((r) => { setTimeout(r, n); });
  for (let i = 0; i < 100 && !w.__lv; i += 1) await wait(10);
  const $ = (s) => w.document.querySelector(s);
  const set = (el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };
  return { w, $, set, wait, saved,
    start: async () => { $('#startBtn').click(); await wait(); },
    go: async () => { $('#form').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); await wait(); return $('#formErr').hidden ? '' : $('#formErr').textContent; },
    shown: () => !$('#result').hidden, text: () => $('#result').textContent.replace(/\s+/g, ' ') };
}
const snap = (o = {}) => ({ v: 1, duty: '전기·전자엔지니어', subs: [], skills: {}, lics: {}, edus: [{ deg: '학사', st: '졸업', grad: '2009.02', school: '광운대학교' }],
  careers: [{ name: '시험회사', type: 'private', job: '전기·전자엔지니어', emp: '정규', start: '2017.01', end: '', cur: true }], engTest: '', engScore: '', opic: '', natlic: false, ...o });
const NOW = '2027-01-02T15:00:00+09:00';
const fill = async (s, now = NOW) => { const p = await open({ now }); await p.start(); p.w.__lv.restore(snap(s)); return p; };
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  /* 1) 입력 안내 */
  const eng = async (t, v, want, label) => {
    const p = await fill({ engTest: t, engScore: v }); const e = await p.go();
    if (want) ok(`영어 ${t} ${v}`, e.includes(want) && !p.shown(), e); else { ok(`영어 ${t} ${v}`, !e && p.shown(), e); ok(`영어 ${t} ${v} 표시`, p.text().includes(label), p.text().slice(0, 900)); }
  };
  await eng('toeic', '9999', '10~990점'); await eng('toeic', '991', '10~990점'); await eng('toeic', '9', '10~990점'); await eng('toeic', '-5', '10~990점'); await eng('toeic', '860.5', '10~990점');
  await eng('toeic', '', '영어 점수를 입력해 주세요'); await eng('ts', '201', '0~200점'); await eng('ts', '', '영어 점수를 입력해 주세요');
  await eng('toeic', '990', '', '영어 원어민 수준'); await eng('toeic', '945', '', '영어 원어민 수준'); await eng('toeic', '850', '', '영어 비즈니스회화 수준'); await eng('toeic', '550', '', '영어 일상회화 수준');
  await eng('toeic', '450', '', 'TOEIC 450점 · 550점부터 반영'); await eng('ts', '200', '', '영어 원어민 수준'); await eng('ts', '110', '', 'TOEIC Speaking 110점 · 120점부터 반영');
  await eng('', '', '', '영어 공인 점수 없음');
  for (const [o, want, label] of [['', '등급을 골라'], ['AL', '', '영어 원어민 수준'], ['IL', '', 'OPIc IL 이하']]) {
    const p = await fill({ engTest: 'opic', opic: o }); const e = await p.go(); ok(`OPIc ${o}`, want ? e.includes(want) : !e && p.text().includes(label), e);
  }
  const skill = async (lv, yrs, want) => {
    const p = await fill(); const row = p.$('#skills .skill'); p.set(row.querySelector('select'), lv); p.set(row.querySelector('input'), yrs); const e = await p.go();
    ok(`기술 ${lv}/${yrs}`, want ? e.includes(want) && !p.shown() : !e && p.shown(), e);
  };
  await skill('3', '-5', '0~40'); await skill('3', '41', '0~40'); await skill('', '5', '수준(1~5)도 골라'); await skill('', '-5', '0~40'); await skill('3', '0', ''); await skill('3', '40', ''); await skill('4', '', ''); await skill('3', '2.5', ''); await skill('', '', '');
  { const p = await fill({ edus: [{ deg: '학사', st: '졸업', grad: '2009.02', school: '' }] }); ok('학교 빈칸', (await p.go()).includes('학사의 학교 이름')); }
  { const p = await fill({ edus: [{ deg: '고졸', st: '졸업', grad: '2009.02' }] }); ok('고졸은 학교 없이', !(await p.go())); }

  /* 2) 오늘 기준 */
  const join = (start) => ({ careers: [{ name: '전', type: 'listed', job: '전기·전자엔지니어', emp: '정규', start: '2018.01', end: '2026.11' }, { name: '새', type: 'listed', job: '전기·전자엔지니어', emp: '정규', start, end: '', cur: true }] });
  { const p = await fill(join('2026.12')); ok('12월 입사', !(await p.go())); }
  { const p = await fill(join('2027.01')); ok('이번 달 입사', !(await p.go())); }
  { const p = await fill(join('2027.02')); ok('다음 달 입사는 안내', (await p.go()).includes('오늘 이후')); }
  { const p = await open({ now: '2027-01-31T23:59:00+09:00' }); const q = await open({ now: '2027-02-01T00:01:00+09:00' });
    for (const [x, want] of [[p, true], [q, false]]) { await x.start(); x.w.__lv.restore(snap(join('2027.02'))); ok('한국시간으로 달이 바뀜', Boolean(await x.go()) === want); } }

  /* 지난 진단은 진단한 달 기준: 2024.12 입사는 26.11 기준 24개월(2.0년), 27.01 기준 26개월 */
  const old = snap({ careers: [{ name: '시험', type: 'listed', job: '전기·전자엔지니어', emp: '정규', start: '2023.12', end: '', cur: true }] });
  const at = (iso) => Date.parse(iso) / 1000;
  { const p = await open({ url: 'https://searchjob.co.kr/level/?run=7', now: NOW, runs: { 7: { id: 7, at: at('2026-12-20T00:00:00Z'), snap: old } } }); await p.wait(80);
    ok('예전 진단은 그때 값', /정규직 평균 3\.0년/.test(p.text()), p.text().slice(0, 700)); p.$('#back').click(); await p.go(); ok('다시 진단하면 오늘 기준', /정규직 평균 3\.1년/.test(p.text()), p.text().slice(0, 700)); }
  { const p = await open({ url: 'https://searchjob.co.kr/level/?run=8', now: '2027-06-10T00:00:00Z', runs: { 8: { id: 8, at: at('2027-03-10T00:00:00Z'), snap: old } } }); await p.wait(80); ok('새 진단은 진단한 달', /정규직 평균 3\.3년/.test(p.text()), p.text().slice(0, 700)); }

  /* 3) 공고 링크: 모든 직무 */
  const p0 = await open({ now: NOW }); const D = JSON.parse(read('public/level/duty_data.json'));
  const links = Object.fromEntries(Object.keys(D.duty).map((d) => [d, p0.w.__lv.jobsHref(d)]));
  ok('링크 모양', Object.values(links).every((h) => h === '/jobs/' || /^\/jobs\/\?(q|role)=[^&]+(&ind=[^&]+)?$/.test(h)), Object.values(links).filter((h) => !/^\/jobs\//.test(h)).join());
  if (process.env.LINKS) fs.writeFileSync(process.env.LINKS, JSON.stringify(links));
  { const p = await fill(); await p.go(); const a = [...p.w.document.querySelectorAll('#result a')].find((x) => /공고 보기$/.test(x.textContent) && /\/jobs\//.test(x.href));
    ok('결과의 링크', a && decodeURIComponent(a.getAttribute('href')) === '/jobs/?q=전기엔지니어' && a.textContent === '서치잡에서 전기·전자엔지니어 관련 공고 보기', a && a.outerHTML); ok('홈으로 가는 링크 없음', ![...p.w.document.querySelectorAll('#result a')].some((x) => new URL(x.href).pathname === '/')); }

  /* 4) 문구 */
  const all5 = (p) => { p.w.document.querySelectorAll('#skills .skill').forEach((r) => { p.set(r.querySelector('select'), '5'); p.set(r.querySelector('input'), '10'); }); };
  const top = { edus: [{ deg: '학사', st: '졸업', grad: '2009.02', school: '서울대학교' }], careers: [{ name: '시험', type: 'big10', job: '전기·전자엔지니어', emp: '정규', start: '2011.01', end: '', cur: true }], engTest: 'toeic', engScore: '990', natlic: true };
  { const p = await fill(top); all5(p); ok('최고 진단', !(await p.go())); const t = p.text();
    ok('모두 5단계', t.includes('핵심 기술이 모두 가장 높은 5단계입니다') && !t.includes('5단계(기준을 만든다)로 넓혀')); ok('레벨 6 문구', p.$('.lvnum').textContent === '6' && !t.includes('남은 차이는') && t.includes('가장 높은 레벨입니다'), t.slice(0, 1500)); }
  { const p = await fill({ careers: [{ name: '시험', type: 'listed', job: '전기·전자엔지니어', emp: '정규', start: '2024.03', end: '', cur: true }] }); await p.go(); const t = p.text();
    ok('2.9년', t.includes('직무 연차 2.9년') && t.includes('총 경력 3년 미만'), t.slice(0, 900)); }
  let n = 0; const seen = new Set();
  for (const school of ['서울대학교', '광운대학교', '']) for (const type of ['big10', 'listed', 'private']) for (const start of ['2026.09', '2024.03', '2022.01', '2015.01']) for (const five of [0, 1]) for (const e of ['', '990']) {
    const p = await fill({ edus: school ? [{ deg: '학사', st: '졸업', grad: '2009.02', school }] : [{ deg: '고졸', st: '졸업', grad: '2005.02' }], careers: [{ name: '가', type: 'private', job: '전기·전자엔지니어', emp: '정규', start: '2014.01', end: '2014.10' }, { name: '나', type, job: '전기·전자엔지니어', emp: '정규', start, end: '', cur: true }], engTest: e ? 'toeic' : '', engScore: e });
    if (five) all5(p); const er = await p.go(); const t = p.text(); n += 1;
    ok('진단됨', !er, er); ok('깨진 글자 없음', !/undefined|NaN|null|\[object/.test(t), (t.match(/.{30}(undefined|NaN|null|\[object).{30}/) || [])[0]);
    ok('점수 숫자 없음', !/\d점(으로|\)|,)/.test(t.replace(/TOEIC[^·]*·/g, '')), (t.match(/.{30}\d점(으로|\)|,).{20}/) || [])[0]);
    ok('강점과 보강이 서로 다름', !(/강점(은|이지만)[^.]*학교[^.]*\./.test(t) && /보강이 필요한 부분은 [^.]*학교/.test(t)) && !/강점은 [^.]*입니다\. 아직 뚜렷하게 앞서는 항목은 없지만/.test(t), t.slice(t.indexOf('종합 의견'), t.indexOf('종합 의견') + 500));
    if (/원어민/.test(t)) ok('이미 받은 영어를 더 하라고 하지 않음', !/영어·자격 같은 추가/.test(t));
    seen.add(t.slice(t.indexOf('종합 의견'), t.indexOf('성장 포인트')));
  }
  if (process.env.SHOW) console.log([...seen].join('\n\n'));
  console.log(`맞음 ${good} · 틀림 ${bad} · 조합 ${n}`); process.exit(bad ? 1 : 0);
}
