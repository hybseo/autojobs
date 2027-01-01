/*
 * 버전2 화면이 쓰는 데이터 묶음 (2026-11-03)
 * ============================================================
 * 11-02 에 확정한 「서치잡 버전2 미리보기」는 data.json 하나를 읽어
 * 모든 화면을 그렸습니다. 사이트도 같은 모양의 묶음을 만들어
 * src/v2/views.js 의 함수에 넘깁니다. 그래야 미리보기와 같은 화면이
 * 나옵니다.
 *
 * 숫자는 전부 src/lib.js 에서 받습니다. 진행중 판정·산업·직무·태그·
 * 기업 집계를 여기서 다시 만들지 않습니다 — 그러면 홈의 숫자와 기업
 * 페이지의 숫자가 어긋납니다.
 *
 * 빌드 한 번에 한 번만 만듭니다 (아래 memo). 공고 상세가 7천 쪽이라
 * 쪽마다 새로 만들면 빌드가 몇 배로 길어집니다.
 */
import { qualsOf } from '../conditions.js';
import { PLACE_FIXED } from '../place-fixed.js';
import {
  COLLECTED_AT, STALE_DAYS, JOBS, openJobs, closedJobs, isRecentlyClosed, isAlways, daysLeft,
  industriesOf, industrySlug, industries, rolesOf, roles, roleName,
  isNewToday, isOldPost, companyPages, scanRuns, scanStreak, jobTags, summaryOf, noticeReason, hasDetail, searchAlias, jobAbroad, jobPlace, jobSpots,
} from '../lib.js';
import { abroadLabel } from '../abroad.js';
import registry from '../data/companies.json';
import introDoc from '../data/company-intro.json';
import tagDoc from '../data/job-tags.json';
import { isTemp, minYears } from '../years.js';
import { toolWords } from '../tools.js';
import { termWords } from '../term-find.js';

const INTRO = introDoc.intro || {};
/* 그룹 통합 채용(삼성·한화 등)은 공고마다 계열사가 달라 그룹 전체 소개 한
   줄로는 그 계열사를 제대로 설명할 수 없습니다(2026-12-09 대표님 지적:
   한화투자증권·한화자산운용이 같은 "한화그룹 지주회사" 소개로 보임).
   계열사명(공고의 회사명 원문) → 그 계열사 자체를 소개하는 한 줄. */
const AFFILIATE_INTRO = introDoc.affiliateIntro || {};
const REG = registry.companies || [];
const REG_BY_SLUG = Object.fromEntries(REG.map((c) => [c.slug, c]));
const TAG_INDEX = tagDoc.index || {};

const DAY = 86400000;
const KST = 9 * 3600000;
/* 날짜 더하기는 한국시간으로 셉니다 — index.astro 의 같은 주석 참고. */
export const plusDays = (n) =>
  new Date(new Date(`${COLLECTED_AT}T00:00:00+09:00`).getTime() + n * DAY + KST)
    .toISOString().slice(0, 10);

/*
 * 공고 한 건을 화면용 짧은 모양으로.
 * 미리보기 data.json 의 jobs 와 같은 이름을 씁니다.
 *   id c(회사 slug) t(제목) k(경력) l(근무지) cl(마감일) f(처음 본 날)
 *   u(원문 주소) i(산업) r(직무) g(태그) al(상시) d(남은 일수)
 *   s(요약 { g 한 줄, d 업무, q 자격, p 우대, l 근무지 원문 })
 *   h(우리 상세 페이지가 있는가) y(회사가 요구하는 최소 연차) tp(계약직·인턴)
 */
