/*
 * 버전2 화면 그리기 (2026-11-03 대표님 확정 시안)
 * ============================================================
 * 「서치잡 버전2 미리보기」(11-02 확정)의 화면 함수를 그대로 옮겼습니다.
 * 미리보기는 한 쪽짜리 앱이라 단추를 누르면 화면을 바꿔 그렸습니다.
 * 사이트는 쪽마다 주소가 있으므로 단추 대신 진짜 링크(<a href>)를 겁니다.
 * 검색엔진이 링크를 따라 공고를 찾아가야 하기 때문입니다.
 *
 * 이 파일은 두 곳에서 씁니다.
 *   · 빌드할 때 — 각 .astro 쪽이 불러 HTML 을 만듭니다
 *   · 브라우저에서 — /jobs/ 쪽이 거르기·검색할 때마다 다시 그립니다
 * 그래서 Node 전용 기능(fs 등)을 쓰지 않습니다.
 *
 * 함수는 모두 D(데이터 묶음, src/v2/data.js)를 첫 인자로 받습니다.
 */

import { MANY, REGIONS, UNSET, regionOf, regionsOf, withAbroad } from '../place.js';
import { matcher, slugWords } from '../search.js';
export { UNSET, regionOf };

export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const num = (n) => Number(n || 0).toLocaleString('ko-KR');
export const md = (d) => (d ? `${Number(d.slice(5, 7))}.${d.slice(8, 10)}` : '');
export const ymd = (d) => (d ? `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일` : '');
const WD = ['일', '월', '화', '수', '목', '금', '토'];
/* 날짜 글자를 UTC 자정으로 읽습니다 — +09:00 으로 읽으면 하루 전 요일이 나옵니다. */
export const wd = (d) => WD[new Date(`${d}T00:00:00Z`).getUTCDay()];

export const ddText = (j) => (j.al ? '상시' : j.d <= 0 ? '오늘' : `D-${j.d}`);
export const hot = (j) => !j.al && j.d <= 3;
const initial = (n) => (n || '?').trim().charAt(0);

/* 을/를 — 한글이 아니면 붙이지 않습니다 (lib.js objParticle 주석 참고). */
const particle = (word) => {
  const w = String(word || '').trim();
  const ch = w.slice(-1);
  const code = ch.charCodeAt(0);
  /* 영문·숫자로 끝나는 이름: 전에는 모두 「를」이라 「Python를」이었습니다 (2027-01-02). 약어는 글자 이름으로 읽습니다. */
  if (/[0-9]/.test(ch)) return '013678'.includes(ch) ? '을' : '를';
  if (/(^|[^A-Z])[A-Z]{2,5}$/.test(w)) return 'LMNR'.includes(ch) ? '을' : '를';
  if (/[A-Za-z]/.test(ch)) return /(ng|m|n|l)$/i.test(w) ? '을' : '를';
  if (!(code >= 0xac00 && code <= 0xd7a3)) return '';
  return (code - 0xac00) % 28 === 0 ? '를' : '을';
};

/* ── 찾아보기 표 (D 마다 한 번) ─────────────────────── */
const IDX = new WeakMap();
const idx = (D) => {
  let x = IDX.get(D);
  if (x) return x;
  x = {
    co: Object.fromEntries(D.companies.map((c) => [c.s, c])),
    role: Object.fromEntries(D.roles.map((r) => [r.code, r.n])),
    ind: Object.fromEntries(D.industries.map((i) => [i.n, i])),
  };
  IDX.set(D, x);
  return x;
};
export const roleName = (D, c) => idx(D).role[c] || c;
/* 공고에 보여줄 회사 이름. 그룹 통합 채용(LG그룹·삼성 등)은 기업 페이지 이름이
   그룹이라 모든 공고가 「LG그룹」으로 찍혔습니다(2026-11-13 대표님 지적).
   그런 기업은 공고 자신의 회사명(계열사)을 쓰고, 나머지는 기업 이름 그대로입니다.
   기업 페이지 제목·주소는 건드리지 않습니다. */
export const coLabel = (co, j) => (co && co.g && j && j.n ? j.n : (co ? co.n : (j && j.n) || ''));
/* 산업 표시 이름 (2026-11-13 대표님 지시). 완성차(현대·기아·GM·르노)를 넣으면서
   「자동차부품」을 「자동차/자동차부품」으로 보이게 합니다. 데이터·주소(/industry/auto-parts/)·
   필터 값은 그대로 「자동차부품」이고 화면 글자만 바꿉니다. lib.js 의 INDUSTRY_LABEL 과 같게 두세요. */
const IND_LABEL = { '자동차부품': '자동차/자동차부품' };
export const indLabel = (n) => IND_LABEL[n] || n;
export const coOf = (D, slug, fallback) =>
  idx(D).co[slug] || { s: slug, n: fallback || slug, i: [], o: 0, x: 0, w: 0, b: '' };

/* ── 주소 ───────────────────────────────────────────── */
export const jobsHref = (p) => {
  const q = Object.entries(p || {}).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
  return `/jobs/${q.length ? `?${q.join('&')}` : ''}`;
};
const coHref = (slug) => `/company/${slug}/`;
const indHref = (D, name) => {
  const i = idx(D).ind[name];
  return i ? `/industry/${i.s}/` : jobsHref({ ind: name });
};
const roleHref = (code) => `/role/${code}/`;
const tagHref = (D, name) => {
  const t = D.tagIndex[name];
  return t && t.k ? `/tech/${t.s}/` : jobsHref({ tag: name });
};
/* 좁히기 버튼: 숫자는 지금 보는 페이지 안에서 센 것이라, 누르면 그만큼만 나오는 목록으로 갑니다
   (2026-12-31 대표님. 전에는 자동차부품의 「Python 64」를 누르면 전체 671건이 나왔습니다).
   전체 건수와 같으면 그 회사·기술 페이지로 그대로 갑니다. 조건이 붙은 목록 주소는 수만 가지라
   검색로봇이 거기서 시간을 쓰지 않게 nofollow 를 붙입니다. 결과: href 속성 */
const narrow = (n, total, page, p) => (n === total ? `href="${page}"` : `href="${esc(jobsHref(p))}" rel="nofollow"`);
const jobHref = (j) => (j.h ? `/job/${j.id}/` : j.u);
/* 칩 묶음을 두 줄까지만 보이고 「+ 더보기」로 전부 펴게 합니다 (2026-11-27 대표님 지시).
   서버는 칩을 전부 그려 둡니다(검색엔진·자바스크립트 꺼진 화면은 전부 보임).
   두 줄로 자르고 버튼을 붙이는 건 Base.astro 의 작은 스크립트(data-fold)가 합니다. */
const roleN = (D, code) => (D.roles.find((r) => r.code === code) || {}).c;
const foldChips = (inner) => `<div class="chips" data-fold>${inner}</div>`;

/* ── 공고 카드 ─────────────────────────────────────── */
export function card(D, j, hidden = false, note = '') {
  const co = coOf(D, j.c, j.n);
  const ind = j.i[0] || (co.i || [])[0] || '';
  const bare = !j.h;
  const ch = [];
  if (j.r[0]) ch.push(`<span>${esc(roleName(D, j.r[0]))}</span>`);
  if (j.k) ch.push(`<span class="k">${esc(j.k)}</span>`);
  ch.push(`<span>${esc(withAbroad(j.l, j.w) || UNSET)}</span>`);
  if (note) ch.push(`<span class="nq">${esc(note)}</span>`);   // 조건 검색: 「연차 미표기」
  /* 카드 다이어트 (2026-11-02 대표님 승인) — 목록에는 한 줄 요약만 둡니다. */
  let sum = '';
  if (j.s) {
    const line = j.s.g || (j.s.d || [])[0] || '';
    if (line) sum = `<p class="gistline">${esc(line)}</p>`;
  }
  /* 회사 공고로 바로 넘어가는 카드에는 부가설명을 적지 않습니다
     (2026-11-02 대표님 지시). 아랫줄의 「회사 공고 ↗」와 왼쪽 주황 선이 그 뜻입니다. */
  const tg = j.g.slice(0, 2).map((t) => `<i>${esc(t)}</i>`).join('');
  /* 등록일 (2026-12-16 대표님 지시): D-day·마감일 칸에 서치잡 등록일을 함께 적습니다.
     등록일은 회사가 공고를 올린 날(postedAt)이 아니라 서치잡에 처음 들어온 날(firstSeenAt)입니다.
     fetch_jobs.py 의 stamp_first_seen() 이 붙이고, 한 번 정해지면 바뀌지 않습니다.
     전에는 마감일이 없을 때만 등록일을 대신 적었습니다. */
  const foot = `<span class="dd${hot(j) ? ' hot' : ''}">${ddText(j)}</span>`
    + (j.cl ? `<span>${j.al ? `${j.cl.slice(0, 4)}.` : ''}${md(j.cl)} 마감</span>` : '')
    + (j.f ? `<span>${md(j.f)} 등록</span>` : '')
    + (bare ? '<span class="ext">회사 공고 ↗</span>' : (tg ? `<span class="tg">${tg}</span>` : ''));
  const cn = coLabel(co, j);
  const inner = `<div class="co"><span class="av">${esc(initial(cn))}</span>`
    + `<b>${esc(cn)}</b>${ind ? `<span>· ${esc(indLabel(ind))}</span>` : ''}</div>`
    + `<h3>${esc(j.t)}</h3>`
    + `<div class="ch">${ch.join('')}</div>`
    + sum
    + `<div class="foot">${foot}</div>`;
  const h = hidden ? ' hidden' : '';
  if (bare) return `<a class="card bare" data-j="${esc(j.id)}" data-c="${esc(j.c)}" href="${esc(j.u)}" target="_blank" rel="noopener nofollow"${h}>${inner}</a>`;
  return `<a class="card" href="/job/${esc(j.id)}/"${h}>${inner}</a>`;
}

/*
 * 목록.
 *   more: 'link'   — 처음 n 건만 그리고 「N건 더 보기」는 전체 목록으로 가는 링크 (홈)
 *         'reveal' — 전부 그리되 n 건 뒤는 숨겨 두고 단추로 60건씩 엽니다 (산업·기업·기술 쪽)
 *                    검색엔진은 숨긴 카드까지 다 읽습니다
 *         'state'  — 브라우저가 다시 그리는 /jobs/ 쪽. 단추가 S.n 을 늘립니다
 */
