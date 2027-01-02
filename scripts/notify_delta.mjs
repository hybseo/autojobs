/*
 * 새 공고·마감 임박 공고를 뽑아 회원 알림 서버로 보냅니다.
 * =====================================================================
 * 언제 도나: .github/workflows/notify.yml 이 「공고 갱신」이 끝난 뒤 실행합니다.
 * 무엇을 보내나
 *   fresh   최근 2일 안에 처음 본 진행중 공고 (id·제목·회사·산업)
 *   closing 마감까지 0~3일 남은 공고 (id·제목·회사·남은 일수)
 * 같은 공고를 다시 보내도 서버가 한 번만 처리합니다(중복 알림 없음).
 *
 * 보내는 곳과 비밀키는 환경변수로 받습니다.
 *   NOTIFY_URL     예) https://searchjob.co.kr
 *   NOTIFY_SECRET  Cloudflare 의 NOTIFY_SECRET 과 같은 값
 * 둘 중 하나라도 없으면 아무것도 하지 않고 정상 종료합니다(회원 기능 설정 전).
 * 이 단계가 실패해도 공고 갱신 자체는 실패로 만들지 않습니다(워크플로 쪽 설정).
 *
 * 산업 판정은 src/lib.js 의 industriesOf 와 같은 규칙입니다. lib.js 는 Astro 에서만
 * 불러올 수 있어 여기에 같은 규칙을 적었습니다. lib.js 를 바꾸면 여기도 맞추세요.
 *
 * 사용: node scripts/notify_delta.mjs [--dry]   (--dry 는 보내지 않고 요약만 출력)
 */
import { notJob } from '../src/not-jobs.js';
import fs from 'node:fs';
import { rolesOf, roleName } from '../src/roles.js';
import { PLACE_FIXED } from '../src/place-fixed.js';
import { locText, placeOf, spotsOf } from '../src/place.js';
import { abroadOf, abroadWords } from '../src/abroad.js';
import { searchAlias } from '../src/search.js';
import { toolWords } from '../src/tools.js';
import { termWords } from '../src/term-find.js';
import { minYears } from '../src/years.js';
import { dupKeys } from '../src/dup.js';
import { withReview } from '../src/reviewed.js';

const dry = process.argv.includes('--dry');
const URL_BASE = (process.env.NOTIFY_URL || '').replace(/\/$/, '');
const SECRET = process.env.NOTIFY_SECRET || '';
if (!dry && (!URL_BASE || !SECRET)) {
  console.log('NOTIFY_URL / NOTIFY_SECRET 이 없어 건너뜁니다(회원 기능 설정 전).');
  process.exit(0);
}

const jobsDoc = JSON.parse(fs.readFileSync('src/data/jobs.json', 'utf8'));
const registry = JSON.parse(fs.readFileSync('src/data/companies.json', 'utf8'));
const TAG_BY_JOB = (JSON.parse(fs.readFileSync('src/data/job-tags.json', 'utf8')).tags) || {};
const SUMMARY = (() => {
  const get = (p, k) => { try { return JSON.parse(fs.readFileSync(p, 'utf8'))[k] || {}; } catch { return {}; } };
  return { ...get('src/data/summaries-old.json', 'old'), ...get('src/data/summaries.json', 'summaries') };
})();
// lib.js summaryOf 와 같은 조건 — 안내문(skip)이나 업무가 없는 요약은 쓰지 않습니다.
const sumOf = (j) => { const s = SUMMARY[j.id]; return s && !s.skip && (s.duties || []).length ? s : null; };
const rawJobs = jobsDoc.jobs;
// 본문과 대조해 확인한 값을 얹습니다 (src/reviewed.js). 사이트 화면과 같은 값으로 알립니다.
const jobs = withReview(rawJobs, (() => { try { return JSON.parse(fs.readFileSync('src/data/reviewed.json', 'utf8')); } catch { return {}; } })());