export const toRow = (j, full = true) => {
  const s = summaryOf(j);
  const row = {
    id: j.id,
    c: j.companySlug,
    n: j.company,
    t: j.title,
    k: j.career || '',
    l: jobPlace(j),  // 비어 있으면 요약의 근무지에서 시·도를 뽑습니다 (lib.js jobPlace)
    cl: j.closesAt || '',
    f: (j.firstSeenAt || '').slice(0, 10),
    u: j.sourceUrl,
    i: industriesOf(j),
    r: rolesOf(j),
    g: jobTags(j),
  };
  // 검색용 다른 표기 (화면엔 안 보임). SK telecom → SK텔레콤 처럼 영문 회사명을 한글로도
  // 찾게 합니다(2026-11-26). 별칭이 있는 회사에만 붙여 데이터가 커지지 않게 합니다.
  const alias = searchAlias(j.company);
  if (alias) row.a = alias;
  // 검색용 (화면엔 안 보임, 2027-01-01): lo 근무지에 적힌 동네 이름 · kw 요약에 적힌 프로그램 이름
  const w = abroadLabel(jobAbroad(j));   // 해외 근무지의 나라·도시
  if (w) row.w = w;
  const lo = jobSpots(j);
  if (lo) row.lo = lo;
  const kw = [termWords(j.title, s, j.description), toolWords(j.title, s)].filter(Boolean).join(' ');
  if (kw) row.kw = kw;
  // 조건 검색용 (2026-12-27): y 요구 연차 · tp 계약직·인턴. 없으면 넣지 않아 용량을 아낍니다.
  /* 신입도 뽑는 공고의 「3년 이상」은 경력 지원자에게만 해당하는 연차입니다 (2027-01-01 공고 6,395건을 읽고) */
  const y = j.rv?.y ?? (/신입|무관/.test(j.career || '') ? 0 : minYears(j.title, s, j.description));
  if (y) row.y = y;
  if (j.rv?.tp !== undefined ? j.rv.tp : isTemp(j.title, s)) row.tp = 1;
  /* 「새 공고」 기준 (2026-12-27): 서치잡에 처음 들어온 지 7일 이내이고, 들어올 때 이미 회사가 올린 지
     30일이 넘은 공고(od)는 새 공고로 치지 않습니다. 게시일을 모르는 공고는 그대로 새 공고입니다. */
  if (isOldPost(j)) row.od = 1;
  if (isAlways(j)) row.al = 1;
  else row.d = daysLeft(j);
  const abio = AFFILIATE_INTRO[j.company] || (j.site ? `${(REG_BY_SLUG[j.companySlug] || {}).name || j.site} 채용 사이트에 올라온 ${j.company} 공고입니다.` : '');
  if (abio) row.ab = abio;
  if (s) {
    row.s = full
      ? { g: s.gist || '', d: s.duties || [], q: qualsOf(j, s), p: s.prefs || [], l: (PLACE_FIXED[j.id] || {}).place || j.rv?.lt || s.loc || '' }
      : { g: s.gist || (s.duties || [])[0] || '' };
  } else if (noticeReason(j)) {
    row.sk = 1;
  }
  row.h = hasDetail(j) ? 1 : 0;
  return row;
};

const afNames = (r, c) => {
  const names = new Set([...(r.affiliates || []), ...Object.keys(r.affiliateIndustry || {}), ...c.jobs.map((j) => j.company)]
    .map((x) => String(x || '').trim()).filter((x) => x && x !== (r.name || c.name)));
  return [...names].map((x) => { const a = searchAlias(x); return a ? `${x}=${a}` : x; });
};

let memo = null;