export function listOf(D, arr, n, more = 'state', href = '/jobs/', note = () => '') {
  if (!arr.length) return '<div class="empty">조건에 맞는 공고가 없습니다.</div>';
  const lim = n || arr.length;
  if (more === 'reveal') {
    let html = `<div class="list">${arr.map((j, i) => card(D, j, i >= lim)).join('')}</div>`;
    if (arr.length > lim) html += `<button class="more-btn" data-reveal="60">${num(arr.length - lim)}건 더 보기</button>`;
    return html;
  }
  let html = `<div class="list">${arr.slice(0, lim).map((j) => card(D, j, false, note(j))).join('')}</div>`;
  if (arr.length > lim) {
    html += more === 'link'
      ? `<a class="more-btn" href="${esc(href)}" style="display:block;text-align:center">${num(arr.length - lim)}건 더 보기</a>`
      : `<button class="more-btn" data-more="1">${num(arr.length - lim)}건 더 보기</button>`;
  }
  return html;
}

const counts = (arr, pick) => {
  const m = {};
  arr.forEach((j) => { [].concat(pick(j)).forEach((k) => { if (k || k === 0) m[k] = (m[k] || 0) + 1; }); });
  return m;
};
const topKeys = (m, n) => Object.keys(m)
  .sort((a, b) => m[b] - m[a] || a.localeCompare(b, 'ko')).slice(0, n || 99);

/* ── 한눈에 보기 (2026-11-30 대표님 지시) ─────────────────
 *
 * 왜 만들었나
 *   구글 서치콘솔에서 공고 상세 페이지가 2,900건 → 881건으로 색인에서
 *   빠졌습니다(11월 24~25일). 공고 본문은 기업 공식 페이지와 겹치니
 *   구글이 중복으로 보는 것으로 판단했습니다. 반면 산업·직무·기술·기업
 *   모음 페이지는 서치잡에만 있는 내용인데, 칩과 카드뿐이고 글이 없었습니다.
 *
 *   그래서 모음 페이지 위에 그 페이지의 공고를 세어 만든 짧은 글을 둡니다.
 *   숫자는 매 갱신마다 바뀌므로 페이지마다, 날마다 다른 글이 됩니다.
 *   지어내는 문장은 없습니다 — 전부 진행중 공고를 센 값입니다.
 *
 * 산업 설명 한 줄은 대표님 분류 기준(어떤 회사를 넣는지)을 적은 것입니다.
 */
const IND_ABOUT = {
  '자동차부품': '완성차와 자동차 부품·전장 기업의 공식 채용 공고를 모았습니다.',
  '반도체': '반도체 설계·소자·장비·소재 기업의 공식 채용 공고를 모았습니다.',
  '로봇': '산업용·서비스 로봇과 자동화 기업의 공식 채용 공고를 모았습니다.',
  '전기전자': '전자부품·디스플레이·2차전지·전력기기 기업의 공식 채용 공고를 모았습니다.',
  'IT': '인터넷·플랫폼·소프트웨어·IT 서비스 기업의 공식 채용 공고를 모았습니다.',
  '게임·엔터·미디어': '게임사와 엔터테인먼트·미디어 기업의 공식 채용 공고를 모았습니다.',
  '제약바이오': '제약·바이오·의료기기 기업의 공식 채용 공고를 모았습니다.',
  '중공업·화학·소재': '조선·기계·화학·철강·소재 기업의 공식 채용 공고를 모았습니다.',
  '금융': '은행·증권·보험·카드·캐피탈과 금융 공공기관의 공식 채용 공고를 모았습니다.',
  '소비재·식품': '식품·생활용품·화장품·유통 기업의 공식 채용 공고를 모았습니다.',
  '건설·운송·에너지': '건설·항공·해운·물류·에너지 기업과 관련 공공기관의 공식 채용 공고를 모았습니다.',
};
const pct = (a, b) => (b ? Math.round((a * 100) / b) : 0);
const listN = (m, keys, label) => keys.map((k) => `${esc(label ? label(k) : k)} ${num(m[k])}건`).join(', ');
const CAREER_OF = (k) => (k === '경력' ? '경력' : k === '신입' || k === '생산(신입)' ? '신입'
  : k === '신입/경력' ? '신입/경력' : '무관');

/* 기업 수는 화면 어디서나 이것 하나로 셉니다. 그룹 통합 채용은 계열사를 따로, 이름이 같으면 하나로 셉니다
   (2027-01-01. 글은 「180개 기업」인데 바로 아래 칸은 182 이던 화면이 112개였습니다). */
const coCount = (D, arr) => new Set(arr.map((j) => coLabel(coOf(D, j.c, j.n), j))).size;

