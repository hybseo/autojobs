/*
 * 찜·알림·마이페이지 화면 시험 (2027-01-02)
 * 돌리는 법: node scripts/test_member.mjs      jsdom 이 있어야 합니다(JSDOM=경로 로 알려 줄 수 있음)
 * 서버 대신 흉내 낸 답을 주고, public/member.js 를 그대로 돌립니다.
 */
import fs from 'node:fs';
const { JSDOM } = await import(process.env.JSDOM || 'jsdom').then((m) => m.default || m);
const code = fs.readFileSync(new URL('../public/member.js', import.meta.url), 'utf8');
let bad = 0; let good = 0;
const ok = (name, v, more = '') => { if (v) good += 1; else { bad += 1; console.log('틀림 ·', name, more); } };
const wait = (n = 20) => new Promise((r) => { setTimeout(r, n); });
const KST = '2027-01-02T15:00:00+09:00';

/* perm: 브라우저의 알림 허용 상태, answer: 허용 창의 답(''이면 답 없음) */
async function page(path, body, { me = {}, perm = 'default', answer = 'denied', push = true, now = KST, ios = false, off = false, open = { ids: [], dl: {} }, fails = [] } = {}) {
  const dom = new JSDOM(`<!doctype html><body><a id="login-link"></a><main>${body}</main></body>`, { url: `https://searchjob.co.kr${path}`, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; const calls = []; let asked = 0;
  const t = Date.parse(now); w.Date.now = () => t;
  w.localStorage.setItem('sj_member', '1'); if (off) w.localStorage.setItem('sj_push_off', '1');
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  if (ios) Object.defineProperty(w.navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' });
  if (push) {
    w.PushManager = function P() {};
    w.Notification = { permission: perm, requestPermission: () => { asked += 1; if (!answer) return new Promise(() => {}); w.Notification.permission = answer; return Promise.resolve(answer); } };
    const reg = { pushManager: { getSubscription: async () => null, subscribe: async () => ({ toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: {} }) }) } };
    Object.defineProperty(w.navigator, 'serviceWorker', { value: { register: async () => reg, ready: Promise.resolve(reg), getRegistration: async () => reg } });
  }
  const state = { user: { nickname: '시험', provider: 'google', consented: true }, push: true, vapid: 'BAAA', follows: [], bookmarks: [], searches: [], keywords: [], alerts: [], pushDevices: 0, alertCount: 0, ...me };
  w.fetch = async (u, o) => {
    calls.push([u, o && o.body ? JSON.parse(o.body) : null]);
    if (fails.includes(u)) return { ok: false, status: 500, json: async () => ({}) };
    const d = u === '/api/me' ? state : u === '/open-jobs.json' ? open : u === '/keywords.json' ? { ind: [['IT', 3]], role: [['영업', 2]], tag: [['Python', '백엔드·언어', 5]] } : u === '/api/level' ? { history: me.history || [], levelConsent: true } : { ok: true };
    return { ok: true, status: 200, json: async () => d };
  };
  const scrolled = []; w.Element.prototype.scrollIntoView = function f() { scrolled.push(this.id); };
  w.eval(code); await wait();
  const $ = (s) => w.document.querySelector(s);
  return { w, $, calls, scrolled, asked: () => asked, toasts: () => [...w.document.querySelectorAll('.mem-toast')].map((x) => x.textContent), note: () => ($('.mem-off-note') ? $('.mem-off-note').textContent : '') };
}
const job = (closes) => `<h1${closes ? ` data-closes="${closes}"` : ''}>시험 공고</h1><a href="/company/abc/">가나다</a><div class="rail"><div class="dbox"></div></div>`;
const like = async (p) => { p.$('.mem-bar .mem-btn').click(); await wait(); };

/* 찜 */
{ const p = await page('/job/a-1/', job(''), { me: { pushDevices: 1 } }); await like(p); ok('상시 공고 찜', p.toasts().join().includes('마감일이 없는 공고라 마감 알림은 없고') && !p.toasts().join().includes('가까워지면'), p.toasts()); ok('상시 공고는 허용 창 없음', p.asked() === 0); }
{ const p = await page('/job/a-1/', job('2027-01-11'), { me: { pushDevices: 1 }, perm: 'granted' }); await like(p); ok('마감 있는 공고 찜, 알림 켜짐', p.toasts().join() === '찜했습니다. 마감이 가까워지면 알려 드립니다.', p.toasts()); ok('켜진 사람에게 띠 없음', !p.note()); }
{ const p = await page('/job/a-1/', job('2027-01-11')); await like(p); ok('허용 창 거절', p.asked() === 1 && p.toasts().join().includes('알림이 꺼져 있어 마이페이지') && !p.toasts().join().includes('알려 드립니다'), p.toasts()); ok('차단 안내', p.note().includes('차단되어 있습니다'), p.note()); }
{ const p = await page('/job/a-1/', job('2027-01-11'), { answer: '' }); await like(p); ok('허용 창에 답이 없으면 저장됐다고만', p.toasts().join() === '찜했습니다.', p.toasts()); await wait(8100); ok('8초 뒤 안내', p.note().includes('알림이 꺼져 있습니다'), p.note()); }
{ const p = await page('/job/a-1/', job('2027-01-11'), { answer: 'granted' }); await like(p); await wait(2900); ok('허용하면 켰다고', p.toasts().some((x) => x.startsWith('알림을 켰습니다')) && !p.note(), p.toasts()); }
{ const p = await page('/job/a-1/', job('2027-01-11'), { off: true, perm: 'granted' }); await like(p); ok('일부러 끈 사람', p.asked() === 0 && p.toasts().join().includes('꺼져 있어') && !p.note(), p.toasts()); }
{ const p = await page('/job/a-1/', job('2027-01-11'), { push: false, ios: true }); await like(p); ok('아이폰', p.note().includes('홈 화면에 추가') && p.$('.mem-off-note a').getAttribute('href') === '/app/', p.note()); }
{ const p = await page('/job/a-1/', job('2027-01-11'), { push: false }); await like(p); ok('알림이 안 되는 브라우저', p.note().includes('알림을 받을 수 없습니다'), p.note()); }
{ const p = await page('/job/a-1/', job('2027-01-11'), { me: { push: false } }); await like(p); ok('알림 준비 전', p.toasts().join().includes('꺼져 있어') && !p.note()); }
{ const p = await page('/job/a-1/', job('2027-01-11'), { perm: 'denied' }); await like(p); p.$('.mem-off-note button').click(); ok('닫기', !p.note()); await like(p); ok('찜 해제', p.toasts().some((x) => x === '찜을 해제했습니다.')); await like(p); ok('같은 창에서는 띠를 한 번만', !p.note()); }
{ const p = await page('/job/a-1/', job('2027-01-11'), { fails: ['/api/bookmark'] }); await like(p); ok('저장 실패', p.toasts().join().includes('저장하지 못했습니다') && !p.note(), p.toasts()); }

/* 회사·기술 알림 상자 */
{ const p = await page('/company/abc/', '<h1>가나다</h1>', { perm: 'denied' }); p.$('.mem-cta-b').click(); await wait(); ok('회사 알림, 꺼짐', p.$('.mem-cta-d').textContent.includes('휴대폰 알림은 꺼져 있습니다') && p.note(), p.$('.mem-cta-d').textContent); }
{ const p = await page('/company/abc/', '<h1>가나다</h1>', { me: { pushDevices: 2 } }); p.$('.mem-cta-b').click(); await wait(); ok('회사 알림, 다른 기기에서 켬', p.$('.mem-cta-d').textContent.startsWith('새 공고가 올라오면 알려 드립니다') && p.toasts().join().includes('알려 드립니다') && !p.note(), p.toasts()); }
{ const p = await page('/company/abc/', '<h1>가나다</h1>', { perm: 'default', off: true }); p.$('.mem-cta-b').click(); await wait(); ok('설명', p.$('.mem-cta-d').textContent.includes('꺼져')); }
{ const p = await page('/company/abc/', '<h1>가나다</h1>', { answer: 'granted' }); p.$('.mem-cta-b').click(); await wait(60); ok('허용하면 설명도 바뀜', p.$('.mem-cta-d').textContent.startsWith('새 공고가 올라오면 알려 드립니다'), p.$('.mem-cta-d').textContent); }
{ const p = await page('/tech/python/', '<h1 data-kw-kind="tag" data-kw-value="Python" data-kw-label="Python을 요구하는">Python</h1>'); ok('기술 설명', p.$('.mem-cta-d').textContent === 'Python을 요구하는 새 공고가 올라오면 알려 드립니다.', p.$('.mem-cta-d').textContent); }

/* 검색 알림 */
{ const p = await page('/jobs/?q=abc', '<div id="app"></div>', { perm: 'denied' }); p.$('.mem-search .mem-btn').click(); await wait(); ok('검색 알림, 꺼짐', p.toasts().join().includes('꺼져 있어') && p.note(), p.toasts()); }

/* 마이페이지 */
const marks = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, title: `공고 ${id}`, company: '가나다' }));
{ const p = await page('/my/#kw', '<div id="my"></div>', { me: { bookmarks: marks }, open: { ids: ['a', 'b', 'c', 'e'], dl: { a: '2027-01-02', b: '2027-01-11', e: '2027-01-01' } } });
  const rows = Object.fromEntries([...p.w.document.querySelectorAll('.mem-bk .mem-row')].map((r) => [(r.querySelector('a') || r.querySelector('span')).textContent.slice(-1), r.querySelector('small').textContent]));
  ok('찜 마감일', JSON.stringify(rows) === JSON.stringify({ a: '1월 2일 마감 · 오늘 마감', b: '1월 11일 마감 · D-9', c: '상시 채용 · 마감일 없음', d: '(마감된 공고입니다.)', e: '(마감된 공고입니다.)' }), JSON.stringify(rows));
  ok('내 키워드로 내려감', p.scrolled.join() === 'kw', p.scrolled); ok('진단 0건', !p.$('#my').textContent.includes('다시 진단하기') && p.$('#my').textContent.includes('진단 하러 가기'));
  [...p.w.document.querySelectorAll('button')].find((b) => b.textContent === '＋ 키워드 고르기').click(); await wait(); [...p.w.document.querySelectorAll('.mem-kw-list .chip')].at(-1).click(); await wait(); ok('키워드, 알림 꺼짐', p.toasts().some((x) => x.includes('알림 켜기')) && !p.note(), p.toasts()); }
{ const p = await page('/my/', '<div id="my"></div>', { now: '2027-01-02T23:59:00+09:00', me: { bookmarks: marks.slice(0, 1), history: [{ id: 1, level: 3, duty: '영업', rank: '사원급', at: 1 }] }, open: { ids: ['a'], dl: { a: '2027-01-03' } } }); ok('한국시간으로 셈', p.$('.mem-bk small').textContent.endsWith('D-1'), p.$('.mem-bk small').textContent); ok('진단 1건', p.$('#my').textContent.includes('다시 진단하기')); ok('#kw 가 아니면 그대로', !p.scrolled.length); }
{ const p = await page('/my/', '<div id="my"></div>', { me: { bookmarks: marks.slice(0, 1) }, open: { ids: ['a'] } }); ok('옛 목록 파일이면 날짜를 지어내지 않음', !p.$('.mem-bk small'), p.$('.mem-bk').textContent); }
console.log(`맞음 ${good} · 틀림 ${bad}`); process.exit(bad ? 1 : 0);