// ── lib.js 와 같은 규칙 ──
const parseDate = (s) => new Date(s + 'T00:00:00+09:00');
const TODAY = new Date((process.env.TODAY ?? jobsDoc.collectedAt) + 'T00:00:00+09:00');
const DAY = 86400000;
const normCo = (v) => String(v || '').replace(/[\s.,()㈜/]|주식회사/g, '').toLowerCase();
const CO_INDUSTRY = Object.fromEntries((registry.companies || []).map((c) => [c.slug, c.industry || []]));
const CO_AFFILIATE = Object.fromEntries(
  (registry.companies || []).filter((c) => c.affiliateIndustry).map((c) => [c.slug, c.affiliateIndustry]));
const industriesOf = (job) => {
  const table = CO_AFFILIATE[job.companySlug];
  if (table) {
    const target = normCo(job.company);
    for (const [name, inds] of Object.entries(table)) {
      const key = normCo(name);
      if (key && target.includes(key)) return inds;
    }
  }
  return CO_INDUSTRY[job.companySlug] || [];
};
const isGone = (j) => Boolean(j.goneAt);
const isOpen = (j) => !isGone(j) && (!j.closesAt || parseDate(j.closesAt) >= TODAY);
const daysLeft = (j) => (j.closesAt ? Math.ceil((parseDate(j.closesAt) - TODAY) / DAY) : Infinity);
const coName = Object.fromEntries((registry.companies || []).map((c) => [c.slug, c.name]));

const ABROAD_CO = new Set((registry.companies || []).filter((c) => c.overseas).map((c) => c.slug));
const since = new Date(TODAY.getTime() - 2 * DAY).toISOString().slice(0, 10);
// 같은 회사·제목·원문 주소의 공고가 먼저 들어와 있으면 새 공고가 아닙니다 (src/dup.js).
const dupKey = dupKeys(rawJobs);
const keyOf = new Map(rawJobs.map((j) => [j.id, dupKey(j)]));   // 합치기는 수집한 그대로의 값으로 (src/lib.js 와 같음)
const firstByKey = new Map();
for (const j of jobs) {
  const k = keyOf.get(j.id); const cur = firstByKey.get(k);
  if (!cur || (j.firstSeenAt || '9999') < (cur.firstSeenAt || '9999')) firstByKey.set(k, j);
}
let fresh = jobs
  .filter((j) => firstByKey.get(keyOf.get(j.id)) === j && !notJob(j, SUMMARY[j.id]))
  .filter((j) => isOpen(j) && j.firstSeenAt && j.firstSeenAt >= since)
  // 2027-01-01 에 해외 공고를 담기 시작하면서 이미 올라와 있던 약 400건이 한꺼번에 들어왔습니다.
  // 새로 나온 공고가 아니므로 이날 처음 담긴 것은 알리지 않습니다. 다음 날부터 새로 뜨는 것은 알립니다.
  // (같은 날 근무지 표시를 바로잡으면서 「해외」가 국내로 바뀐 것이 있어 근무지는 보지 않습니다.
  //  이 회사들의 그날 국내 새 공고는 10:28 갱신 뒤 알림에서 이미 처리했습니다.)
  .filter((j) => !(j.firstSeenAt === '2027-01-01' && ABROAD_CO.has(j.companySlug)))
  .map((j) => ({
    id: String(j.id), title: j.title, co: coName[j.companySlug] || j.company || '',
    slug: j.companySlug, ind: industriesOf(j),
    name: j.company || '', alias: searchAlias(j.company),   // 저장 검색용: 계열사 이름과 한글 이름
    // 「내 키워드」 알림용: 직무 이름과 기술·역량 태그 (사이트의 직무·태그와 같은 규칙)
    role: (j.rv?.r || rolesOf(j, { sum: sumOf(j), inds: industriesOf(j) })).map(roleName), tag: TAG_BY_JOB[j.id] || [],
    // 저장 검색이 근무지 낱말(「서울」)로도 맞도록. 비어 있으면 요약의 근무지 원문.
    loc: ((PLACE_FIXED[j.id] || {}).place || j.rv?.l || j.location || (SUMMARY[j.id] || {}).loc || '').slice(0, 80),
    // 사이트 검색이 함께 보는 동네 이름과 도구 이름 (2027-01-01)
    lo: [spotsOf(j, SUMMARY[j.id]), abroadWords(abroadOf(placeOf(j, SUMMARY[j.id]), locText(j, SUMMARY[j.id]), j.title))].filter(Boolean).join(' ').slice(0, 200), kw: [termWords(j.title, sumOf(j), j.description), toolWords(j.title, sumOf(j))].filter(Boolean).join(' ').slice(0, 600),
    line: (sumOf(j) || {}).gist || ((sumOf(j) || {}).duties || [])[0] || '',   // 카드에 보이는 한 줄 소개 (사이트 검색과 같게)
    y: j.rv?.y ?? (/신입|무관/.test(j.career || '') ? 0 : minYears(j.title, sumOf(j), j.description)),   // 「3년차」 저장 검색용
    // 「내 키워드」 알림의 지역·경력 조건용. 근무지는 사이트의 지역 필터와 같은 규칙(src/place.js).
    place: placeOf(j, SUMMARY[j.id]).slice(0, 80), car: j.career || '',
  }));