function overview(D, arr, o) {
  const n = arr.length;
  const at = D.meta.at;
  const p = [];
  if (o.about) p.push(esc(o.about));
  if (!n) {
    p.push(`${ymd(at)} 기준으로 진행중인 공고는 없습니다. 공고가 올라오면 하루 두 번 확인할 때 이 페이지에 싣습니다.`);
    return `<section class="sect"><div class="paper overview">${p.map((s) => `<p>${s}</p>`).join('')}</div></section>`;
  }
  const cos = counts(arr, (j) => (coOf(D, j.c).g && j.n ? j.n : coOf(D, j.c, j.n).n));
  const coN = coCount(D, arr);
  p.push(o.company
    ? `${ymd(at)} 기준 ${esc(o.name)}의 진행중 공고는 ${num(n)}건입니다.`
      + (coN > 1 ? ` 이 페이지에는 ${num(coN)}곳(계열사·기관)의 공고가 함께 올라와 있습니다.` : '')
    : `${ymd(at)} 기준 ${esc(o.name)} 진행중 공고는 ${num(n)}건이고, ${num(coN)}개 기업이 채용 중입니다.`);
  if (!o.company && coN > 1) {
    const top = topKeys(cos, 3);
    p.push(`공고가 가장 많은 곳은 ${listN(cos, top)}입니다.`);
  }
  if (o.roles) {
    const rs = counts(arr, (j) => j.r);
    const top = topKeys(rs, 3);
    if (top.length) p.push(`많이 뽑는 직무는 ${listN(rs, top, (r) => roleName(D, r))}입니다.`);
  }
  if (o.inds) {
    const is = counts(arr, (j) => j.i);
    const top = topKeys(is, 3);
    if (top.length > 1) p.push(`산업별로는 ${listN(is, top, indLabel)} 순입니다.`);
  }
  const car = counts(arr, (j) => CAREER_OF(j.k));
  const parts = ['경력', '신입', '신입/경력', '무관'].filter((k) => car[k])
    .map((k) => `${k === '무관' ? '경력 무관' : k} ${num(car[k])}건`);
  if (parts.length) p.push(`경력 요건은 ${parts.join(', ')}이며, 경력 공고 비중은 ${pct(car['경력'] || 0, n)}%입니다.`);
  const rg = counts(arr, (j) => spots(j.l));
  const known = topKeys(rg, 99).filter((k) => k !== UNSET && k !== '지명 정리 대기').slice(0, 4);
  if (known.length > 1) p.push(`근무지는 ${listN(rg, known)} 순으로 많습니다.`);
  else if (known.length) p.push(`근무지는 ${listN(rg, known)}입니다.`);
  /* 2026-12-17 문구 점검: 오늘 포함 7일(홈 「최근 7일」과 같은 기준). 전에는 8일치를 셌습니다. */
  const ago7 = new Date(Date.parse(`${at}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10);
  const week = arr.filter((j) => j.f && j.f >= ago7 && !j.od).length;
  const soon = arr.filter((j) => !j.al && j.d <= 3).length;
  const always = arr.filter((j) => j.al).length;
  const fresh = [`최근 7일 동안 새로 올라온 공고는 ${num(week)}건`];
  if (soon) fresh.push(`3일 안에 마감되는 공고는 ${num(soon)}건`);
  if (always) fresh.push(`상시 채용은 ${num(always)}건`);
  p.push(`${fresh.join(', ')}입니다.`);
  if (o.extra) p.push(o.extra);
  return `<section class="sect"><div class="sect-h"><h2>한눈에 보기</h2></div>`
    + `<div class="paper overview">${p.map((s) => `<p>${s}</p>`).join('')}</div></section>`;
}

/* 글에 적을 때와 비슷한 공고를 고를 때 쓰는 시·도. 「전국」은 펼치지 않고 하나로 둡니다. */
const spots = (l) => (String(l || '').endsWith(MANY) ? regionsOf(l) : [regionOf(l)]);

/* 한 회사가 연달아 maxRun 건을 넘기지 않게 흩뜨립니다 (미리보기 주석 그대로). */
/* 오늘 새 공고. 「최근 7일」과 같은 기준입니다 (2027-01-01. 전에는 회사가 오래전에 올린 공고까지 세어
   「오늘 신규 22, 최근 7일 2」처럼 어긋났습니다). */
const isToday = (D, j) => j.f === D.meta.at && !j.od;
export const isNew = (D, j) => j.f >= D.meta.ago7 && !j.od;
export function spread(arr, maxRun) {
  const pool = arr.slice();
  const out = [];
  let last = null; let run = 0;
  while (pool.length) {
    let i = 0;
    if (last !== null && run >= maxRun) {
      while (i < pool.length && pool[i].c === last) i += 1;
      if (i === pool.length) i = 0;
    }
    const j = pool.splice(i, 1)[0];
    if (j.c === last) run += 1; else { last = j.c; run = 1; }
    out.push(j);
  }
  return out;
}
/* 마감일이 같은 묶음 안에서 남은 건수가 많은 회사부터 돌아가며 뽑습니다. */
export function balance(arr, maxRun) {
  const by = {}; const order = [];
  arr.forEach((j) => { if (!by[j.c]) { by[j.c] = []; order.push(j.c); } by[j.c].push(j); });
  const out = [];
  let last = null; let run = 0; let left = arr.length;
  while (left > 0) {
    let pick = null; let best = -1;
    for (const c of order) {
      const n = by[c].length;
      if (!n || (c === last && run >= maxRun)) continue;
      if (n > best) { best = n; pick = c; }
    }
    if (pick === null) pick = last;
    const j = by[pick].shift();
    left -= 1;
    if (pick === last) run += 1; else { last = pick; run = 1; }
    out.push(j);
  }
  return out;
}
const byDl = (a, b) => (a.al ? 99999 : a.d) - (b.al ? 99999 : b.d);

/* ── 머리 (모든 쪽) ────────────────────────────────── */
// 'level' 레벨 진단은 2026-11-20 추가(대표님: 상단 메뉴 + 홈 카드, 하단 탭바는 그대로). 처음 한동안 NEW 표시(Base.astro).
export const NAVS = [['home', '홈', '/'], ['jobs', '공고', '/jobs/'], ['level', '레벨 진단', '/level/'], ['companies', '기업', '/companies/'],
  ['industries', '산업', '/industry/'], ['roles', '직무', '/role/'], ['techs', '기술', '/tech/'],
  ['scan', '점검 기록', '/scan/']];

export function scanBar(D) {
  const m = D.meta;
  /* 갱신이 밀렸을 때만 나타납니다 — 숨기는 것보다 알리는 편이 낫습니다.
     구직자가 마감된 공고를 오늘 것으로 알고 지원하는 쪽이 훨씬 나쁩니다. */
  if (m.stale >= 1) {
    return `<span class="stale">${m.stale}일 전 정보 · 마감된 공고가 있을 수 있습니다</span>`
      + `<span><b>${esc(m.at)}</b> 수집 · <b>${num(m.watched)}</b>개사 공식 채용페이지</span>`
      + `<a href="/scan/">점검 기록 →</a>`;
  }
  /* 날짜만 씁니다. 시각은 뺍니다 (2026-11-04 대표님 지시 — 버전1처럼 2026.11.04). */
  return `<span class="ok"><b>${esc(m.at.replace(/-/g, '.'))}</b> 확인 완료</span>`
    + `<span><b>${num(m.watched)}</b>개사 공식 채용페이지 · 하루 두 번</span>`
    + `<a href="/scan/">${m.streakFrom.replace(/-/g, '. ')}부터 <b>${m.streak}일 연속</b> →</a>`;
}

/* ── 홈 ─────────────────────────────────────────────── */
export function viewHome(D) {
  const m = D.meta;
  const peak = D.hist.reduce((a, b) => (b.n > a.n ? b : a), D.hist[0]);
  const max = peak.n || 1;
  const bars = D.hist.map((h) => {
    const pct = Math.round((h.n / max) * 100);
    return `<a href="${jobsHref({ day: h.day })}" class="${h.n >= max * 0.6 ? 'hot' : ''}"`
      + ` title="${ymd(h.day)} 마감 ${h.n}건">`
      + `<span class="v">${h.n ? h.n : ''}</span>`
      + `<span class="b" style="height:${Math.max(pct, 1)}%"></span></a>`;
  }).join('');
  const xs = D.hist.map((h, i) => {
    const w = wd(h.day);
    return `<span class="${w === '토' || w === '일' ? 'we' : ''}">${h.day.slice(8, 10) === '01' ? `${Number(h.day.slice(5, 7))}월` : `${Number(h.day.slice(8, 10))}${i === 0 ? '일' : ''}`}</span>`;
  }).join('');

  const inds = D.industries.slice().sort((a, b) => b.c - a.c).map((i) =>
    `<a class="tile" href="/industry/${esc(i.s)}/"><span class="t">${esc(indLabel(i.n))}</span>`
    + `<span class="n">${num(i.c)}${i.w ? `<span class="w">오늘 +${i.w}</span>` : ''}</span></a>`).join('');

  const today = D.jobs.filter((j) => j.cl === m.at);
  const fresh = spread(D.jobs.filter((j) => isNew(D, j)).sort((a, b) => (b.f || '').localeCompare(a.f || '')), 3);
  /* 오늘 마감은 바로 위 칸에 있으므로 내일 것부터 보여 줍니다 (2026-12-26). 전에는 같은 카드가 두 번 나왔습니다. */
  const soon = D.jobs.filter((j) => !j.al && j.d >= 1 && j.d <= 3).sort((a, b) => a.d - b.d);

  /* 캡션 숫자는 막대 14개를 더한 값입니다 (2026-12-17). 전에는 마감일 있는
     공고 전체(m.dated, 15일 뒤 마감 포함)를 「앞으로 14일」 옆에 써서 막대
     합계와 어긋나 보였습니다. 전체 수는 따로 밝혀 둡니다. */
  const in14 = D.hist.reduce((a, b) => a + b.n, 0);
  let h = '<section class="graph">'
    + `<h2>${ymd(peak.day)}(${wd(peak.day)}) 하루에 <em>${num(peak.n)}건</em>이 마감됩니다</h2>`
    + `<p class="cap">앞으로 14일 동안 마감 ${num(in14)}건 · 마감일 있는 공고 전체 ${num(m.dated)}건 · 막대를 누르면 그날 마감 공고</p>`
    + `<div class="bars">${bars}</div><div class="xaxis">${xs}</div></section>`
    + '<div class="nums">'
    + `<div class="${m.todayClose ? 'urgent' : ''}"><span class="n">${num(m.todayClose)}</span><span class="l">오늘 마감</span></div>`
    + `<div><span class="n">${num(m.week)}</span><span class="l">최근 7일 새로 열린 공고</span></div>`
    + `<div><span class="n">${num(m.open)}</span><span class="l">지금 지원 가능</span></div>`
    + `<div><span class="n">${num(m.always)}</span><span class="l">상시 채용</span></div>`
    + '</div>';

  /* 분야로 바로 가기 — 모든 화면에서 옆으로 넘기는 한 줄로 숫자 넷 바로 아래에 둡니다
     (2026-12-17 대표님: 「한줄로 위에 하자」). 줄 끝에 산업 전체 링크를 붙입니다. */
  h += '<section class="sect inds"><div class="sect-h"><h2>분야로 바로 가기</h2>'
    + '<a class="more" href="/industry/">산업 전체 →</a></div>'
    + `<div class="tiles">${inds}<a class="tile all" href="/industry/"><span class="t">산업 전체 →</span></a></div></section>`;

  /* 공고 목록을 숫자 넷 바로 다음에 둡니다 (2026-12-17 대표님: 「격자 빼고 목록 올려」).
     78일 점검 격자는 홈에서 뺐습니다 — 맨 위 상태 줄의 「n일 연속」 링크와
     /scan/ 점검 기록 페이지가 같은 일을 합니다. */
  const todayHref = jobsHref({ day: m.at });
  const freshHref = jobsHref({ when: 'new', sort: 'new' });
  /* 전에는 조건 없이 /jobs/ 로 보내 「293건 전체」를 눌러도 6,445건이 나왔습니다 (2027-01-01).
     「3일 안에 마감」(soon)은 오늘 마감까지 세므로, 오늘을 뺀 next 를 따로 둡니다. */
  const soonHref = jobsHref({ when: 'next' });
  if (today.length) h += '<section class="sect"><div class="sect-h"><h2>오늘 마감 · 아직 지원할 수 있습니다</h2>'
    + `<a class="more" href="${todayHref}">${num(today.length)}건 전체 →</a></div>`
    + `${listOf(D, today, 5, 'link', todayHref)}</section>`;
  if (fresh.length) h += '<section class="sect">'
    + '<div class="sect-h"><h2>최근 7일 새로 열린 공고</h2>'
    + `<a class="more" href="${freshHref}">${num(fresh.length)}건 전체 →</a></div>`
    + `${listOf(D, fresh, 5, 'link', freshHref)}</section>`;
  h += '<section class="sect"><div class="sect-h"><h2>내일부터 3일 안에 마감</h2>'
    + `<a class="more" href="${soonHref}">${num(soon.length)}건 전체 →</a></div>`
    + `${listOf(D, soon, 5, 'link', soonHref)}</section>`;
  return h;
}

/* ── 공고 목록 (/jobs/) ─────────────────────────────── */
/* af = 계열사 이름(공고의 회사명). 그룹 통합 채용(CJ그룹·LG그룹 등)에서 계열사 하나만 볼 때 co 와 함께 씁니다. (2026-11-26) */
/*
 * 조건 검색 (2026-12-27 대표님 확정 시안: 링크드인처럼 버튼 한 줄 + 누른 것만 열리는 목록)
 * ------------------------------------------------------------------------------
 * 직무 · 지역 · 경력 · 산업 · 시기 · 기술 · 제외. 한 칸 안에서는 「하나라도」, 칸끼리는 「모두」입니다.
 *
 * 지역이나 연차를 안 적은 공고는 빼지 않고 목록 뒤쪽에 둡니다. 「제외」에서 뺄 수 있습니다.
 * 「전국」 공고는 어느 지역을 골라도 나옵니다. 알림 조건(worker/prefs.js)과 같은 규칙입니다.
 * 다만 「해외」만 고르면 해외 공고만 나옵니다. 전국·미표기 공고가 함께 나와 항목 옆 숫자(584)와
 * 버튼 숫자(1,380)가 크게 달랐습니다 (2027-01-01 대표님). 알림 조건은 그대로 두었습니다.
 *
 * S.f  ind tag role reg  고른 값들(배열)     car '' | 신입 | 경력     yr 연차 칸 번호들
 *      when  soon(3일 안에 마감) next(내일부터 3일 안 — 홈의 링크에서만) new(최근 7일)  ex  temp(계약직·인턴 빼기) blank(미표기 빼기)
 *      co af day wt      (wt: 함께 요구하는 기술 하나 — tag 와 둘 다 있는 공고만) 다른 쪽 링크에서만 들어오는 값. 목록 위에 ✕ 칩으로 보입니다.
 * S.open  지금 열린 칸.  화면 조작은 src/pages/jobs/index.astro 가 합니다.
 */
export const MULTI = ['role', 'reg', 'yr', 'ind', 'when', 'tag', 'ex'];
export const SINGLE = ['car', 'co', 'af', 'day', 'wt'];
export const CLEAR = () => ({ role: [], reg: [], yr: [], ind: [], when: [], tag: [], ex: [], car: '', co: '', af: '', day: '', wt: '' });
export const newState = () => ({ q: '', sort: 'dl', tab: '마감', f: CLEAR(), n: 40, open: '' });
export const anyFilter = (f) => MULTI.some((k) => f[k].length) || SINGLE.some((k) => f[k]);

const ROLE_GROUPS = [
  ['개발·IT', ['소프트웨어개발', '백엔드', '프론트엔드', '모바일', '인프라·DevOps', '보안', '데이터', 'AI·머신러닝', '게임개발']],
  ['하드웨어·설계', ['회로·전장설계', '임베디드·펌웨어', '기구설계', '제어·로보틱스', '반도체설계', '반도체공정']],
  ['생산·품질·현장', ['생산·제조', '품질·QA', '장비·필드엔지니어', '안전·환경', '건설·시공', '물류·유통운영']],
  ['연구·바이오', ['연구개발', '임상·인허가', '바이오·신약', '화학·소재']],
  ['영업·마케팅', ['영업', '마케팅', '상품기획·MD', '고객상담·CS']],
  ['기획·경영', ['기획·PM', '경영지원', '금융·투자']],
  ['디자인·콘텐츠', ['디자인', '콘텐츠·제작']],
  ['전문직', ['변호사(국내)', '변호사(해외)', '변리사', '회계사', '세무사', '노무사']],
];
const YEARS = ['3년 이하', '4~6년', '7~9년', '10년 이상'];
const yearBin = (y) => (y <= 3 ? '0' : y <= 6 ? '1' : y <= 9 ? '2' : '3');
const WHEN = { soon: '3일 안에 마감', next: '내일부터 3일 안에 마감', new: '최근 7일 새 공고' };
const EX = { temp: '계약직·인턴 공고 빼기', blank: '지역·연차를 안 적은 공고 빼기' };
const REG_ORDER = [...REGIONS, '해외'];
/* 이 공고가 드는 시·도 전부. 비어 있으면 모르는 것입니다(지명으로 묶을 수 없는 값 포함).
   여러 곳에서 뽑는 공고는 적힌 곳마다, 「전국」은 국내 모든 시·도에 듭니다. 항목 옆 숫자·거르기·
   버튼 숫자가 모두 이것 하나를 봅니다 (2027-01-01). 「전국·복수」는 예전 주소(?reg=전국·복수)용입니다. */
const regCache = new Map();
const regsOf = (j) => {
  let r = regCache.get(j.l);
  if (!r) {
    r = regionsOf(j.l);
    if (regionOf(j.l) === '전국·복수') r = r.concat('전국·복수');
    regCache.set(j.l, r);
  }
  return r;
};
const NOT_NEW = new Set(['경력', '기간제(경력)']);
const NOT_EXP = new Set(['신입', '인턴', '산학장학생']);

/* 지역에서 「해외」만 골랐는가 */
const onlyAbroad = (f) => f.reg.length > 0 && f.reg.every((r) => r === '해외');

const some = (a, b) => a.some((x) => b.indexOf(x) >= 0);

/* 칸마다 하나씩. true 면 통과입니다. */
const TEST = {
  role: (j, f) => !f.role.length || some(j.r, f.role),
  reg: (j, f) => {
    if (!f.reg.length) return true;
    const r = regsOf(j);
    if (!r.length) return !onlyAbroad(f) && f.ex.indexOf('blank') < 0;
    return some(r, f.reg);
  },
  car: (j, f) => !f.car || !(f.car === '신입' ? NOT_NEW : NOT_EXP).has(j.k),
  yr: (j, f) => f.car !== '경력' || !f.yr.length || (j.y ? f.yr.indexOf(yearBin(j.y)) >= 0 : f.ex.indexOf('blank') < 0),
  ind: (j, f) => !f.ind.length || some(j.i, f.ind),
  when: (j, f, D) => !f.when.length || (f.when.indexOf('soon') >= 0 && !j.al && j.d >= 0 && j.d <= 3)
    || (f.when.indexOf('next') >= 0 && !j.al && j.d >= 1 && j.d <= 3)
    || (f.when.indexOf('new') >= 0 && isNew(D, j)),
  tag: (j, f) => !f.tag.length || some(j.g, f.tag),
  ex: (j, f) => f.ex.indexOf('temp') < 0 || !j.tp,
  one: (j, f) => (!f.co || j.c === f.co) && (!f.af || j.n === f.af) && (!f.day || j.cl === f.day)
    && (!f.wt || j.g.indexOf(f.wt) >= 0),
};
const TESTS = Object.keys(TEST);
/* 고른 조건에 대해 회사가 안 적은 것이 몇 가지인가 (0 이면 확실히 맞음) */
const noReg = (j, f) => f.reg.length > 0 && !regsOf(j).length;
const noYr = (j, f) => f.car === '경력' && f.yr.length > 0 && !j.y;
const blanks = (j, f) => (noReg(j, f) ? 1 : 0) + (noYr(j, f) ? 1 : 0);

/* skip: 그 칸만 빼고 거릅니다 — 목록의 항목마다 몇 건인지 셀 때 씁니다. */
export const filtered = (D, S, skip = '') => D.jobs.filter(keeper(D, S, skip));
/* 하나라도 나오는가. 찾는 대로 멈춥니다 (검색창 추천어용, 2027-01-01) */
export const anyHit = (D, S) => D.jobs.some(keeper(D, S));
function keeper(D, S, skip = '') {
  const f = S.f;
  // 검색어는 띄어쓰기로 나눠 모든 낱말이 들어 있는 공고만 남깁니다(「삼성 엔지니어」 → 삼성 그리고 엔지니어).
  // 띄어쓰기·다른 표기·직무 이름까지 살피는 규칙은 src/search.js 에 있습니다(2026-12-27).
  const hit = S.q.trim() ? matcher(S.q) : null;
  const X = idx(D);
  return (j) => {
    if (!TESTS.every((k) => k === skip || TEST[k](j, f, D))) return false;
    if (hit) {
      const co = X.co[j.c];
      if (!hit([j.t, co ? co.n : j.n, j.n, j.a, j.l, j.k, j.kw].concat(j.g), j.r.map((r) => X.role[r] || r), `${j.lo || ''} ${slugWords(j.c)}`, j.i, j.y || 0, (j.s && j.s.g) || '')) return false;
    }
    return true;
  };
}

function tabs(tab, dn, an) {
  const one = (key, label, n) => `<button class="tab" data-tab="${key}" aria-selected="${tab === key}">`
    + `${label} <span class="tn">${num(n)}</span></button>`;
  return `<div class="tabs" role="tablist">${one('마감', '마감 있는 공고', dn)}${one('상시', '상시채용', an)}</div>`;
}

/* 버튼 한 줄 + 열린 목록 하나 */
function filterBar(D, S, arr) {
  const f = S.f;
  /* 항목 옆 숫자에는 지역 미표기 공고가 없으므로, 섞여 있으면 버튼에 적습니다 (2027-01-01). */
  const mixed = arr.some((j) => noReg(j, f));
  /* 연차도 같습니다. 「3년 이하 1,549」를 눌렀는데 3,992건이 나와, 섞인 건수를 그대로 적습니다 (2027-01-01). */
  const noYears = arr.filter((j) => noYr(j, f)).length;
  const withBlank = mixed && noYears ? '지역·연차 미표기 포함' : mixed ? '미표기 포함' : noYears ? `연차 미표기 ${num(noYears)}건 포함` : '';
  const label = { role: (v) => roleName(D, v), ind: indLabel, yr: (v) => YEARS[v], when: (v) => WHEN[v] };
  const brief = (k, name) => (!f[k].length ? name
    : (label[k] ? label[k](f[k][0]) : f[k][0]) + (f[k].length > 1 ? ` 외 ${f[k].length - 1}` : ''));
  const defs = [
    ['role', '직무', brief('role', '직무'), f.role.length],
    ['reg', '지역', brief('reg', '지역'), f.reg.length],
    ['car', '경력', f.car === '경력' && f.yr.length ? `경력 ${brief('yr', '')}` : f.car || '경력', f.car],
    ['ind', '산업', brief('ind', '산업'), f.ind.length],
    ['when', '시기', brief('when', '시기'), f.when.length],
    ['tag', '기술', brief('tag', '기술'), f.tag.length],
    ['ex', '제외', f.ex.length ? `제외 ${f.ex.length}` : '제외', f.ex.length],
  ];
  const pills = (anyFilter(f) || S.q.trim() ? '<button class="fclear" data-reset="1">초기화</button>' : '')
    + defs.map(([k, , text, on]) => `<button class="fpill${on ? ' on' : ''}" data-open="${k}" aria-haspopup="dialog"`
      + ` aria-expanded="${S.open === k}">${esc(text)}<span aria-hidden="true"> ▾</span></button>`).join('');
  let panel = '';
  const cur = defs.find((d) => d[0] === S.open);
  if (cur) {
    const [k, name] = cur;
    const opt = (key, v, text, n, type = 'checkbox', sub = '') => {
      const on = type === 'radio' ? f[key] === v : f[key].indexOf(v) >= 0;
      return `<label class="fo${sub}" data-l="${esc(text.toLowerCase())}"><input type="${type}"${type === 'radio' ? ' name="fcar"' : ''}`
        + ` data-pick="${key}" data-v="${esc(v)}"${on ? ' checked' : ''}><span>${esc(text)}</span>${n == null ? '' : `<i>${num(n)}</i>`}</label>`;
    };
    const tally = (skip, pick) => counts(filtered(D, S, skip), pick);
    /* 0건인 항목은 고른 것만 남기고 뺍니다. */
    const many = (key, vals, m, text = (v) => v) => vals.filter((v) => m[v] || f[key].indexOf(v) >= 0)
      .map((v) => opt(key, v, text(v), m[v] || 0)).join('');
    let rows = '';
    if (k === 'role') {
      const m = tally('role', (j) => j.r);
      const code = Object.fromEntries(D.roles.map((r) => [r.n, r.code]));
      const used = new Set();
      ROLE_GROUPS.concat([['그 밖의 직무', null]]).forEach(([g, names]) => {
        const codes = names ? names.map((n) => code[n]).filter(Boolean) : D.roles.map((r) => r.code).filter((c) => !used.has(c));
        codes.forEach((c) => used.add(c));
        const h = many('role', codes, m, label.role);
        if (h) rows += `<div class="fgp"><h3>${g}</h3>${h}</div>`;
      });
    } else if (k === 'reg') rows = many('reg', REG_ORDER.concat(f.reg.filter((r) => REG_ORDER.indexOf(r) < 0)), tally('reg', regsOf));
    else if (k === 'ind') rows = many('ind', D.industries.map((i) => i.n), tally('ind', (j) => j.i), indLabel);
    else if (k === 'when') {
      const near = (j, from) => !j.al && j.d >= from && j.d <= 3;
      rows = many('when', f.when.indexOf('next') >= 0 ? ['soon', 'next', 'new'] : ['soon', 'new'],
        tally('when', (j) => [near(j, 0) ? 'soon' : '', near(j, 1) ? 'next' : '', isNew(D, j) ? 'new' : ''].filter(Boolean)), label.when);
    } else if (k === 'tag') {
      const m = tally('tag', (j) => j.g);
      const ks = topKeys(m, 9999);
      rows = many('tag', f.tag.concat(ks.filter((t) => f.tag.indexOf(t) < 0)), m);
    } else if (k === 'car') {
      rows = opt('car', '', '경력 전체', null, 'radio') + opt('car', '신입', '신입', null, 'radio') + opt('car', '경력', '경력', null, 'radio');
      if (f.car === '경력') {
        const m = tally('yr', (j) => (j.y ? yearBin(j.y) : []));
        rows += `<h3>회사가 요구하는 최소 연차</h3>${YEARS.map((t, i) => opt('yr', String(i), t, m[i] || 0, 'checkbox', ' in')).join('')}`;
      }
    } else rows = Object.keys(EX).map((v) => opt('ex', v, EX[v], null)).join('');
    panel = `<button class="fback" data-close="1" tabindex="-1" aria-label="닫기"></button>`
      + `<div class="fpanel" role="dialog" aria-label="${name}" tabindex="-1" data-panel="${k}">`
      + `<div class="fp-h"><h2>${name}</h2><button data-close="1" aria-label="닫기">✕</button></div>`
      + (k === 'role' || k === 'tag' ? `<div class="fp-f"><input type="search" data-find="1" placeholder="${name} 찾기" aria-label="${name} 찾기" autocomplete="off"></div>` : '')
      + `<div class="fp-l">${rows || '<p>고를 수 있는 항목이 없습니다.</p>'}<p class="fp-none" hidden>맞는 항목이 없습니다.</p></div>`
      + `<div class="fp-b"><button data-clear="${k}">초기화</button><button class="go" data-close="1">${num(arr.length)}건 보기${withBlank ? ` <small>(${withBlank})</small>` : ''}</button></div></div>`;
  }
  return `<div class="fbar"><div class="fpills" role="group" aria-label="조건 검색">${pills}</div>${panel}</div>`;
}

export function viewJobs(D, S) {
  const arr = filtered(D, S);
  const f = S.f;

  /* 같은 마감일 안에서 한 회사가 몰리는 것을 막습니다. */
  let dated = [];
  const buckets = {};
  arr.forEach((j) => { if (!j.al) (buckets[j.d] = buckets[j.d] || []).push(j); });
  Object.keys(buckets).map(Number).sort((a, b) => a - b).forEach((k) => {
    dated = dated.concat(balance(buckets[k], 3));
  });
  let always = arr.filter((j) => j.al)
    .sort((a, b) => (b.f || '').localeCompare(a.f || '') || a.t.localeCompare(b.t, 'ko'));
  always = spread(always, 3);

  if (f.day) S.tab = '마감';            // 그래프에서 날짜를 고르면 마감 쪽입니다
  /* 검색·조건 결과는 맨 위에 마감 몇 건·상시 몇 건인지 글로 알립니다 (2026-12-27 대표님).
     마감 탭이 먼저 열려서, 마감 1건·상시 10건이면 1건이 전부인 줄 알 수 있었습니다.
     마감이 0건이면 상시 탭을 먼저 엽니다. 직접 누른 탭(S.pick)은 그대로 둡니다. */
  let tab = S.tab;
  if (!S.pick && !f.day) {
    if (tab === '마감' && !dated.length && always.length) tab = '상시';
    else if (tab === '상시' && !always.length && dated.length) tab = '마감';
  }
  const narrowed = Boolean(S.q.trim()) || anyFilter(f);
  /* 새 공고만 볼 때는 마감·상시를 나누지 않고 등록일 순 한 목록으로 보입니다 (2026-12-27).
     새로 올라온 상시채용이 마감 탭에 가려 안 보였습니다. */
  const oneList = f.when.length === 1 && f.when[0] === 'new' && !f.day;
  const what = oneList && !S.q.trim() ? (MULTI.some((k) => k !== 'when' && f[k].length) || SINGLE.some((k) => f[k]) ? '조건에 맞는 새 공고' : '최근 7일 새 공고')
    : S.q.trim() ? `「${esc(S.q.trim())}」 검색 결과` : narrowed ? '조건에 맞는 공고' : '공고';
  const split = narrowed && arr.length
    ? oneList ? `<p class="found"><span>마감 있는 공고 <b>${num(dated.length)}건</b></span><span aria-hidden="true">·</span><span>상시채용 <b>${num(always.length)}건</b></span></p>`
    : '<p class="found">'
      + `<button data-tab="마감">마감 있는 공고 <b>${num(dated.length)}건</b></button><span aria-hidden="true">·</span>`
      + `<button data-tab="상시">상시채용 <b>${num(always.length)}건</b></button></p>` : '';
  const vague = arr.filter((j) => blanks(j, f)).length;
  const sub = !narrowed ? `${num(D.meta.watched)}개사 공식 채용페이지 · ${esc(D.meta.at)} 기준`
    : vague ? `${[arr.some((j) => noReg(j, f)) && '지역', arr.some((j) => noYr(j, f)) && '연차'].filter(Boolean).join('·')} 미표기 ${num(vague)}건 포함 (목록 뒤쪽)` : '';
  /* 다른 쪽에서 링크로 들어온 조건(회사·계열사·마감일·함께 요구하는 기술)만 ✕ 칩으로 보여 줍니다. */
  const extra = [f.af || (f.co && coOf(D, f.co).n), f.day && `${ymd(f.day)} 마감`, f.wt && `${f.wt}도 요구`]
    .map((t, i) => (t ? `<button class="chip" aria-pressed="true" data-drop="${['co', 'day', 'wt'][i]}">${esc(t)} ✕</button>` : '')).join('');
  const head = `<div class="head-row"><div><h1 class="h1">${what} ${num(arr.length)}건</h1>${split}</div><div id="mem-slot" class="mem-slot"></div></div>`
    + (sub ? `<p class="sub">${sub}</p>` : '')
    + (extra ? `<div class="chips" style="margin-top:12px">${extra}</div>` : '')
    + '<div id="mem-slot-m"></div>';

  /* 상시채용에는 마감일이 없어 마감 임박순이 뜻을 잃습니다 — 그 탭은 최근 등록순만. */
  const onAlways = tab === '상시';
  let pool = onAlways ? always : dated;
  if (onAlways || S.sort === 'new') {
    pool = spread(pool.slice().sort((a, b) => (b.f || '').localeCompare(a.f || '') || a.t.localeCompare(b.t, 'ko')), 3);
  }
  if (oneList) {
    const days = [...new Set(arr.map((j) => j.f))].sort().reverse();
    pool = days.flatMap((d) => spread(arr.filter((j) => j.f === d), 3));   // 회사 흩뜨리기는 같은 날 안에서만
  }
  if (vague) pool = [0, 1, 2].flatMap((n) => pool.filter((j) => blanks(j, f) === n));
  const none = arr.length && !pool.length
    ? `<div class="empty">${onAlways ? '상시채용 공고는 없습니다' : '마감 있는 공고는 없습니다'}. ${onAlways ? '마감 있는 공고' : '상시채용'} ${num(arr.length)}건이 있습니다.</div>` : '';
  const main = (oneList ? '' : tabs(tab, dated.length, always.length))
    + `<div class="count"><span>보이는 공고 <b>${num(Math.min(S.n, pool.length))}</b> / ${num(pool.length)}</span>`
    + '<span class="sorts">'
    + (onAlways || oneList ? '<button data-sort="new" aria-pressed="true">최근 등록순</button>'
      : `<button data-sort="dl" aria-pressed="${S.sort === 'dl'}">마감 임박순</button>`
        + `<button data-sort="new" aria-pressed="${S.sort === 'new'}">최근 등록순</button>`)
    + `</span></div>${none || listOf(D, pool, S.n, 'state', '/jobs/', (j) => (f.car === '경력' && f.yr.length && !j.y ? '연차 미표기' : ''))}`;

  return `${filterBar(D, S, arr)}${head}<div style="margin-top:16px">${main}</div>`;
}

/* ── 공고 상세 ─────────────────────────────────────── */
/*
 * 비슷한 공고 (2026-12-26 대표님 승인 「공고 상세 개선」)
 * ------------------------------------------------------------
 * 방문의 절반이 공고 상세에서 시작하는데, 다음에 볼 것이 건수 링크뿐이라 거기서 끝났습니다.
 * 지금 지원할 수 있는 공고를 카드로 다섯 개까지 보여 줍니다.
 *
 * 점수: 같은 본업 4 · 다른 직무가 겹침 2 · 같은 기술 태그(드문 태그일수록 큼, 최대 2.5씩)
 *       같은 산업 1.5 · 같은 지역 1 · 경력 조건이 맞음 1
 * 직무나 태그가 하나도 안 겹치면 비슷한 공고로 치지 않습니다. 한 회사는 두 개까지만 싣습니다.
 * 세 개가 안 되면 같은 회사의 다른 공고로 채웁니다. 그래도 없으면 칸을 만들지 않습니다.
 */
const simIndex = new WeakMap();
const simIdx = (D) => {
  let ix = simIndex.get(D);
  if (!ix) {
    ix = { r: {}, g: {}, c: {} };
    const put = (m, k, j) => { (m[k] = m[k] || []).push(j); };
    D.jobs.forEach((j) => {
      j.r.forEach((k) => put(ix.r, k, j));
      j.g.forEach((k) => put(ix.g, k, j));
      put(ix.c, j.c, j);
    });
    simIndex.set(D, ix);
  }
  return ix;
};
const careerFit = (a, b) => {
  const x = CAREER_OF(a); const y = CAREER_OF(b);
  return x === y || x === '신입/경력' || y === '신입/경력' || x === '무관' || y === '무관';
};
const POOL_WORD = /인재\s*(풀|pool|db)|talent\s*pool|커피챗|상시\s*(모집|지원)/i;
const sameKey = (x) => `${x.n}|${x.t.replace(/\s+/g, ' ').trim()}`;
export function similar(D, j, n = 5) {
  const ix = simIdx(D);
  const reg = spots(j.l).filter((r) => r !== UNSET && r !== '지명 정리 대기');
  const score = new Map();
  const add = (x, p) => { if (x.id !== j.id) score.set(x, (score.get(x) || 0) + p); };
  j.r.forEach((k) => (ix.r[k] || []).forEach((x) => add(x, k === j.r[0] && x.r[0] === k ? 4 : 2)));
  j.g.forEach((k) => {
    const list = ix.g[k] || [];
    const w = Math.min(2.5, 6 / Math.log2(list.length + 4));
    list.forEach((x) => add(x, w));
  });
  const rows = [...score.entries()].map(([x, p]) => [x, p
    + (x.i.some((i) => j.i.indexOf(i) >= 0) ? 1.5 : 0)
    + (reg.length && some(spots(x.l), reg) ? 1 : 0)
    + (careerFit(j.k, x.k) ? 1 : 0)
    + (x.h ? 0.5 : -1.5)            // 요약이 없는 공고(그림·안내문)는 비슷한지 확신이 약합니다
    - (POOL_WORD.test(x.t) ? 2 : 0)]);
  rows.sort((a, b) => b[1] - a[1] || (b[0].f || '').localeCompare(a[0].f || '') || (a[0].id < b[0].id ? -1 : 1));
  const out = []; const per = {}; const seen = new Set([sameKey(j)]);
  const take = (x, cap) => {
    const k = sameKey(x);
    if (out.length >= n || seen.has(k) || (per[x.n] || 0) >= cap) return;
    seen.add(k); per[x.n] = (per[x.n] || 0) + 1; out.push(x);
  };
  rows.forEach(([x, p]) => { if (p >= 5) take(x, 2); });
  const close = out.length;
  if (out.length < 3) {
    (ix.c[j.c] || []).filter((x) => x.id !== j.id && (!coOf(D, j.c).g || x.n === j.n))
      .forEach((x) => take(x, 3));
  }
  return { list: out, close };
}

/*
 * j 는 toRow 모양입니다. 진행중이 아닌 공고(마감·보관)도 여기로 옵니다.
 * opt.closed   마감일이 지났다
 * opt.gone     회사가 채용페이지에서 내렸다 (goneAt)
 * opt.archived 요약이 없는 보관 쪽 — 검색에 내보내지 않습니다
 */
export function viewJob(D, j, opt = {}) {
  const co = coOf(D, j.c, j.n);
  const s = j.s || {};
  const ch = [];
  if (j.r[0]) ch.push(`<span>${esc(roleName(D, j.r[0]))}</span>`);
  if (j.k) ch.push(`<span class="k">${esc(j.k)}</span>`);
  ch.push(`<span>${esc(withAbroad(j.l, j.w) || UNSET)}</span>`);
  const live = !opt.closed && !opt.gone;
  /* 마감일이 지났어도 회사가 공고를 안 내렸으면 링크를 남깁니다 (연장일 수 있음).
     회사가 실제로 내린 공고는 링크를 걸지 않습니다. */
  const canGo = !opt.gone && !!j.u;
  const goLabel = live ? '회사 공고로 이동 ↗' : '회사 공고에서 확인 ↗';
  const dLabel = live ? ddText(j) : '마감';
  const when = opt.gone ? `${md(opt.gone)} 회사 채용페이지에서 내려감`
    : j.cl ? `${j.cl.replace(/-/g, '. ')} 마감` : '마감일 없음 · 상시 채용';

  /* 여기서 갈 수 있는 곳 — 건수 적은 것부터 (좁은 문이 더 쓸모 있습니다). */
  /* 그룹 통합 채용은 「CJ그룹의 다른 공고」가 푸드빌·대한통운까지 다 묶여서
     계열사 단위로 보냅니다 (2026-11-26 대표님 지적). */
  const doors = [];
  if (co.g && j.n) {
    const sameAf = D.jobs.filter((x) => x.c === j.c && x.n === j.n && x.id !== j.id).length;
    if (sameAf) doors.push([jobsHref({ co: j.c, af: j.n }), `${j.n}의 다른 공고`, sameAf]);
  } else {
    const sameCo = D.jobs.filter((x) => x.c === j.c && x.id !== j.id).length;
    if (sameCo) doors.push([coHref(j.c), `${co.n}의 다른 공고`, sameCo]);
  }
  if (j.i[0] && j.r[0]) {
    const n1 = D.jobs.filter((x) => x.i.indexOf(j.i[0]) >= 0 && x.r.indexOf(j.r[0]) >= 0).length;
    if (n1) doors.push([jobsHref({ ind: j.i[0], role: j.r[0] }), `${indLabel(j.i[0])} × ${roleName(D, j.r[0])}`, n1]);
  }
  j.g.slice(0, 3).forEach((t) => {
    const n2 = (D.tagIndex[t] || {}).n || 0;
    if (n2) doors.push([tagHref(D, t), `${t}${particle(t)} 쓰는 공고`, n2]);
  });
  const reg = spots(j.l)[0];
  if (reg !== UNSET && reg !== '지명 정리 대기') {
    /* 숫자와 눌렀을 때 건수가 같게: 「전국」 공고를 함께 세고(「해외」는 해외만), 근무지를 안 적은 공고는 뺀 목록으로 보냅니다 (2026-12-27). */
    const n3 = D.jobs.filter((x) => regsOf(x).indexOf(reg) >= 0).length;
    if (n3) doors.push([jobsHref({ reg, ex: 'blank' }), `${reg} 공고`, n3]);
  }
  doors.sort((a, b) => a[2] - b[2]);

  const h2 = (t, mb) => `<h2 style="font-family:var(--mono);font-size:11px;letter-spacing:.14em;`
    + `text-transform:uppercase;color:var(--ink-3);margin-bottom:${mb}px">${t}</h2>`;
  const rail = '<div class="rail">'
    + `<div class="dbox"><div class="d${live && hot(j) ? ' hot' : ''}">${dLabel}</div>`
    + `<div class="w">${when}</div>`
    + '<div class="acts">'
    + (canGo ? `<a class="go" href="${esc(j.u)}" target="_blank" rel="noopener nofollow">${goLabel}</a>` : '')
    + '</div></div>'
    + `<div class="paper">${h2('이 공고 점검 이력', 11)}<div class="hist">`
    + (j.f ? `<div><span class="dt">${md(j.f)}</span><span>처음 확인</span></div>` : '')
    + (opt.gone
      ? `<div><span class="dt">${md(opt.gone)}</span><span>회사 채용페이지에서 내려감</span></div>`
      : `<div><span class="dt">${md(D.meta.at)} ${D.meta.scanTimes[D.meta.scanTimes.length - 1] || ''}</span>`
        + `<span>${opt.closed ? '확인 · 마감일 지남(회사 페이지엔 아직 있음)' : '확인 · 살아 있음'}</span></div>`)
    + '</div></div>'
    + (doors.length ? `<div class="paper">${h2('여기서 갈 수 있는 곳', 9)}<div class="doors">`
      + doors.map((d) => `<a href="${esc(d[0])}"><span>${esc(d[1])}</span><span class="n">${num(d[2])}</span></a>`).join('')
      + '</div></div>' : '')
    + '</div>';

  const ind0 = j.i[0];
  /* 비슷한 공고. 내려갔거나 마감된 공고에서는 이것이 가장 쓸모 있으므로 제목 바로 아래에 둡니다. */
  const sim = similar(D, j);
  const simHtml = sim.list.length ? `<section class="sim"><h2>${sim.close ? '비슷한 공고' : `${esc(j.n || co.n)}의 다른 공고`}</h2>`
    + `<div class="list">${sim.list.map((x) => card(D, x)).join('')}</div></section>` : '';
  let body = '<div><div class="crumb">'
    + (ind0 ? `<a href="${indHref(D, ind0)}">${esc(indLabel(ind0))}</a>` : '')
    + (ind0 && j.r[0] ? ' › ' : '')
    + (j.r[0] ? `<a href="${roleHref(j.r[0])}">${esc(roleName(D, j.r[0]))}</a>` : '')
    + '</div>';
  if (!live) {
    body += '<div class="paper closed-note">'
      + (opt.gone
        ? '<b>이 공고는 회사 채용페이지에서 내려갔습니다.</b><span>아래에서 같은 기업·분야의 진행중 공고를 확인하세요.</span>'
        : `<b>마감된 공고입니다 (${esc(j.cl)}).</b><span>회사 채용페이지에 아직 올라와 있으면 연장되었을 수 있습니다. 회사 공고에서 확인하세요.</span>`)
      + '</div>';
  }
  body += `<div class="paper jhead"><h1${live && j.cl ? ` data-closes="${esc(j.cl)}"` : ''}>${esc(j.t)}</h1><div class="ch">${ch.join('')}</div>`
    + `<div class="coline"><span class="av">${esc(initial(coLabel(co, j)))}</span><div>`
    + `<div class="nm"><a href="${coHref(j.c)}">${esc(coLabel(co, j))}</a></div>`
    /* 그룹 통합 채용은 공고 자신의 계열사 소개(j.ab)를 우선 보여주고,
       계열사 소개가 아직 없으면 그룹 전체 소개(co.b)로 돌아갑니다
       (2026-12-09 대표님 지적: 계열사마다 다른 회사인데 그룹 전체
       소개 한 줄만 뜨는 건 틀렸다는 지적). */
    + (((co.g && j.ab) || co.b) ? `<div class="bio">${esc((co.g && j.ab) || co.b)}</div>` : '')
    + '</div></div>'
    + `<div class="mdd"><b class="${live && hot(j) ? 'hot' : ''}">${dLabel}</b><span>${when}</span></div>`
    /* 폰 첫 화면 「한눈에」 (2026-12-02 시안): 마감·경력·근무지·직무를 이름표와 함께 2×2 로.
       PC 는 오른쪽 상자(.dbox)와 위 칩이 같은 일을 해서 보이지 않습니다. */
    + '<dl class="facts">'
    + `<div><dt>마감</dt><dd class="${live && hot(j) ? 'hot' : ''}">${dLabel}`
    + `${opt.gone ? '<small>내려감</small>' : j.cl ? `<small>${md(j.cl)}까지</small>` : ''}</dd></div>`
    + `<div><dt>경력</dt><dd>${esc(j.k || UNSET)}</dd></div>`
    + `<div><dt>근무지</dt><dd>${esc(withAbroad(j.l, j.w) || UNSET)}</dd></div>`
    + `<div><dt>직무</dt><dd>${esc(j.r[0] ? roleName(D, j.r[0]) : '-')}</dd></div>`
    + '</dl>'
    + '</div>';

  if (!live) body += simHtml;
  if (s.g) body += `<p class="gist">${esc(s.g)}</p>`;
  const block = (title, items) => (!items || !items.length ? ''
    : `<div class="paper block"><h2>${title}</h2><ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`);
  body += block('주요 업무', s.d);
  body += block('자격 요건', s.q);
  if (j.g.length) body += `<div class="paper block"><h2>기술 · 도구 — ${j.g.length}개 전부</h2>`
    + `<div class="tg">${j.g.map((t) => {
      const ti = D.tagIndex[t];
      return ti && ti.k ? `<a href="/tech/${esc(ti.s)}/">${esc(t)}</a>` : `<span>${esc(t)}</span>`;
    }).join('')}</div></div>`;
  body += block('우대 사항', s.p);
  if (!opt.archived) {
    body += '<div class="paper block"><h2>근무 조건</h2><dl class="cond">'
      + `<dt>근무지</dt><dd>${esc(withAbroad(j.l, j.w) || UNSET)}</dd>`
      + `<dt>경력</dt><dd>${esc(j.k || UNSET)}</dd>`
      /* 내려간 상시 공고에 「상시 채용 · 마감일 없음」이 보이면 아직 뽑는 것처럼 읽힙니다 (2026-12-16 점검). */
      + `<dt>마감</dt><dd>${j.cl ? `${esc(j.cl)}${live ? ` (${ddText(j)})` : ' (마감)'}`
        : opt.gone ? `${esc(opt.gone)} 회사 채용페이지에서 내려감 (상시 채용이었음)`
          : live ? '상시 채용 · 마감일 없음' : '마감'}</dd>`
      + `<dt>처음 확인</dt><dd>${esc(j.f || '-')}</dd>`
      + '</dl></div>'
      /* 요약은 우리가 원문을 읽고 추린 것입니다. 원문이 고쳐지면 뒤처질 수 있어
         지원 전에 회사 공고를 보라고 분명히 적습니다 (2026-11-02). */
      + '<p class="fromsrc">이 요약은 회사 공고를 읽고 추린 것입니다. 지원 전에 회사 공고에서 원문을 확인하세요.</p>';
  }
  if (canGo) body += '<div class="acts tail" style="margin-top:12px">'
    + `<a class="go" href="${esc(j.u)}" target="_blank" rel="noopener nofollow">${goLabel}</a></div>`;
  if (live) body += simHtml;
  body += '</div>';

  /* 폰: 화면 아래에 붙는 지원 줄 (2026-11-03 폰 시안) */
  const mbar = canGo ? `<div class="mbar"><button type="button" class="mstar" aria-label="찜">♡</button>`
    + `<a class="go" href="${esc(j.u)}" target="_blank" rel="noopener nofollow">${goLabel}</a></div>` : '';

  return `<div class="detail">${body}${rail}</div>${mbar}`;
}

/* ── 기업 목록 ─────────────────────────────────────── */
export function viewCompanies(D, S = { sort: 'dl', ind: null, q: '', n: 9999 }) {
  const m = D.meta;
  let cs = D.companies.slice();
  if (S.ind) cs = cs.filter((c) => (c.i || []).indexOf(S.ind) >= 0);
  if (S.q && S.q.trim()) {
    const hit = matcher(S.q);
    cs = cs.filter((c) => hit([c.n, c.a, c.b].concat(c.af || []), [], slugWords(c.s), c.i || []));
  }
  if (S.sort === 'new') cs.sort((a, b) => b.w - a.w || b.o - a.o);
  else if (S.sort === 'ko') cs.sort((a, b) => a.n.localeCompare(b.n, 'ko'));
  else cs.sort((a, b) => b.o - a.o || a.n.localeCompare(b.n, 'ko'));

  const cInd = {};
  D.companies.forEach((c) => { (c.i || []).forEach((i) => { cInd[i] = (cInd[i] || 0) + 1; }); });

  const rows = cs.map((c) => `<a class="row" href="${coHref(c.s)}" data-o="${c.o}" data-w="${c.w}" data-ind="${esc((c.i || []).join('|'))}" data-n="${esc(`${c.n} ${c.a || ''} ${c.b || ''} ${slugWords(c.s)}`.toLowerCase())}"${(c.af || []).length ? ` data-af="${esc(c.af.join('|'))}"` : ''}>`
    + `<span class="av">${esc(initial(c.n))}</span>`
    + `<span class="nm">${esc(c.n)} <span class="in">${esc(indLabel((c.i || [])[0] || ''))}</span>`
    + `${c.b ? `<span class="bio">${esc(c.b)}</span>` : ''}</span>`
    + `<span class="rt">${c.o ? `<span class="n">${num(c.o)}</span>${c.w ? `<span class="w">오늘 +${c.w}</span>` : ''}`
      : '<span class="z">공고 없음</span>'}</span></a>`).join('');

  return '<h1 class="h1">우리가 매일 확인하는 기업</h1>'
    + `<p class="sub">공식 채용페이지만 직접 확인합니다 · 하루 두 번 · ${esc(m.at)} 기준</p>`
    + '<div class="statrow">'
    + `<div><span class="n">${num(m.watched)}</span><span class="l">확인 중인 기업</span></div>`
    + `<div><span class="n">${num(m.hiring)}</span><span class="l">지금 뽑는 기업</span></div>`
    + `<div><span class="n">${num(m.empty)}</span><span class="l">공고 없음</span></div>`
    + '</div>'
    + `<div class="count" style="margin-top:18px"><span id="coCount">${num(cs.length)}개사</span>`
    + '<span class="sorts">'
    + `<button data-sort="dl" aria-pressed="${S.sort === 'dl'}">공고 많은 순</button>`
    + `<button data-sort="new" aria-pressed="${S.sort === 'new'}">오늘 신규순</button>`
    + `<button data-sort="ko" aria-pressed="${S.sort === 'ko'}">가나다</button>`
    + '</span></div>'
    + '<div class="chips" style="margin-bottom:12px">'
    + Object.keys(cInd).sort((a, b) => cInd[b] - cInd[a]).map((i) =>
      `<button class="chip" data-ind="${esc(i)}" aria-pressed="${S.ind === i}">${esc(indLabel(i))}<span class="n">${cInd[i]}</span></button>`).join('')
    + '</div>'
    + `<div class="rows" id="coRows">${rows}</div>`;
}

/* ── 기업 상세 ─────────────────────────────────────── */
/* 채용 추이 (2026-12-26 대표님 승인). 세는 규칙은 src/trend.js 에 있습니다.
   두 달치가 안 되거나 세 건이 안 되면 그리지 않습니다 — 막대 한둘로는 추이가 아닙니다. */
function trendBox(D, t) {
  if (!t) return '';
  const total = t.months.reduce((a, b) => a + b.n, 0);
  const max = Math.max(...t.months.map((x) => x.n), 1);
  const now = D.meta.at.slice(0, 7);
  const chart = t.months.length >= 2 && total >= 3
    ? `<div class="trend" role="img" aria-label="달마다 새로 올라온 공고: ${t.months.map((x) => `${Number(x.m.slice(5))}월 ${x.n}건`).join(', ')}">`
      + t.months.map((x) => `<div class="${x.m === now ? 'now' : ''}"><span class="v">${num(x.n)}</span>`
        + `<span class="b" style="height:${x.n ? Math.max(Math.round((x.n / max) * 72), 3) : 1}px"></span>`
        + `<span class="x">${Number(x.m.slice(5))}월${x.m === now ? `<i>${Number(D.meta.at.slice(8, 10))}일까지</i>` : ''}</span></div>`).join('')
      + '</div>' : '';
  const facts = [];
  if (t.ended >= 5) facts.push(`<li>끝난 공고 ${num(t.ended)}건은 보통 <b>${num(t.mid)}일</b> 동안 열려 있었습니다</li>`);
  const again = t.again.slice(0, 3);
  if (again.length) facts.push(`<li>다시 올라온 자리: ${again.map((a) => `${esc(a.title)} <b>${a.n}번</b>`).join(' · ')}${t.again.length > 3 ? ` 외 ${num(t.again.length - 3)}개` : ''}</li>`);
  if (!chart && !facts.length) return '';
  return '<section class="sect"><div class="sect-h"><h2>채용 추이</h2></div><div class="paper trendbox">'
    + (chart ? `<p class="cap">달마다 새로 올라온 공고 · ${ymd(t.start)}부터 확인한 기록</p>${chart}` : '')
    + (facts.length ? `<ul>${facts.join('')}</ul>` : '')
    + '</div></section>';
}
export function viewCompany(D, slug, trend = null) {
  const c = coOf(D, slug);
  const mine = D.jobs.filter((j) => j.c === c.s);
  const rs = counts(mine, (j) => j.r);
  const afs = counts(mine, (j) => j.n || '');
  delete afs[''];
  const firsts = mine.map((j) => j.f).filter(Boolean).sort();
  const fresh = mine.filter((j) => isToday(D, j));
  const sorted = mine.slice().sort(byDl);
  return '<div class="crumb">'
    + ((c.i || [])[0] ? `<a href="${indHref(D, c.i[0])}">← ${esc(indLabel(c.i[0]))}</a>` : '<a href="/companies/">← 기업</a>')
    + '</div>'
    + `<div class="paper"><h1 class="h1">${esc(c.n)}</h1>`
    + `<p class="sub">${esc((c.i || []).map(indLabel).join(' · ') || '산업 미분류')}</p>`
    + (c.b ? `<p style="margin-top:12px;font-size:13.5px;color:var(--ink-2);line-height:1.7">${esc(c.b)}</p>` : '')
    + '</div>'
    + '<div class="statrow">'
    + (c.o ? `<a href="#open-jobs"><span class="n">${num(c.o)}</span><span class="l">진행중 보기 ↓</span></a>`
      : '<div><span class="n">0</span><span class="l">진행중</span></div>')
    + `<div><span class="n">${num(c.w)}</span><span class="l">오늘 신규</span></div>`
    + `<div><span class="n">${num(c.x)}</span><span class="l">최근 마감 (60일 보관)</span></div>`
    + '</div>'
    + overview(D, mine, { name: c.n, company: true, roles: true })
    + trendBox(D, trend)
    /* 그룹 통합 채용은 계열사별로 바로 좁혀 볼 수 있게 합니다 (2026-11-26). */
    + (c.g && Object.keys(afs).length > 1 ? '<section class="sect"><div class="sect-h"><h2>계열사별로 보기</h2></div>'
      + foldChips(topKeys(afs, 9999).map((n) => `<a class="chip" href="${jobsHref({ co: c.s, af: n })}">${esc(n)}`
        + `<span class="n">${afs[n]}</span></a>`).join('')) + '</section>' : '')
    + (Object.keys(rs).length ? '<section class="sect"><div class="sect-h"><h2>많이 뽑는 직무</h2></div>'
      + foldChips(topKeys(rs, 9999).map((r) => `<a class="chip" ${narrow(rs[r], roleN(D, r), roleHref(r), { co: c.s, role: r })}>${esc(roleName(D, r))}`
        + `<span class="n">${rs[r]}</span></a>`).join('')) + '</section>' : '')
    + `<section class="sect" id="open-jobs"><div class="sect-h"><h2>진행중 공고 ${num(mine.length)}건</h2></div>`
    + (mine.length ? listOf(D, sorted, 40, 'reveal') : '<div class="empty">지금은 진행중인 공고가 없습니다. 공고가 올라오면 이 자리에 나옵니다.</div>')
    + '</section>'
    + '<section class="sect"><div class="sect-h"><h2>점검 이력</h2></div><div class="paper"><div class="hist">'
    + (firsts.length ? `<div><span class="dt">${md(firsts[0])}</span><span>이 회사의 가장 오래된 공고를 처음 확인</span></div>` : '')
    + `<div><span class="dt">${md(D.meta.at)} ${D.meta.scanTimes[D.meta.scanTimes.length - 1] || ''}</span><span>확인 · 신규 ${fresh.length}건</span></div>`
    + '</div></div></section>';
}

/* ── 산업 · 직무 ───────────────────────────────────── */
export function viewIndustries(D) {
  const rows = D.industries.slice().sort((a, b) => b.c - a.c).map((i) => `<a class="row" href="/industry/${esc(i.s)}/">`
    + `<span class="nm">${esc(indLabel(i.n))}<span class="bio">${i.k}개 기업</span></span>`
    + `<span class="rt"><span class="n">${num(i.c)}</span>${i.w ? `<span class="w">오늘 +${i.w}</span>` : ''}</span></a>`).join('');
  return `<h1 class="h1">산업</h1><p class="sub">공고 수는 진행중 기준 · ${esc(D.meta.at)}</p>`
    + `<div class="rows" style="margin-top:16px">${rows}</div>`
    + '<section class="sect"><div class="sect-h"><h2>직무</h2>'
    + '<a class="more" href="/role/">직무 전체 →</a></div>'
    + foldChips(D.roles.slice().sort((a, b) => b.c - a.c)
      .map((r) => `<a class="chip" href="${roleHref(r.code)}">${esc(r.n)}<span class="n">${r.c}</span></a>`).join('')) + '</section>';
}
export function viewRoles(D) {
  const rows = D.roles.slice().sort((a, b) => b.c - a.c).map((r) => `<a class="row" href="${roleHref(r.code)}">`
    + `<span class="nm">${esc(r.n)}</span>`
    + `<span class="rt"><span class="n">${num(r.c)}</span></span></a>`).join('');
  return `<h1 class="h1">직무 ${D.roles.length}개</h1>`
    + '<p class="sub">공고 제목에서 먼저 읽고, 제목에 없으면 본문에서 읽습니다</p>'
    + `<div class="rows" style="margin-top:16px">${rows}</div>`;
}
function scopeView(D, title, sub, arr, extra, ov, kw, within = {}) {
  const cTag = counts(arr, (j) => j.g);
  /* 「이 분야 기업」 칩. 그룹 통합 채용은 계열사마다 산업이 달라서, 그룹 이름 하나로
     묶으면 게임·엔터 페이지의 「CJ그룹」을 눌렀을 때 푸드빌·대한통운까지 나왔습니다
     (2026-11-26 대표님 지적). 그룹은 계열사 이름으로 세고, 누르면 그 계열사 공고만
     보이는 목록으로 보냅니다. 옆의 숫자는 이 분야 안에서 센 것이라, 누른 목록도 이 분야로
     함께 좁힙니다(within, 2026-12-31. 전에는 「비즈테크아이 2」를 누르면 32건이 나왔습니다). 열쇠는 「회사slug\u0001계열사명」입니다. */
  const SEP = '\u0001';
  const cCo = counts(arr, (j) => (coOf(D, j.c).g && j.n ? `${j.c}${SEP}${j.n}` : j.c));
  const coChip = (k) => {
    const [s, af] = k.split(SEP);
    return af
      ? `<a class="chip" href="${esc(jobsHref({ co: s, af, ...within }))}" rel="nofollow">${esc(af)}<span class="n">${cCo[k]}</span></a>`
      : `<a class="chip" ${narrow(cCo[k], coOf(D, s).o, coHref(s), { co: s, ...within })}>${esc(coOf(D, s).n)}<span class="n">${cCo[k]}</span></a>`;
  };
  const fresh = arr.filter((j) => isToday(D, j)).length;
  const soon = arr.filter((j) => !j.al && j.d <= 3).length;
  const sorted = arr.slice().sort(byDl);
  /* data-kw-* : 이 페이지가 어떤 「내 키워드」에 해당하는지. public/member.js 가 읽어
     「○○ 새 공고 알림 받기」 상자를 만듭니다 (2026-12-03 시안). */
  const kwAttr = kw ? ` data-kw-kind="${esc(kw.kind)}" data-kw-value="${esc(kw.value)}" data-kw-label="${esc(kw.label)}"` : '';
  return `<h1 class="h1"${kwAttr}>${esc(title)} <span class="mono">${num(arr.length)}</span></h1>`
    + `<p class="sub">${sub}</p>`
    + '<div class="statrow">'
    + `<div><span class="n">${num(coCount(D, arr))}</span><span class="l">기업</span></div>`
    + `<div><span class="n">${num(fresh)}</span><span class="l">오늘 신규</span></div>`
    + `<div><span class="n">${num(soon)}</span><span class="l">3일 내 마감</span></div>`
    + '</div>'
    + (ov || '')
    + (extra || '')
    + '<section class="sect"><div class="sect-h"><h2>기술로 좁히기</h2></div>'
    + foldChips(topKeys(cTag, 9999).map((t) => `<a class="chip" ${narrow(cTag[t], D.tagIndex[t].n, tagHref(D, t), within.tag ? { ...within, wt: t } : { ...within, tag: t })}>${esc(t)}<span class="n">${cTag[t]}</span></a>`).join(''))
    + '</section>'
    + '<section class="sect"><div class="sect-h"><h2>이 분야 기업</h2></div>'
    + foldChips(topKeys(cCo, 9999).map(coChip).join(''))
    + '</section>'
    + `<section class="sect"><div class="sect-h"><h2>공고</h2></div>${listOf(D, sorted, 40, 'reveal')}</section>`;
}
export function viewIndustry(D, name) {
  const arr = D.jobs.filter((j) => j.i.indexOf(name) >= 0);
  const cRole = counts(arr, (j) => j.r);
  const extra = '<section class="sect"><div class="sect-h"><h2>이 분야 직무로 좁히기</h2></div>'
    + foldChips(topKeys(cRole, 9999).map((r) => `<a class="chip" href="${jobsHref({ ind: name, role: r })}">${esc(roleName(D, r))}`
      + `<span class="n">${cRole[r]}</span></a>`).join('')) + '</section>';
  return '<div class="crumb"><a href="/industry/">← 산업</a></div>'
    + scopeView(D, `${indLabel(name)} 채용`, `진행중 공고 · ${esc(D.meta.at)} 기준`, arr, extra,
      overview(D, arr, { name: `${indLabel(name)} 분야`, about: IND_ABOUT[name], roles: true }),
      { kind: 'ind', value: name, label: `${indLabel(name)} 분야` }, { ind: name });
}
export function viewRole(D, code) {
  const arr = D.jobs.filter((j) => j.r.indexOf(code) >= 0);
  return '<div class="crumb"><a href="/role/">← 직무</a></div>'
    + scopeView(D, `${roleName(D, code)} 채용`,
      '제목에서 읽은 직무를 먼저 쓰고, 제목에 없으면 본문에서 읽었습니다', arr, '',
      overview(D, arr, { name: `${roleName(D, code)} 직무`, inds: true }),
      { kind: 'role', value: roleName(D, code), label: `${roleName(D, code)} 직무` }, { role: code });
}

/* ── 기술 ───────────────────────────────────────────── */
export function viewTechs(D) {
  const cats = {};
  Object.keys(D.tagIndex).forEach((t) => {
    const c = D.tagIndex[t].c || '기타';
    (cats[c] = cats[c] || []).push(t);
  });
  const html = Object.keys(cats).sort((a, b) => cats[b].length - cats[a].length).map((c) =>
    `<div class="taggroup"><h4>${esc(c)}</h4>`
    + foldChips(cats[c].sort((a, b) => D.tagIndex[b].n - D.tagIndex[a].n).map((t) =>
      `<a class="chip" href="${tagHref(D, t)}">${esc(t)}<span class="n">${D.tagIndex[t].n}</span></a>`).join(''))
    + '</div>').join('');
  return `<h1 class="h1">기술 · 역량 ${Object.keys(D.tagIndex).length}개</h1>`
    + `<p class="sub">공고 요약에서 뽑았습니다 · 이름 옆 숫자는 진행중 공고 수</p>${html}`;
}
export function viewTech(D, t) {
  const arr = D.jobs.filter((j) => j.g.indexOf(t) >= 0);
  const meta = D.tagIndex[t] || {};
  const withs = {};
  arr.forEach((j) => { j.g.forEach((o) => { if (o !== t) withs[o] = (withs[o] || 0) + 1; }); });
  const extra = '<section class="sect"><div class="sect-h"><h2>이 기술을 요구하는 공고가 함께 요구하는 것</h2></div>'
    + `<div class="rows">${topKeys(withs, 6).map((o) => `<a class="row" ${narrow(withs[o], D.tagIndex[o].n, tagHref(D, o), { tag: t, wt: o })}>`
      + `<span class="nm">${esc(o)}</span><span class="rt"><span class="n">${withs[o]}</span>`
      + `<span class="z">${arr.length}건 중 겹침</span></span></a>`).join('')}</div></section>`;
  return `<div class="crumb"><a href="/tech/">← 기술 전체</a>${meta.c ? ` · ${esc(meta.c)}` : ''}</div>`
    + scopeView(D, `${t} 채용공고`, '이 기술을 요구하는 진행중 공고', arr, extra,
      overview(D, arr, { name: `${t}${particle(t) || '를'} 요구하는`, roles: true, inds: true }),
      { kind: 'tag', value: t, label: `${t}${particle(t) || '를'} 요구하는` }, { tag: t });
}

/* ── 점검 기록 ─────────────────────────────────────── */
export function viewScan(D) {
  const m = D.meta;
  const rows = D.scans.map((s) => `<div class="s"><span class="d">${md(s.day)}</span>`
    + `<span class="t">${s.t.join(' · ')} 완료</span>`
    + `<span class="n"><b>${num(s.n)}</b> 신규</span></div>`).join('');
  return `<h1 class="h1"><span class="mono">${m.streak}일</span> 하루도 빠짐없이 확인했습니다</h1>`
    + `<p class="sub">저장소에 남은 수집 기록을 그대로 꺼낸 것입니다 · 총 ${D.scans.length}일분</p>`
    + '<div class="nums">'
    /* 2026-12-17 문구 점검: 고정값 「2회」 대신 오늘 실제로 끝난 회차 수를 보여 줍니다. */
    + `<div><span class="n">${(m.scanTimes || []).length}회</span><span class="l">오늘 확인</span></div>`
    + `<div><span class="n">${num(m.watched)}</span><span class="l">확인 기업</span></div>`
    + `<div><span class="n">${num((D.scans.find((s) => s.day === m.at) || { n: m.todayNew }).n)}</span><span class="l">오늘 신규</span></div>`
    + `<div><span class="n">${num(m.open)}</span><span class="l">지금 지원 가능</span></div>`
    + '</div>'
    + `<section class="sect"><div class="sect-h"><h2>날짜별 기록</h2></div><div class="scans">${rows}</div></section>`
    + '<section class="sect"><div class="sect-h"><h2>어떻게 모으나</h2></div><div class="paper">'
    + '<ul class="how">'
    + `<li>${num(m.watched)}개 기업의 공식 채용페이지만 직접 확인합니다</li>`
    + '<li>채용 플랫폼 전용 공고나 비공개 채용은 다루지 않습니다</li>'
    + `<li>마감된 공고도 60일 동안 남겨 둡니다 — 지금 ${num(m.closedKept)}건</li>`
    + `<li>요약은 ${num(m.summarized)}건 · 안내문이라 넘긴 공고 ${num(m.notice)}`
    + `건 · 이미지 공고 등 요약 못 한 공고 ${num(m.bare)}건은 회사 공고로 바로 보냅니다</li>`
    + '</ul></div></section>';
}