export const getData = () => {
  if (memo) return memo;
  const TODAY = COLLECTED_AT;
  const open = openJobs();
  const closed = closedJobs().filter(isRecentlyClosed);
  const jobs = open.map((j) => toRow(j));

  /* ── 기업 ─────────────────────────────────────────── */
  const openBy = {};
  const newBy = {};
  const closedBy = {};
  for (const j of open) {
    openBy[j.companySlug] = (openBy[j.companySlug] || 0) + 1;
    if (isNewToday(j)) newBy[j.companySlug] = (newBy[j.companySlug] || 0) + 1;
  }
  for (const j of closed) closedBy[j.companySlug] = (closedBy[j.companySlug] || 0) + 1;
  /* 등록 기업 전체를 싣습니다 — 「공고 없음」도 정보라는 10/28 결정.
     목록은 페이지가 있는 기업(companyPages)과 같습니다. 없는 주소로
     보내면 404 입니다. */
  const companies = companyPages().map((c) => {
    const r = REG_BY_SLUG[c.slug] || {};
    const name = r.name || c.name;
    /* 산업은 그 회사 공고에 붙은 것을 씁니다. 그룹 계열사는 공고마다
       산업이 다를 수 있어(industriesOf 의 affiliate 표) 등록부 값만 쓰면
       기업 목록의 산업 칩과 산업 페이지의 숫자가 어긋납니다. */
    const fromJobs = [];
    for (const j of c.jobs) for (const i of industriesOf(j)) if (!fromJobs.includes(i)) fromJobs.push(i);
    return {
      s: c.slug,
      n: name,
      i: fromJobs.length ? fromJobs : (r.industry || []),
      o: openBy[c.slug] || 0,
      x: closedBy[c.slug] || 0,
      w: newBy[c.slug] || 0,
      b: INTRO[name] || '',
      /* 그룹 통합 채용(LG·삼성 등) 표시 — 1 이면 공고마다 계열사 이름이 다릅니다.
         카드와 상세는 이 값이 있을 때 공고 자신의 회사명(j.n)을 보여줍니다. */
      g: (r.affiliates || r.affiliateIndustry || r.splitByTitle || c.jobs.some((j) => j.site)) ? 1 : 0,
      /* 기업 메뉴 검색용 (2027-01-01): 한 줄로 묶인 그룹의 계열사 이름과 한글 이름.
         「LG CNS」·「삼성중공업」으로 찾으면 0개사였습니다. */
      af: afNames(r, c),
      a: searchAlias(name),
    };
  }).sort((a, b) => b.o - a.o || a.n.localeCompare(b.n, 'ko'));

  /* ── 태그 사전 — 진행중 공고 수로 다시 셉니다 ─────────── */
  const live = {};
  for (const r of jobs) for (const t of r.g) live[t] = (live[t] || 0) + 1;
  const tagIndex = {};
  for (const [name, v] of Object.entries(TAG_INDEX)) {
    if (!live[name]) continue;
    tagIndex[name] = { s: v.slug || '', c: v.cat || '', n: live[name], k: v.link && v.slug ? 1 : 0 };
  }

  /* ── 마감 분포 14일 ───────────────────────────────── */
  const hist = [];
  for (let n = 0; n < 14; n += 1) {
    const day = plusDays(n);
    hist.push({ day, n: open.filter((j) => j.closesAt === day).length });
  }

  /* ── 점검 기록 — 최근 날짜가 앞 ───────────────────── */
  /* 기록(scans.json)은 전체 수집 때만 적힙니다. 한 회사만 따로 다시 수집한 날은 그때 들어온 공고가 빠져
     위의 「오늘 신규」(529)와 아래 그날 줄(114)이 달랐습니다. 그날 처음 들어온 공고가 더 많으면 그 수를 씁니다 (2027-01-01). */
  const todayNew = open.filter(isNewToday).length;
  const firstOn = {}; const oldOn = {};   // 들어올 때 이미 한 달 넘은 공고는 새 공고로 세지 않습니다 (lib.js isOldPost)
  for (const j of JOBS) {
    const d = (j.firstSeenAt || '').slice(0, 10);
    firstOn[d] = (firstOn[d] || 0) + 1;
    if (isOldPost(j)) oldOn[d] = (oldOn[d] || 0) + 1;
  }
  const scans = scanRuns().slice().reverse().map((r) => ({ day: r.day, t: r.times,
    n: r.day === TODAY ? todayNew : Math.max(r.new, firstOn[r.day] || 0) - (oldOn[r.day] || 0) }));
  const streak = scanStreak();
  const todayRun = scans.find((s) => s.day === TODAY);

  /* ── 산업 · 직무 ──────────────────────────────────── */
  const nameOf = Object.fromEntries(companies.map((c) => [c.s, c.n]));
  const grp = new Set(companies.filter((c) => c.g).map((c) => c.s));
  const inds = industries().map((x) => ({
    n: x.name,
    s: x.slug,
    c: x.jobs.length,
    w: x.jobs.filter(isNewToday).length,
    /* 산업 페이지의 「기업」 숫자와 같은 기준 — 그룹 통합 채용은 계열사를 따로 셉니다(2026-12-17 문구 점검). */
    k: new Set(x.jobs.map((j) => (grp.has(j.companySlug) && j.company ? j.company : nameOf[j.companySlug] || j.company))).size,
  }));
  const rs = roles().map((r) => ({ code: r.code, n: roleName(r.code), c: r.jobs.length }));

  const ago7 = plusDays(-6);
  const meta = {
    at: TODAY,
    scanTimes: todayRun ? todayRun.t : [],
    open: open.length,
    todayNew,
    week: open.filter((j) => (j.firstSeenAt || '').slice(0, 10) >= ago7 && !isOldPost(j)).length,
    ago7,
    todayClose: open.filter((j) => j.closesAt === TODAY).length,
    dated: open.filter((j) => !isAlways(j)).length,
    always: open.filter((j) => isAlways(j)).length,
    hiring: Object.keys(openBy).length,
    watched: companies.length,
    empty: companies.filter((c) => c.o === 0).length,
    streak,
    streakFrom: scans.length >= streak && streak ? scans[streak - 1].day : TODAY,
    perDay: 2,
    summarized: jobs.filter((j) => j.s).length,
    notice: jobs.filter((j) => j.sk).length,
    bare: jobs.filter((j) => !j.s && !j.sk).length,
    closedKept: closed.length,
    stale: STALE_DAYS,
  };

  memo = { meta, hist, industries: inds, roles: rs, companies, tagIndex, scans, jobs };
  return memo;
};

/* 산업 이름 → 주소. 산업 페이지가 있는 것만. */
export const indSlugOf = (name) => industrySlug(name);
export { JOBS };