let closing = jobs
  .filter((j) => !notJob(j, SUMMARY[j.id]) && isOpen(j) && j.closesAt && daysLeft(j) >= 0 && daysLeft(j) <= 3)
  .map((j) => ({ id: String(j.id), title: j.title, co: coName[j.companySlug] || j.company || '', days: daysLeft(j) }));

// --test: 실제 공고 대신 시험용 새 공고만 보냅니다(알림이 폰·PC 로 오는지 확인용).
//   · TEST_SLUGS(쉼표로 구분, 기본 toss) 기업을 팔로우한 회원에게 가는 공고 기업당 1건
//   · TEST_QUERY 가 있으면 그 검색어를 저장한 회원에게 가는 공고 1건
if (process.argv.includes('--test')) {
  const stamp = Date.now();
  const q = (process.env.TEST_QUERY || '').trim();
  const slugs = (process.env.TEST_SLUGS || 'toss').split(',').map((x) => x.trim()).filter(Boolean);
  fresh = slugs.map((slug) => ({
    id: `test-follow-${slug}-${stamp}`, title: `[알림 시험] ${coName[slug] || slug} 새 공고가 올라왔습니다`,
    co: coName[slug] || slug, slug, ind: [],
  }));
  const tk = (process.env.TEST_KEYWORDS || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (tk.length) fresh.push({ id: `test-keyword-${stamp}`, title: `[알림 시험] 키워드 ${tk.join('·')} 공고`, co: '시험회사', slug: 'test', ind: tk, role: tk, tag: tk });
  if (q) fresh.push({ id: `test-search-${stamp}`, title: `[알림 시험] ${q} 관련 새 공고`, co: '시험회사', slug: 'test', ind: [] });
  closing = [];
}

console.log(`기준일 ${jobsDoc.collectedAt} · 새 공고 ${fresh.length}건 · 마감 임박 ${closing.length}건`);
if (dry) { console.log('(--dry) 보내지 않습니다.'); process.exit(0); }

const headers = { Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json', 'User-Agent': 'searchjob-notify/1.0 (+https://searchjob.co.kr)', Accept: 'application/json' };
async function call(path, body) {
  const r = await fetch(URL_BASE + path, { method: 'POST', headers, body: JSON.stringify(body) });
  const text = await r.text();
  let j = {};
  try { j = JSON.parse(text); } catch { /* 본문이 JSON 이 아님 */ }
  if (!r.ok) {
    const plain = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400);
    throw new Error(`${path} → ${r.status} (cf-ray ${r.headers.get('cf-ray') || '-'}) ${plain}`);
  }
  return j;
}

// 한 번에 너무 많이 보내지 않도록 500건씩 나눕니다.
const chunks = [];
const n = Math.max(Math.ceil(fresh.length / 500), Math.ceil(closing.length / 500), 1);
for (let i = 0; i < n; i += 1) chunks.push({ fresh: fresh.slice(i * 500, (i + 1) * 500), closing: closing.slice(i * 500, (i + 1) * 500) });
for (const c of chunks) {
  const r = await call('/api/internal/new-jobs', c);
  console.log('알림 대상 처리:', JSON.stringify(r));
}

// 쌓인 알림 보내기: 서버가 한 번에 일부만 처리하므로 다 끝날 때까지 반복합니다.
for (let i = 0; i < 100; i += 1) {
  const r = await call('/api/internal/flush', {});
  console.log('알림 발송:', JSON.stringify(r));
  if (r.skipped || !r.remaining) break;
}
console.log('끝');
