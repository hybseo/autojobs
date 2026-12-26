import raw from './data/jobs.json';
import registry from './data/companies.json';
import summaryDoc from './data/summaries.json';
import tagDoc from './data/job-tags.json';
import scanDoc from './data/scans.json';
import { TAGS, TAG_TOP } from './tags.js';
import { ROLE_RULES, stripTags, rolesOf as rolesByRule, roleName } from './roles.js';
export { roleName };

export const COLLECTED_AT = raw.collectedAt;

/*
 * 같은 공고가 두 번 들어온 것 걸러 내기 (2026-12-16 점검).
 * 회사·제목·원문 주소가 모두 같은 공고는 같은 공고입니다. 수집 번호를 바꾼
 * 회사(대웅제약 짧은 번호 → 긴 번호)나 목록에 같은 글이 두 번 걸린 회사(시프트업
 * 「…-2」)에서 생깁니다. 하나만 남기고, 남는 쪽은 ① 아직 회사 채용페이지에 있는 것
 * ② 요약이 있는 것 ③ 먼저 본 것 순으로 고릅니다. 빠진 번호의 주소는
 * scripts/build_redirects.mjs 가 남은 공고로 넘겨보냅니다(같은 규칙). 원문 주소가
 * 다르면 회사가 따로 올린 공고이므로(토스 「HR Coordinator」 2건 등) 그대로 둡니다.
 */
export const dupKey = (j) => `${j.companySlug}|${String(j.title || '').replace(/\s+/g, ' ').trim()}|${j.sourceUrl || j.id}`;
const keepRank = (j) => [j.goneAt ? 1 : 0, (summaryDoc.summaries || {})[j.id] ? 0 : 1, j.firstSeenAt || '9999', j.id.length, j.id];
const better = (a, b) => {
  const x = keepRank(a); const y = keepRank(b);
  for (let i = 0; i < x.length; i += 1) if (x[i] !== y[i]) return x[i] < y[i] ? a : b;
  return a;
};
const KEEPER = new Map();
for (const j of raw.jobs) {
  const k = dupKey(j);
  const cur = KEEPER.get(k);
  KEEPER.set(k, cur ? better(cur, j) : j);
}
export const JOBS = raw.jobs.filter((j) => KEEPER.get(dupKey(j)) === j);

/*
 * 오늘 기준 시각. 빌드 시점 날짜를 쓰되, 검증용으로 고정값을 허용합니다.
 *
 * 반드시 parseDate 와 같은 기준(한국시간 자정)이어야 합니다.
 * new Date('2026-08-27') 는 UTC 자정 = 한국시간 오전 9시로 해석됩니다.
 * 그러면 closesAt(한국시간 자정)이 TODAY 보다 9시간 이르게 되어,
 * 마감일이 오늘인 공고가 하루 일찍 목록에서 사라집니다.
 * 실제로 현대오토에버 40건이 마감 당일에 통째로 빠진 적이 있습니다.
 */
export const TODAY = new Date((process.env.TODAY ?? COLLECTED_AT) + 'T00:00:00+09:00');

const day = 86400000;

/**
 * 수집 데이터가 며칠 지났는지.
 *
 * 빌드 시점에 계산합니다. 갱신이 밀리면 사이트도 다시 빌드되지 않으므로,
 * 이 값이 그대로 굳어 화면에 남습니다. 그게 목적입니다.
 * 갱신이 멈춰도 화면은 멀쩡해 보이는 것이 가장 위험합니다.
 * 구직자가 마감된 공고를 오늘 것으로 착각하게 됩니다.
 */
export const STALE_DAYS = (() => {
  const c = new Date(COLLECTED_AT + 'T00:00:00+09:00');
  const now = new Date();
  const kstToday = new Date(
    new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10) + 'T00:00:00+09:00');
  return Math.max(0, Math.round((kstToday - c) / day));
})();
export const parseDate = (s) => new Date(s + 'T00:00:00+09:00');

/**
 * 상시채용 판정.
 *
 * 채용 시스템마다 상시채용을 표현하는 방식이 다릅니다.
 *  - 그리팅  : 마감일을 아예 비워둡니다. closesAt 이 빈 문자열입니다.
 *  - 리크루터: 마감일 칸이 필수라 먼 미래 날짜를 넣습니다. 2040-01-31 같은 값이 옵니다.
 * 그래서 "마감일 없음" 과 "접수 기간이 비정상적으로 김" 을 모두 상시로 봅니다.
 *
 * closesAt 이 비어 있는데 parseDate 를 태우면 Invalid Date 가 되고,
 * 그 뒤의 모든 날짜 비교가 조용히 false 가 됩니다. 반드시 여기서 먼저 걸러야 합니다.
 */
/*
 * 다만 마감이 60일 안으로 다가오면 기간이 아무리 길어도 마감 있는 공고입니다 (2026-12-26).
 * 전에는 9월에 올라와 오늘 마감되는 공고가 「상시 · 12.26 마감」으로 나왔고, 연말에 끝나는
 * 118건이 상시채용 탭에 묻혀 마감 임박 목록에 없었습니다.
 */
const ALWAYS_DAYS = 200;
const SOON_DAYS = 60;
export const isAlways = (j) => {
  if (!j.closesAt) return true;
  if (daysLeft(j) <= SOON_DAYS) return false;
  const s = parseDate(j.postedAt), e = parseDate(j.closesAt);
  return (e - s) / day > ALWAYS_DAYS;
};

/*
 * 회사가 채용 사이트에서 내린 공고.
 *
 * goneAt 은 수집기가 "어제까지 있었는데 오늘 사라졌다" 고 표시한 날짜입니다.
 * 페이지는 60일 남기지만(아래 STALE_DAYS 주석 참고) 목록에는 넣지 않습니다.
 * 지원할 수 없는 자리이기 때문입니다.
 */
export const isGone = (j) => Boolean(j.goneAt);

/*
 * 아직 지원할 수 있는 공고.
 *
 * 두 가지를 모두 봅니다.
 *   1) 마감일이 지나지 않았는가
 *   2) 회사가 내리지 않았는가(goneAt)
 *
 * 예전에는 마감일만 봤습니다. 그래서 마감일이 없는 상시채용 공고는 회사가
 * 내려도 목록에 남았습니다. 2026-09-28 기준 282건이 그런 상태였고, 그중에는
 * 18일 전에 사라진 망고부스트 공고처럼 원문이 이미 404 인 것도 있었습니다.
 * 구직자가 눌러도 지원할 수 없는 자리라 목록에서 뺍니다.
 */
export const openJobs = () =>
  JOBS.filter((j) => !isGone(j) && (!j.closesAt || parseDate(j.closesAt) >= TODAY));

/*
 * 마감된 공고. 기업 페이지 아카이브에 씁니다.
 *
 * 마감일이 지난 것과 회사가 내린 것을 모두 담습니다. 상시채용은 마감일이
 * 없지만 회사가 내리면 여기로 옵니다.
 */
export const closedJobs = () =>
  JOBS.filter((j) => isGone(j) || (j.closesAt && parseDate(j.closesAt) < TODAY));

/*
 * 마감 공고 보관 기간.
 *
 * 공고가 마감되면 다음 수집 때 데이터에서 빠지고, /job/{id}/ 페이지도
 * 사라져 404 가 됩니다. 구글은 색인한 주소를 한동안 계속 방문하므로
 * 404 가 쌓입니다. 실제로 색인 32개 중 14개가 404 였습니다.
 *
 * 그래서 마감 뒤에도 일정 기간 페이지를 남깁니다. 검색으로 들어온
 * 사람에게 "마감됐다" 고 알려주고 다른 공고로 안내하는 편이,
 * 빈손으로 돌려보내는 것보다 낫습니다.
 *
 * 60일로 잡은 근거: 구글이 404 를 색인에서 지우기까지 대개 1~2개월
 * 걸립니다. 실제로 이 사이트의 404 14건은 2026-07-16 에 처음 감지돼
 * 8-29 에도 재크롤링되고 있었습니다. 30일이면 보관이 끝나는 시점에
 * 구글이 아직 재방문 중이라 404 가 다시 생깁니다.
 *
 * 더 늘리면 마감 공고로도 검색 유입을 받을 수 있지만 데이터가 커집니다.
 * 하루 평균 11건이 마감되므로 30일 늘릴 때마다 약 330건이 쌓입니다.
 */
export const KEEP_DAYS = 60;

/** 보관 기간이 지나지 않은 마감 공고. 페이지를 남겨둡니다. */
export const isRecentlyClosed = (j) => {
  if (!j.closesAt) return false;
  const gone = (TODAY - parseDate(j.closesAt)) / day;
  return gone > 0 && gone <= KEEP_DAYS;
};

/** 남은 일수. 마감일이 없으면 Infinity 입니다. 정렬에 쓸 때 주의하세요. */
export const daysLeft = (j) =>
  j.closesAt ? Math.ceil((parseDate(j.closesAt) - TODAY) / day) : Infinity;

/** 정렬용 순번. 마감 있는 공고가 앞, 상시채용이 뒤로 갑니다. */
export const SORT_ALWAYS = 99999;
export const sortValue = (j) => (isAlways(j) ? SORT_ALWAYS : daysLeft(j));

/** 마감 임박순 비교기. 상시채용끼리는 최근 게시 순입니다. */
export const byDeadline = (a, b) => {
  const aa = isAlways(a), bb = isAlways(b);
  if (aa !== bb) return aa ? 1 : -1;
  if (aa) return (b.postedAt || '').localeCompare(a.postedAt || '');
  return daysLeft(a) - daysLeft(b);
};

/** 접수 기간 중 현재 위치. 0~1. 상시채용은 null 이라 게이지를 그리지 않습니다. */
export const progress = (j) => {
  if (isAlways(j)) return null;
  const s = parseDate(j.postedAt), e = parseDate(j.closesAt);
  /*
   * 등록일을 안 적은 공고가 106건 있습니다 (LS전선 41, LG전자 18 …).
   * 그러면 (TODAY - s) / (e - s) 가 NaN 이 되고, 카드의 기간 막대가
   * style="--p:NaN" 으로 나가 빈 막대와 빈 날짜 칸만 남습니다.
   * 마감일만 아는 공고는 기간을 그릴 수 없으니 상시 공고와 같은 취급으로
   * 막대를 아예 안 그립니다 — 마감일은 카드의 D- 배지에 이미 있습니다.
   * (2026-11-02 최종 점검에서 18쪽 36칸 발견)
   */
  if (!Number.isFinite(+s) || !Number.isFinite(+e) || +e <= +s) return null;
  return Math.max(0.02, Math.min(1, (TODAY - s) / (e - s)));
};

/*
 * 근무지 문자열에서 시도(addressRegion)를 뽑습니다.
 *
 * 구글 JobPosting 은 jobLocation.address.addressRegion 을 권장합니다.
 * 없다고 검색에서 빠지지는 않지만, 채울 수 있는 것은 채워둡니다.
 *
 * 원본 값이 제각각입니다. 실제로 관찰된 형태:
 *   "서울"            시도명 그대로
 *   "평택" "서산"      시군구명만
 *   "한국단자공업(인천 송도)"  회사명에 지역이 섞임
 *   "성서공장(본사)"    공장 이름만. 지역을 알 수 없음
 *   "미국" "독일"      해외
 *
 * 알 수 없으면 undefined 를 돌려줍니다. 억지로 추측하지 않습니다.
 * 잘못된 지역을 넣는 것이 비워두는 것보다 나쁩니다.
 */
// 순서가 중요합니다. 이름이 겹치는 경우 앞에 있는 것이 먼저 잡힙니다.
// "경기 광주시" 가 광주광역시로 잡히지 않도록 도 단위를 앞에 둡니다.
const SIDO = ['경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주',
              '서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종'];

// 시군구 → 시도. 실제 데이터에 나온 것만 담았습니다.
// 추측으로 늘리지 말고, 새 값이 관찰될 때 확인 후 추가하세요.
const CITY_TO_SIDO = {
  평택: '경기', 수원: '경기', 판교: '경기', 성남: '경기', 화성: '경기',
  동탄: '경기', 여주: '경기', 안산: '경기', 용인: '경기', 시흥: '경기',
  서산: '충남', 천안: '충남', 아산: '충남', 당진: '충남',
  충주: '충북', 청주: '충북', 전의: '세종',
  포항: '경북', 구미: '경북', 경주: '경북', 김천: '경북',
  창원: '경남', 김해: '경남', 양산: '경남',
  익산: '전북', 전주: '전북', 광양: '전남', 여수: '전남',
};

/*
 * 공고가 알려주지 않은 칸을 화면에 어떻게 쓸 것인가 (2026-11-02 대표님 결정)
 * ---------------------------------------------------------------------------
 * 근무지·고용형태는 "가져올 수 있는 건 가져오고, 없는 건 「제공정보 없음」" 입니다.
 *
 * 비워 두거나 칸을 숨기면 구직자는 우리가 빠뜨린 줄 압니다. 반대로 추측해서
 * 채우면 거짓이 됩니다(「근무지를 추측해서 채우지 않는다」 2026-10 결정).
 * 그래서 공고가 안 알려줬다는 사실을 그대로 적습니다.
 *
 * 요약의 근무지 칸에는 수집 당시 「미표기」, 「본사 (상세 주소 미표기)」 처럼
 * 사람이 쓴 말이 들어 있습니다. 그런 말도 여기서 한 가지 표현으로 모읍니다.
 * 화면마다 다른 말이 보이면 같은 뜻인지 알 수 없습니다.
 *
 * 쓰는 곳: 공고 상세, 공고 카드, 기업 상세 — 표시가 필요한 모든 화면.
 */
/* 2026-11-02 대표님: 「제공정보 없음으로 통일」.
   전에는 「제공정보 없음」이었습니다. 두 말이 화면에 섞여 있었습니다. */
export const UNSTATED = '제공정보 없음';

// 값이 들어 있으나 사실은 "안 적혀 있다" 는 뜻인 말들.
const UNSTATED_WORDS = /^(미표기|미공개|미정|없음|해당\s*없음|협의|추후\s*협의|협의\s*후\s*결정|비공개|-{1,2})$/;

export const stated = (v) => {
  const s = String(v ?? '').trim();
  if (!s) return '';
  // 「미표기 (공고의 근무지 칸에 회사명만 적혀 있습니다)」 처럼 꼬리말이 붙은 것까지 봅니다.
  const head = s.split(/[(（]/)[0].trim();
  if (UNSTATED_WORDS.test(head)) return '';
  return s;
};

// 화면에 바로 쓸 값. 없으면 「제공정보 없음」.
export const shown = (v) => stated(v) || UNSTATED;

// 「제공정보 없음」으로 보여야 하는가. 흐린 글씨로 칠할 때 씁니다.
export const isUnstated = (v) => !stated(v);

/*
 * 고용형태를 다루던 employmentCode 는 없앴습니다 (2026-11-02 대표님 지시).
 * 공고가 고용형태를 적어 주는 곳이 드물어 거의 전부 빈 값이었습니다.
 * 화면(목록 칩·상세 메타)과 JobPosting 스키마에서 모두 뺐습니다.
 * 되살릴 일이 생기면 이 자리에 다시 두고, career 로 FULL_TIME 을 정하는
 * 예전 방식으로는 돌아가지 마세요 — 그게 처음의 잘못이었습니다.
 */

export const addressRegion = (location) => {
  const s = (location || '').trim();
  if (!s) return undefined;

  // 여러 지역이 적힌 경우("서울/경기") 문자열에서 먼저 나오는 쪽을 씁니다.
  // 목록 순서로 고르면 "서울/경기" 가 경기로 잡혀 어색해집니다.
  // 같은 위치에서 겹치면 더 긴 이름이 우선입니다("경기 광주시" → 경기).
  let best;
  for (const v of SIDO) {
    const i = s.indexOf(v);
    if (i < 0) continue;
    if (!best || i < best.i) best = { i, v };
  }
  if (best) return best.v;

  for (const [city, sido] of Object.entries(CITY_TO_SIDO)) {
    if (s.includes(city)) return sido;
  }
  return undefined;   // 공장 이름만 있거나 해외인 경우
};

/*
 * 산업 분류.
 *
 * companies.json 의 industry 태그를 그대로 씁니다. 코드에 산업 목록을
 * 박아두지 않으므로, 태그만 붙이면 산업 페이지가 저절로 생깁니다.
 *
 * 한 회사가 여러 산업에 걸칩니다. 42dot 은 자동차부품이면서 IT 이고,
 * 원익은 기계장비이면서 반도체입니다. 그런 회사의 공고는 양쪽 산업에
 * 모두 나옵니다. 중복이지만 그게 실제에 맞습니다. 42dot 엔지니어를
 * 찾는 사람은 자동차에서도, IT 에서도 찾을 수 있어야 합니다.
 *
 * 주소에 한글을 쓸 수 없어 영문 슬러그를 둡니다.
 * 한번 정한 슬러그는 바꾸지 마세요. 색인된 주소가 깨집니다.
 */
const INDUSTRY_SLUG = {
  '자동차부품': 'auto-parts',
  '로봇': 'robotics',
  '반도체': 'semiconductor',
  '기계장비': 'machinery',
  '전기전자': 'electronics',
  '소재': 'materials',
  'IT': 'it',
  '게임': 'game',
  /*
   * 게임·엔터·미디어 — 2026-11-26 대표님 지시로 게임 칸에 엔터·미디어를 묶었습니다.
   * 주소는 예전 게임 칸 주소(/industry/game/)를 그대로 씁니다. 이미 색인된
   * 주소를 깨지 않기 위해서입니다.
   */
  '게임·엔터·미디어': 'game',
  '물류': 'logistics',
  '화학': 'chemical',
  '기계': 'machinery',
  '금융': 'finance',
  '제약바이오': 'pharma-bio',
  /*
   * 조선·방산·철강·항공을 한 칸으로 묶습니다(2026-10-01).
   *
   * 네 분야를 따로 두면 각각 열 곳 안팎이라 페이지가 빈약합니다. 회사도
   * 서로 걸칩니다. 한화에어로스페이스는 방산이면서 항공, HD현대중공업은
   * 조선이면서 기계, 포스코는 철강이면서 소재입니다.
   *
   * 구직자 쪽에서도 이 분야는 묶이는 편이 자연스럽습니다. 조선 설계와
   * 방산 기계 설계는 후보가 겹칩니다.
   */
  /*
   * 중공업·화학·소재 — 2026-10-01.
   *
   * 처음에는 '중공업·방산'(heavy-defense)으로 조선·방산·철강·항공만
   * 담았는데 72건에 그쳤습니다. 기계장비·소재·화학·물류 태그도 각각
   * 1~57건이라 페이지를 만들 수 없는 크기였습니다.
   *
   * 넷을 한 칸으로 합쳤습니다. 들어가는 회사가 실제로 겹칩니다.
   *   포스코    철강이면서 소재(퓨처엠)
   *   한화      방산이면서 화학(솔루션)
   *   OCI      화학이면서 반도체 소재
   *
   * 이름에 방산이 빠졌지만 한화에어로스페이스·LIG·빅텍은 기계·전기전자
   * 태그도 함께 갖고 있고, 검색으로도 걸립니다.
   */
  '중공업·화학·소재': 'heavy-chem',
  /*
   * 2026-11-26 대표님 지시로 추가. 코스피 시가총액 상위 100곳 중 산업 범위 밖이라
   * 빠져 있던 회사들을 넣으면서 세 칸을 새로 만들었습니다.
   *   금융              은행·증권·보험·카드 (금융지주는 계열사로)
   *   소비재·식품        화장품·식품·담배
   *   건설·운송·에너지    건설·항공·해운·전력 (하이브는 2026-11-26 게임·엔터·미디어로 옮김)
   * '금융': 'finance' 는 위에 이미 있습니다.
   */
  '소비재·식품': 'consumer-food',
  '건설·운송·에너지': 'construction-transport-energy',
};

// slug → 회사 산업 목록
const CO_INDUSTRY = Object.fromEntries(
  (registry.companies || []).map((c) => [c.slug, c.industry || []]));

/*
 * 그룹 어댑터는 항목 하나가 여러 계열사를 담습니다.
 * LG그룹 하나에 LG전자·LG이노텍·로보스타가 함께 들어옵니다.
 * 그런데 계열사마다 산업이 다릅니다. 로보스타는 로봇이지 자동차부품이
 * 아닌데, 항목 태그를 그대로 쓰면 자동차부품까지 붙습니다.
 *
 * 그래서 companies.json 의 affiliateIndustry 로 계열사별 산업을 둡니다.
 * 계열사명이 표에 없으면 항목의 기본 industry 를 씁니다.
 */
const CO_AFFILIATE = Object.fromEntries(
  (registry.companies || [])
    .filter((c) => c.affiliateIndustry)
    .map((c) => [c.slug, c.affiliateIndustry]));

const normCo = (v) => String(v || '').replace(/[\s\.,()㈜/]|주식회사/g, '').toLowerCase();

export const industriesOf = (job) => {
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

export const industrySlug = (name) =>
  INDUSTRY_SLUG[name] || name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/*
 * 페이지와 필터로 내보낼 산업.
 *
 * 원칙: 그 산업을 겨냥해 회사를 모았을 때만 페이지를 만듭니다.
 *
 *   자동차부품  KAICA 742개사를 훑어 40곳 등록      → 페이지 있음
 *   로봇       목록 30곳을 만들어 훑음             → 페이지 있음
 *   반도체     KSIA 218곳 목록을 만들어 훑음        → 페이지 있음
 *   전기전자   KRX 상장사 295곳을 훑음              → 페이지 있음
 *   IT        KRX 상장사 231곳을 훑음              → 페이지 있음
 *   제약바이오  시총 상위 제약·바이오·의료기기를 훑음   → 페이지 있음
 *
 * 소재·기계장비·물류·화학 태그도 붙어 있지만 페이지는 만들지
 * 않습니다. 그 산업을 겨냥해 회사를 모은 적이 없고, 그룹 계열사를
 * 분류하다 파생된 것이기 때문입니다. 물류 1건짜리 페이지를 만들면
 * "왜 이 회사만 있지" 싶은 화면이 됩니다.
 *
 * 태그는 그대로 둡니다. 회사 정보로서 의미가 있고, 나중에 그 산업을
 * 제대로 파고들어 회사를 모으면 아래 목록에 한 줄 추가하는 것으로
 * 페이지가 열립니다.
 */
/*
 * 중공업·화학·소재 — 2026-10-01 추가.
 *
 * 조선·방산·철강·항공을 겨냥해 회사를 모았습니다. 한화오션·현대로템·
 * 현대제철·한국항공우주·휴스틸·동국제강을 새로 등록하고, HD현대 조선
 * 계열 6곳과 한화 방산 계열, 삼성중공업을 이 분류로 묶었습니다.
 *
 * 네 분야를 따로 두지 않은 이유: 각각 열 곳 안팎이라 페이지가 빈약하고,
 * 회사도 서로 걸칩니다(한화에어로스페이스는 방산이면서 항공,
 * HD현대중공업은 조선이면서 기계).
 */
/*
 * 게임을 IT 에서 떼어냈습니다 (2026-11-02 대표님 지시).
 *
 * IT 한 칸이 2,678건으로 전체의 54% 였습니다. 그 안에 게임사 18곳이
 * 539건을 차지하고 있어, 분야로 좁히는 의미가 거의 없었습니다. 떼고 나니
 * IT 2,139건(43%) 이 되었습니다.
 *
 * 어느 회사를 옮겼나 — companies.json 의 industry 를 ['게임'] 으로 바꾼
 * 18곳입니다. 고른 근거는 두 가지뿐입니다.
 *   · company-intro.json 의 한 줄 소개에 「게임」이 들어 있는 곳
 *   · 소개가 없어도 공고 대부분에 게임 태그가 붙은 곳
 *     (넥슨 108건 중 69건 · PUBG STUDIOS 16건 중 9건)
 *
 * 일부러 IT 에 남긴 세 곳이 있습니다. 게임이 한 축일 뿐인 회사입니다.
 *   NHN        「게임·결제·클라우드를 아우르는 IT 그룹」 65건 중 게임 태그 5건
 *   이스트에이드  「포털 줌닷컴과 보안·게임 사업」 32건 중 4건
 *   에임드      「게임·앱 퍼포먼스 마케팅」 — 게임사가 아니라 마케팅 회사
 */
/*
 * 금융·소비재·식품·건설·운송·에너지 — 2026-11-26 추가 (대표님 지시).
 * 코스피 시가총액 상위 100곳(2026-11-25 종가) 중 산업 범위 밖이라 빠져 있던
 * 회사를 겨냥해 모았습니다. 금융지주는 은행·증권·보험 계열사로 넣었습니다.
 */
/*
 * 게임·엔터·미디어 — 2026-11-26. 게임 칸에 엔터(기획사·음악)·미디어(방송·영화·
 * 드라마 제작·애니·웹툰·광고)를 묶었습니다(대표님 지시). 하이브·키다리스튜디오가
 * 함께 들어왔습니다.
 */
const PAGE_INDUSTRIES = ['자동차부품', '반도체', '로봇', '전기전자', 'IT', '게임·엔터·미디어', '제약바이오', '중공업·화학·소재',
  '금융', '소비재·식품', '건설·운송·에너지'];

/** 페이지를 만들 산업만. 각 산업의 접수중 공고 수와 함께 돌려줍니다. */
export const industries = () => {
  const m = new Map();
  for (const j of openJobs()) {
    for (const name of industriesOf(j)) {
      if (!PAGE_INDUSTRIES.includes(name)) continue;
      if (!m.has(name)) m.set(name, { name, slug: industrySlug(name), jobs: [] });
      m.get(name).jobs.push(j);
    }
  }
  return [...m.values()].sort((a, b) => b.jobs.length - a.jobs.length);
};

export const byIndustry = (slug) => industries().find((i) => i.slug === slug);


/*
 * 직무 분류.
 *
 * 왜 필요한가
 *   지금까지는 회사별로만 볼 수 있었습니다. 그런데 구직자는 "삼성에 뭐 있나"
 *   보다 "회로설계 자리 있나" 로 찾습니다. 자기 직무로 걸러 보게 합니다.
 *
 * 어떻게 나누는가
 *   공고에 직무 필드가 따로 없습니다. 회사마다 제각각이라 있어도 못 씁니다.
 *   제목과 본문의 말을 보고 정합니다.
 *
 *   제목을 먼저 봅니다. 제목에 없을 때만 본문 앞 600자를 봅니다.
 *   본문 전체를 보면 스쳐 지나간 단어까지 잡혀 엉뚱하게 분류됩니다.
 *   실제로 본문 1200자를 봤더니 "AI" 가 592건으로 부풀었습니다.
 *
 *   한 공고에 최대 세 개까지만 답니다. 더 달면 무엇으로 찾아도 다 나와서
 *   거르는 의미가 없어집니다.
 *
 * 2026-09-12 기준 2,418건 중 68% 가 분류됩니다.
 * 남은 32% 는 장학생 선발·그룹 공채·인재풀·해외법인 관리자처럼 직무가
 * 정해지지 않은 공고입니다. 억지로 붙이지 않습니다.
 *
 * 규칙을 고칠 때
 *   한 직무의 건수가 갑자기 튀면 너무 넓게 잡은 것입니다. 전체의 15% 를
 *   넘는 직무가 생기면 규칙을 좁히세요.
 *
 * 2026-10-28 손질
 * --------------
 * 위의 15% 규칙을 AI·머신러닝이 이미 넘고 있었습니다. 860건(16.2%)이었고
 * 그중 529건이 본문에서 걸린 것이었습니다. 본문 앞 600자는 회사 소개문이라,
 * 스트라드비전·라이드플럭스처럼 모든 공고 앞에 "AI 기반 …" 을 붙이는 회사는
 * 공고가 통째로 AI 직무가 됐습니다. 사내 변리사 공고까지 AI 였습니다.
 *
 * 구간을 담당업무·자격요건으로 좁혀도 나아지지 않았습니다(860 → 874건).
 * 자격요건에 "자율주행·로보틱스 분야 특허 경험" 처럼 분야가 적혀 있어
 * 그것을 직무로 읽기 때문입니다.
 *
 * 원인은 \bAI\b 가 너무 넓은 것이었습니다. 뒤에 오는 말을 요구하도록
 * 바꿨습니다(AI 엔지니어·AI 모델·AI 플랫폼 …). 그냥 "AI" 한 단어로는
 * 걸리지 않습니다.
 *
 *   AI·머신러닝  860건(16.2%) → 356건(6.7%)
 *   15% 넘는 직무 없음
 *
 * 영문 제목도 함께 넣었습니다. 영문으로만 쓴 공고가 1,357건인데 그중
 * 457건이 분류되지 않고 있었습니다. Embedded·Developer·Product Manager·
 * Designer 처럼 실제 제목에서 뽑은 말만 넣었고, 추측으로 넣지 않았습니다.
 *
 *   직무가 붙는 공고  3,680건(69.3%) → 4,061건(76.5%)
 *
 * 그래도 직무가 없는 공고는 기술 태그의 상위 분류로 분야를 보여줍니다
 * (rolesOrFields 참고). 둘을 합치면 86.3% 입니다.
 */
/* 직무 규칙(ROLE_RULES)·roleName 은 src/roles.js 에 있습니다.
   요약과 산업을 함께 넘겨야 제목에 직무가 없는 공고도 맞게 붙습니다 (2026-12-26).
   알림 스크립트(scripts/notify_delta.mjs)도 똑같이 넘깁니다. 공고 하나에 한 번만 계산합니다. */
const roleMemo = new WeakMap();
export const rolesOf = (job) => {
  let got = roleMemo.get(job);
  if (!got) {
    got = rolesByRule(job, { sum: summaryOf(job), inds: industriesOf(job) });
    roleMemo.set(job, got);
  }
  return got;
};


/*
 * 기술·역량 태그 (2026-10-28)
 * ===========================
 * 사전은 tags.js 에 있습니다. 여기서는 공고 하나에 붙는 태그를 셉니다.
 *
 * 왜 본문 전체를 보는가
 *   직무는 제목을 먼저 보고 본문은 보조로 씁니다. 한 공고에 직무가 여럿이면
 *   거르는 의미가 없기 때문입니다. 태그는 반대입니다. 요구하는 기술이
 *   여럿이면 길도 여럿이어야 맞습니다. 그래서 본문 전체를 봅니다.
 *
 * 태그를 매번 세는 것이 느리지 않은가
 *   공고 5,311건 × 하위 252개 = 134만 번입니다. 빌드할 때 한 번이라
 *   괜찮습니다. 느려지면 수집 단계에서 미리 계산해 jobs.json 에
 *   담는 쪽으로 옮기세요.
 *
 * 나중에 요약이 생기면
 *   요약에서 뽑는 편이 정확합니다. 공고 20건으로 재보니 원문 기준 114개,
 *   요약 기준 95개였고 줄어든 19개는 전부 안내문에서 걸린 것이었습니다
 *   ("채용담당자 유선 문의", 복지의 "영어 Fluent"). 요약에는 그런 글이
 *   없어 저절로 걸러집니다. 요약이 쌓이면 여기를 요약 기준으로 바꾸세요.
 */
const tagText = (job) =>
  (job.title || '') + '\n' + stripTags(job.description);

/** 공고 하나에 붙는 기술 태그 이름들. 없으면 빈 배열입니다. */
export const tagsOf = (job) => {
  const text = tagText(job);
  const out = [];
  for (const [, subs] of TAGS) {
    for (const [name, re] of subs) {
      if (re.test(text)) out.push(name);
    }
  }
  return out;
};

/** 태그가 속한 상위 분류들. 중복은 없앱니다. */
export const tagTopsOf = (job) => [
  ...new Set(tagsOf(job).map((t) => TAG_TOP[t]).filter(Boolean)),
];

/** 태그별 접수중 건수. 태그 페이지를 만들 때 씁니다. */
export const tagCounts = () => {
  const n = {};
  for (const j of openJobs()) {
    for (const t of tagsOf(j)) n[t] = (n[t] || 0) + 1;
  }
  return n;
};


/*
 * 공고가 어느 길에 속하는지 (2026-10-28)
 * ======================================
 * 직무가 붙지 않는 공고가 1,250건(23.5%) 있습니다. 제목이 영문이거나
 * ("Senior Product Manager"), 제목이 너무 짧거나("R&D_TBR 타이어 설계"),
 * 그룹 공채처럼 직무가 정해지지 않은 공고입니다.
 *
 * 그런 공고도 기술 태그는 붙는 경우가 많습니다. 태그의 상위 분류를
 * 「분야」로 보여주면 길이 생깁니다. 사전을 두 번 쓰는 셈이라 새 규칙을
 * 따로 만들지 않아도 됩니다.
 *
 *   직무만          4,061건 (76.5%)
 *   + 분야로 보완    4,583건 (86.3%)
 *
 * 직무가 있으면 분야는 보여주지 않습니다. 둘 다 보여주면 같은 말이
 * 두 줄로 겹칩니다.
 */
export const fieldsOf = (job) =>
  rolesOf(job).length ? [] : tagTopsOf(job).slice(0, 3);

/** 직무 또는 분야. 화면에서 "이 공고가 속한 곳" 을 보여줄 때 씁니다. */
export const pathsOf = (job) => {
  const roles = rolesOf(job);
  if (roles.length) return roles.map((r) => ({ kind: 'role', code: r, name: roleName(r) }));
  return fieldsOf(job).map((f) => ({ kind: 'field', code: f, name: f }));
};

/** 공고가 있는 직무만. 건수와 함께 많은 순으로 돌려줍니다. */
export const roles = () => {
  const m = new Map();
  for (const j of openJobs()) {
    for (const code of rolesOf(j)) {
      if (!m.has(code)) m.set(code, { code, name: roleName(code), jobs: [] });
      m.get(code).jobs.push(j);
    }
  }
  return [...m.values()].sort((a, b) => b.jobs.length - a.jobs.length);
};

export const byRole = (code) => roles().find((r) => r.code === code);

/*
 * 회사 목록.
 *
 * 대표 이름은 companies.json 의 name 을 씁니다.
 *
 * 예전에는 첫 공고의 company 값을 썼는데, 그룹 어댑터는 계열사가 한
 * 항목에 섞여 있어 데이터 순서에 따라 이름이 바뀌었습니다. LG그룹
 * 페이지 제목이 어느 날은 "LG전자", 어느 날은 "LG Magna" 가 됐습니다.
 * 실제로 마감 공고 화면에서 제목은 LG전자인데 아래 목록은
 * "LG Magna 진행중 공고" 로 나와 어긋났습니다.
 */
const REG_NAME = Object.fromEntries(
  (registry.companies || []).map((c) => [c.slug, c.name]));

export const companies = () => {
  const m = new Map();
  for (const j of JOBS) {
    if (!m.has(j.companySlug))
      m.set(j.companySlug, {
        slug: j.companySlug,
        name: REG_NAME[j.companySlug] || j.company,
        jobs: [],
      });
    m.get(j.companySlug).jobs.push(j);
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
};

/*
 * 페이지를 만들어 둘 회사 목록. (2026-10-21)
 *
 * 왜 companies() 와 따로 두는가
 * -----------------------------
 * companies() 는 "공고가 있는 회사" 입니다. 그래서 그 회사의 공고가
 * 하나도 없는 날에는 목록에서 빠지고, /company/그회사/ 페이지도 같이
 * 사라집니다. 다음 날 공고가 올라오면 페이지도 돌아옵니다.
 *
 * 문제는 그 사이입니다. 구글은 전에 수집해 둔 주소로 다시 오는데,
 * 페이지가 없으니 404 를 받습니다. 2026-10-20 하루 치 기록에서
 * 실제로 이런 404 가 잡혔습니다.
 *
 *   /company/daou-tech/   /company/ckd/   /company/apsystems/
 *
 * 그날 기준 등록된 425곳 중 48곳이 공고 0건이었습니다. 회사는 멀쩡히
 * 살아 있고 지금 뽑는 자리가 없을 뿐인데, 검색엔진에는 "없는 주소" 로
 * 보입니다. 한 번 그렇게 찍히면 다시 수집하러 오는 간격이 길어집니다.
 *
 * 그래서 등록돼 있고 끄지 않은 회사는 공고가 0건이어도 페이지를
 * 남깁니다. 화면에는 "지금은 진행중인 공고가 없습니다" 가 나옵니다.
 * 공고가 올라오면 그 자리가 저절로 채워집니다.
 *
 * companies() 는 왜 안 고쳤는가
 * ------------------------------
 * 홈의 "기업별로 보기" 목록과 소개 페이지의 기업 수가 그걸 씁니다.
 * 거기까지 늘리면 방문자에게 빈 페이지로 가는 링크를 48개 보여주고,
 * 기업 수도 실제 공고가 있는 곳보다 부풀려집니다. 사람이 보는 목록과
 * 검색엔진에 열어두는 주소는 달라도 됩니다.
 *
 * enabled:false 는 넣지 않습니다
 * -------------------------------
 * 수집을 일부러 끈 회사입니다. 다시 켤 생각이 없는 곳까지 페이지를
 * 남길 이유는 없습니다. 끈 회사의 주소가 검색엔진에 남아 있다면 그건
 * 404 가 맞습니다.
 */
const REG_ENABLED = (registry.companies || [])
  .filter((c) => c && c.slug && c.enabled !== false);

export const companyPages = () => {
  const list = companies();
  const have = new Set(list.map((c) => c.slug));
  const extra = REG_ENABLED
    .filter((c) => !have.has(c.slug))
    .map((c) => ({ slug: c.slug, name: c.name, jobs: [] }));
  return [...list, ...extra].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
};

/*
 * 공고가 없는 회사도 이름을 찾을 수 있어야 합니다. 못 찾으면 기업
 * 페이지가 제목을 만들다가 빌드가 멈춥니다.
 */
export const byCompany = (slug) =>
  companyPages().find((c) => c.slug === slug);

/*
 * 회사명 검색 별칭.
 *
 * 회사명이 영문이면 한글로 검색해도 안 나옵니다. "네이버" 로 찾으면
 * NAVER WEBTOON 만 걸렸는데, 그건 공고 제목에 "[네이버웹툰]" 이 한글로
 * 들어 있었기 때문입니다. NAVER·NAVER Cloud 는 제목까지 영문이라
 * 아무리 쳐도 안 나왔습니다.
 *
 * 반대도 마찬가지입니다. 한글 회사명을 영문으로 검색하는 사람도 있습니다.
 *
 * 그래서 검색용 텍스트에 다른 표기를 함께 넣습니다. 화면에는 보이지
 * 않고 검색에만 쓰입니다.
 */
const NAME_ALIAS = {
  'NAVER': '네이버',
  'NAVER Cloud': '네이버 네이버클라우드 클라우드',
  'NAVER LABS': '네이버 네이버랩스 랩스',
  'NAVER WEBTOON': '네이버 네이버웹툰 웹툰',
  'SNOW': '스노우 네이버',
  'SK on': '에스케이온 SK온',
  'SK ons': '에스케이온 SK온',
  'SK siltron': '에스케이실트론 SK실트론',
  /*
   * 2026-11-26 대표님이 「SK텔레콤」으로 검색했는데 안 나온다고 하셔서 추가.
   * SK 통합 채용은 회사명을 영문으로 줍니다(SK telecom). 한글로 치면 걸리지 않았습니다.
   * SK하이닉스도 같은 문제였습니다. SK 계열사 영문 표기를 모두 넣습니다.
   */
  'SK telecom': '에스케이텔레콤 SK텔레콤 SKT 텔레콤',
  'SK broadband': '에스케이브로드밴드 SK브로드밴드 브로드밴드',
  'SK hynix': '에스케이하이닉스 SK하이닉스 하이닉스',
  'SK chemicals(GC)': '에스케이케미칼 SK케미칼',
  'SK chemicals(LS)': '에스케이케미칼 SK케미칼',
  'SK energy': '에스케이에너지 SK에너지',
  'SK innovation': '에스케이이노베이션 SK이노베이션',
  'SK materials': '에스케이머티리얼즈 SK머티리얼즈',
  'SK specialty': '에스케이스페셜티 SK스페셜티',
  'SK magic': '에스케이매직 SK매직',
  'SK geo centric': '에스케이지오센트릭 SK지오센트릭',
  'SK enmove': '에스케이엔무브 SK엔무브',
  'SK earthon': '에스케이어스온 SK어스온',
  'SK IE Technology': '에스케이아이이테크놀로지 SK아이이테크놀로지 SKIET',
  'LG Magna': '엘지마그나 LG마그나',
  'HL Klemove': '에이치엘클레무브 HL클레무브 만도',
  '42dot': '포티투닷',
  'OCI': '오씨아이',
};

/** 검색용 별칭. 없으면 빈 문자열입니다. */
export const searchAlias = (name) => NAME_ALIAS[name] || '';

/**
 * JobPosting 구조화 데이터.
 * 구글은 페이지에 직무 설명 본문이 있을 것을 요구합니다.
 * 본문이 없는 공고(이미지 게시)에는 스키마를 넣지 않습니다. null 을 반환합니다.
 *
 * validThrough 는 마감일이 있을 때만 넣습니다. 빈 값으로 넣으면
 * "T23:59:59+09:00" 같은 깨진 날짜가 나가 구조화 데이터 오류가 됩니다.
 *
 * datePosted 는 필수입니다 (2026-10-06)
 * -------------------------------------
 * 구글 Search Console 이 "'datePosted' 입력란이 누락되었습니다" 를 심각한
 * 문제로 보고했습니다. 당시 351건이 postedAt 이 비어 있었습니다. 게시일을
 * 아예 주지 않는 채용 시스템이 있기 때문입니다(시프트업·SOOP·네오위즈,
 * 그리팅 일부, LS전선).
 *
 * 그래서 순서를 둡니다.
 *   1. postedAt     소스가 준 실제 게시일
 *   2. firstSeenAt  우리 데이터에 처음 나타난 날 (fetch_jobs.py 가 붙입니다.
 *                   한 번 정하면 바뀌지 않습니다)
 *   3. 둘 다 없으면 스키마를 넣지 않습니다. 빈 값으로 보내면 오류가 되고,
 *      안 보내면 그냥 카드 대상이 아닌 것이 됩니다. 빈 값보다 낫습니다.
 */

/*
 * 구글에 보낼 게시일을 고릅니다.
 *
 * 미래 날짜를 걸러내는 이유 (2026-10-07)
 * --------------------------------------
 * LG 는 게시일로 쓸 값이 접수 시작일(recStartDate)뿐인데, 접수가 아직
 * 시작되지 않은 공고를 미리 올려둡니다. 실제로 수집일이 10-07 인데
 * "[LG전자] R&D 석/박사 해외 유학생 채용" 의 게시일이 10-09 로
 * 들어왔습니다.
 *
 * 공고가 지금 화면에 보이고 있다면 게시는 이미 된 것입니다. 그런데
 * datePosted 를 모레로 적으면 "아직 게시되지 않은 공고" 라는 뜻이 되어
 * 구조화 데이터가 사실과 달라집니다. 그런 경우에는 우리가 처음 본 날로
 * 되돌립니다. 그게 확인된 사실입니다.
 *
 * 마감일(validThrough)은 미래여야 정상이므로 손대지 않습니다.
 *
 * 비교 기준은 TODAY 가 아니라 COLLECTED_AT 입니다. TODAY 는 검증용으로
 * 바꿀 수 있는 값이고, 여기서 묻는 것은 "수집한 날 기준으로 이미 게시된
 * 공고인가" 입니다.
 */
const pickDatePosted = (j) => {
  const posted = (j.postedAt || '').trim();
  if (posted && posted <= COLLECTED_AT) return posted;
  return (j.firstSeenAt || '').trim();
};

/*
 * 이 공고가 자체 상세 페이지를 가지는가.
 *
 * 왜 함수로 빼는가 (2026-10-10)
 * -----------------------------
 * 같은 규칙이 네 군데에 흩어져 있었고 그중 셋이 서로 달랐습니다.
 *
 *   JobCard.astro      본문이 "빈 값만 아니면" 내부 링크
 *   job/[id].astro     본문이 "50자 이상" 일 때만 페이지 생성
 *   job/[id].astro     관련 공고 링크도 "빈 값만 아니면" 내부 링크
 *   lib.js 스키마       "50자 미만이면" 스키마 없음
 *
 * 그래서 본문이 1~49자인 공고는 링크는 걸리는데 페이지가 없어 404 가
 * 납니다. 2026-10-10 기준 컴투스 공고 1건이 실제로 그랬습니다
 * (본문이 '<p><br></p>' 11자).
 *
 * 숫자를 고칠 일이 생겨도 이제 이 한 줄만 고치면 네 곳이 같이 바뀝니다.
 */
export const DETAIL_MIN = 50;
/*
 * 판정은 "다 치운 뒤에 남는 내용" 으로 합니다 (2026-10-20).
 *
 * 원래는 받아온 본문 길이를 그대로 재고 있었습니다. 그런데 본문에
 * 그림이 통째로 박혀 있는 공고가 있어서(cleanBody 주석 참고), 읽을
 * 글은 한 줄도 없는데 길이가 50만 자로 잡히는 일이 생깁니다. 그러면
 * 상세 페이지를 만들어 놓고 빈 화면을 보여 주게 됩니다.
 *
 * 그래서 화면에 실제로 그릴 내용으로 잽니다. 2026-10-20 기준 이 변경으로
 * 상세 페이지 유무가 바뀌는 공고는 0건입니다(전수 6,670건 확인). 앞으로
 * 그림만 들어온 공고가 생기면 그때는 페이지를 만들지 않고 원문으로
 * 보냅니다 — 빈 페이지보다 그게 맞습니다.
 *
 * cleanBody 는 이 줄보다 아래에 적혀 있습니다. 함수 몸통은 부를 때
 * 실행되므로 순서는 문제되지 않습니다.
 */
/*
 * 상세 페이지는 요약으로 만듭니다 (2026-11-02 대표님 지시)
 * ========================================================
 * 버전2 원칙은 「우리 요약이 본문이고, 원문은 회사 사이트로 보내는
 * 버튼」입니다. 그런데 요약 4,479건을 써 놓고도 화면은 10월 내내 원문을
 * 그대로 그리고 있었습니다. summaries.json 을 읽는 곳이 경력 구분과
 * 태그뿐이었습니다.
 *
 * 그래서 판정 기준을 본문 길이에서 요약 유무로 바꿉니다.
 *
 *   바뀌기 전   본문 50자 이상            4,364건
 *   바뀐 뒤     쓸 수 있는 요약이 있음      4,479건
 *
 *   새로 생기는 페이지 235건
 *     요약은 썼는데 원문이 짧아 밖으로 밀려 나가던 공고입니다.
 *     SK온 보안정책 담당자·SK하이닉스 부속의원 전문의 같은 것들입니다.
 *   없어지는 페이지 120건
 *     전부 안내문입니다. 원문은 있지만 한 자리의 담당업무가 아니라
 *     모집부문 표만 있는 것이라, 표를 복사해 보여주느니 회사 페이지로
 *     보내는 편이 낫습니다.
 *
 * 「쓸 수 있는 요약」은 안내문(skip)이 아니고 담당 업무가 한 줄이라도
 * 있는 것입니다. 담당 업무가 비면 제목과 자격요건뿐이라 목록 카드보다
 * 나을 것이 없습니다 (2026-11-02 에 그런 19건을 안내문으로 돌렸습니다).
 */
const SUMMARIES = summaryDoc.summaries || {};

/** 이 공고의 요약. 없거나 안내문이면 null 입니다. */
export const summaryOf = (j) => {
  const s = SUMMARIES[j.id];
  if (!s || s.skip) return null;
  if (!(s.duties || []).length) return null;
  return s;
};

/** 이 공고가 안내문으로 분류된 이유. 아니면 빈 문자열입니다. */
export const noticeReason = (j) => {
  const s = SUMMARIES[j.id];
  return s && s.skip ? String(s.skip) : '';
};

export const hasDetail = (j) => !!summaryOf(j);

/*
 * 목록 카드·지역 필터·검색에 쓰는 근무지 (2026-12-16).
 * 수집한 근무지(job.location)가 비어 있는 공고가 2,800건쯤 되는데, 그중 1,600건쯤은
 * 요약의 근무지 칸(공고 본문에 적힌 그대로)에 「경기 시흥시 …」 처럼 근무지가 있습니다.
 * 그때는 거기서 시·도만 뽑아 씁니다. 공고에 적힌 말에서 뽑는 것이라 「회사 본사로
 * 추측해 채우지 않는다」(2026-11-01)는 결정과 어긋나지 않습니다. 시·도를 못 뽑으면
 * 전국·해외만 알아보고, 그 밖에는 짧은 지명(「음성공장」)만 그대로 씁니다.
 */
export const jobPlace = (j) => {
  const own = stated(j.location);
  if (own) return own;
  const raw = stated((SUMMARIES[j.id] || {}).loc);
  if (!raw) return '';
  const sido = addressRegion(raw);
  if (sido) return sido;
  if (/전국/.test(raw)) return '전국';
  if (/해외|overseas/i.test(raw)) return '해외';
  return raw.length <= 20 ? raw : '';
};

/*
 * 보관만 하는 페이지 (2026-11-02 대표님 지시: 「기존대로 남기고 외부에서는
 * 못 보게」)
 *
 * 요약 기준으로 바꾸면서 페이지를 잃는 공고가 1,034건 생겼고, 그중
 * 824건이 회사가 이미 내린 공고였습니다. 전에는 원문이 있어 페이지가
 * 있었고 구글이 색인했을 수 있습니다. 지우면 그 주소가 404 가 됩니다.
 *
 * 그래서 페이지는 그대로 만들되
 *   · 검색에는 내보내지 않습니다 (noindex, 사이트맵에서도 뺍니다)
 *   · 원문은 싣지 않습니다. 마감 사실과 같은 기업·산업의 진행중 공고만
 *     안내합니다
 *
 * 목록에는 원래 안 나옵니다. 회사가 내린 공고이기 때문입니다.
 */
export const isArchivedPage = (j) => {
  if (summaryOf(j)) return false;          // 요약이 있으면 보통 페이지입니다
  if (!isGone(j)) return false;            // 아직 열려 있으면 만들지 않습니다
  const body = cleanBody(j.description);
  return !!body && body.trim().length >= DETAIL_MIN;   // 전에 페이지가 있던 것만
};

/** 페이지를 만들 공고 — 보통 페이지 + 보관 페이지. */
export const detailPages = () => JOBS.filter((j) => hasDetail(j) || isArchivedPage(j));

/*
 * 기술·역량 태그 (2026-11-02)
 * ===========================
 * 태그는 scripts/build_tags.mjs 가 요약에서 뽑아 job-tags.json 에 넣어
 * 둡니다. 원문이 아니라 요약에서 뽑기 때문에 안내문·복지에 섞인 낱말이
 * 걸리지 않습니다 (위 tagsOf 주석에 적어 둔 그대로입니다).
 *
 * 여기 있는 함수들이 /tech/{slug}/ 페이지를 만듭니다. 태그 310개 중
 * 링크로 쓰기로 한 것만 페이지가 됩니다. 건수가 너무 적은 태그까지
 * 페이지를 만들면 빈 페이지가 쌓입니다.
 */
const TAG_BY_JOB = tagDoc.tags || {};
const TAG_INDEX = tagDoc.index || {};

/*
 * 수집 기록 (2026-11-02)
 * ======================
 * fetch_jobs.py 가 돌 때마다 scans.json 에 한 줄씩 적습니다.
 * /scan/ 페이지가 이 값을 그대로 보여줍니다.
 *
 * 깃 커밋 기록에서 매번 뽑지 않는 이유는 빌드하는 곳이 저장소를 얕게
 * 받아 오면 기록이 없을 수 있기 때문입니다. 화면에 쓰는 값은 파일로
 * 들고 있는 편이 안전합니다.
 */
export const scanRuns = () => (scanDoc.runs || [])
  .filter((r) => r && r.day)
  .map((r) => ({ day: r.day, times: r.times || [], new: r.new || 0 }))
  .sort((a, b) => a.day.localeCompare(b.day));

/**
 * 마지막 기록일부터 거꾸로 하루도 안 빠진 날 수.
 * 하루라도 비면 거기서 끊습니다 — 「35일 연속」은 검증 가능한 문장이어야 합니다.
 */
export const scanStreak = () => {
  const runs = scanRuns();
  if (!runs.length) return 0;
  const have = new Set(runs.map((r) => r.day));
  let n = 0;
  const d = new Date(`${runs[runs.length - 1].day}T00:00:00Z`);
  while (have.has(d.toISOString().slice(0, 10))) {
    n += 1;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return n;
};

/** 공고에 붙은 태그 이름들. 구체적인 것부터 줄 세워져 있습니다. */
export const jobTags = (j) => TAG_BY_JOB[j.id] || [];

/** 태그 하나의 사전 정보. 없으면 null 입니다. */
export const tagInfo = (name) => TAG_INDEX[name] || null;

/*
 * 페이지를 만들 태그들. 건수 많은 순입니다.
 *
 * 건수는 job-tags.json 의 count 를 믿지 않고 여기서 다시 셉니다.
 * 그 값은 태그를 뽑던 시점의 접수중 건수라, 그 뒤 수집이 돌면
 * 어긋납니다. 실제로 Python 이 index 에는 674, 지금 접수중으로는
 * 547 이었습니다. 목록의 숫자와 페이지의 숫자가 다르면 바로 눈에
 * 띕니다. 빌드할 때 한 번 세므로 비용은 문제되지 않습니다.
 */
const liveTagCount = (() => {
  let memo = null;
  return () => {
    if (memo) return memo;
    memo = {};
    for (const j of openJobs()) {
      for (const t of jobTags(j)) memo[t] = (memo[t] || 0) + 1;
    }
    return memo;
  };
})();

export const techPages = () => {
  const n = liveTagCount();
  return Object.entries(TAG_INDEX)
    .filter(([name, v]) => v.link && v.slug && (n[name] || 0) > 0)
    .map(([name, v]) => ({ name, slug: v.slug, cat: v.cat || '', count: n[name] }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'));
};

const TECH_BY_SLUG = Object.fromEntries(techPages().map((t) => [t.slug, t]));

/** 주소로 태그 찾기. 그 태그가 붙은 접수중 공고도 함께 돌려줍니다. */
export const byTech = (slug) => {
  const t = TECH_BY_SLUG[slug];
  if (!t) return null;
  const jobs = openJobs().filter((j) => jobTags(j).includes(t.name));
  return { ...t, jobs };
};

/**
 * 이 태그와 함께 요구되는 태그들.
 * 「AUTOSAR 를 요구하는 공고가 기능안전도 함께 요구한다」를 세어 줍니다.
 */
/*
 * 「여기서 갈 수 있는 곳」 건수 (2026-11-02)
 * ==========================================
 * 공고 상세마다 회사·산업×직무·기술별 건수를 세어 보여줍니다.
 *
 * 공고 쪽마다 전수로 세면 안 됩니다. 처음에 그렇게 했더니 한 쪽에
 * 300ms 가 걸렸습니다. rolesOf 는 제목에 정규식 수십 개를 돌리는
 * 함수라, 6,848쪽 × 4,973건이면 빌드가 몇 배로 길어집니다.
 *
 * 그래서 접수중 공고를 한 번만 훑어 표를 만들어 둡니다.
 */
const doorCounts = (() => {
  let memo = null;
  return () => {
    if (memo) return memo;
    const co = {};
    const indRole = {};
    const tag = {};
    for (const j of openJobs()) {
      co[j.companySlug] = (co[j.companySlug] || 0) + 1;
      const is = industriesOf(j);
      const rs = rolesOf(j);
      for (const i of is) for (const r of rs) {
        const k = `${i}|${r}`;
        indRole[k] = (indRole[k] || 0) + 1;
      }
      for (const t of jobTags(j)) tag[t] = (tag[t] || 0) + 1;
    }
    memo = { co, indRole, tag };
    return memo;
  };
})();

/* 받침에 따라 을/를 을 고릅니다. 「패키징·기판를」 처럼 어색해지는 것을 막습니다.
   끝 글자가 한글이 아니면(AUTOSAR·RF) 「를」로 둡니다 — 읽을 때 그렇게 읽습니다. */
/*
 * 을/를 고르기.
 *
 * 한글은 받침을 보면 틀릴 일이 없습니다. 영문은 읽는 소리를 알아야 합니다 —
 * Python 은 「파이썬」이라 「을」, AUTOSAR 은 「아우토사」라 「를」입니다.
 * 글자만 보고는 알 수 없고, 그렇다고 발음표를 추측해서 넣을 수도 없습니다.
 * 전에는 영문에 무조건 「를」을 붙여 「Python를 요구하는」이 기술 페이지
 * 299쪽의 설명문에 나갔습니다 (2026-11-02 최종 점검).
 *
 * 그래서 한글이 아니면 조사를 아예 붙이지 않습니다. 「Python 요구하는
 * 채용공고」, 「Python 쓰는 공고」는 목록 제목으로 자연스럽게 읽히고,
 * 무엇보다 틀리지 않습니다.
 */
export const objParticle = (word) => {
  const ch = String(word || '').trim().slice(-1);
  const code = ch.charCodeAt(0);
  if (!(code >= 0xac00 && code <= 0xd7a3)) return '';
  return (code - 0xac00) % 28 === 0 ? '를' : '을';
};

/** 이 공고에서 갈 수 있는 곳들. 건수 적은 순입니다(좁은 문이 더 쓸모 있습니다). */
export const doorsOf = (job) => {
  const c = doorCounts();
  const out = [];
  const same = (c.co[job.companySlug] || 0) - 1;
  if (same > 0) out.push({ label: `${job.company}의 다른 공고`, n: same, href: `/company/${job.companySlug}/` });

  const ind = industriesOf(job)[0];
  const rc = rolesOf(job)[0];
  if (ind && rc) {
    const n = c.indRole[`${ind}|${rc}`] || 0;
    if (n > 0) out.push({ label: `${ind} × ${roleName(rc)}`, n, href: `/role/${rc}/` });
  }
  for (const name of jobTags(job).slice(0, 3)) {
    const info = TAG_INDEX[name];
    if (!info || !info.link || !info.slug) continue;
    const n = c.tag[name] || 0;
    if (n > 0) out.push({ label: `${name}${objParticle(name)} 쓰는 공고`, n, href: `/tech/${info.slug}/` });
  }
  return out.sort((a, b) => a.n - b.n);
};

export const tagsWith = (name, jobs) => {
  const n = {};
  for (const j of jobs) {
    for (const t of jobTags(j)) {
      if (t !== name && TAG_INDEX[t] && TAG_INDEX[t].link) n[t] = (n[t] || 0) + 1;
    }
  }
  return Object.entries(n)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'))
    .map(([tag, count]) => ({ tag, count, slug: (TAG_INDEX[tag] || {}).slug }));
};

/*
 * 공고 본문의 이미지를 "보일 때 불러오기" 로 바꿉니다 (2026-10-12)
 * ------------------------------------------------------------------
 * 느린 쪽 100명 중 1명이 첫 화면을 보는 데 8.1초를 기다리고 있었습니다.
 * 모바일에서 이 정도면 대부분 떠납니다.
 *
 * 원인은 공고 본문에 박혀 있는 이미지입니다. 본문은 회사 채용 시스템에서
 * 받아온 HTML 을 그대로 그리는데, 그 안에 첨부 이미지가 들어 있습니다.
 *
 *   본문에 이미지가 든 공고   1,681건 / 전체 6,244건
 *   이미지 총 개수            3,191개 (한 공고에 최대 22개)
 *   가장 많은 곳              opening-attachments.greetinghr.com  1,683개
 *
 * 이 이미지들은 대부분 화면 아래쪽에 있어 처음에는 보이지도 않는데,
 * 브라우저는 기본적으로 전부 내려받고 나서야 페이지를 다 그렸다고
 * 판단합니다. 그래서 첫 화면이 늦어집니다.
 *
 * loading="lazy" 를 붙이면 화면에 들어올 때까지 미룹니다. 요즘 브라우저는
 * 화면에 가까운 이미지는 알아서 미리 받으므로, 위쪽 이미지가 늦게 뜨는
 * 일은 없습니다.
 *
 * decoding="async" 는 그림을 푸는 작업이 화면 그리기를 막지 않게 합니다.
 *
 * 왜 수집할 때가 아니라 그릴 때 손대는가
 * ---------------------------------------
 * 수집기(fetch_jobs.py)에서 바꾸면 공고갱신을 한 번 돌려야 반영됩니다.
 * 한 시간 반이 걸립니다. 여기서 바꾸면 이미 모아둔 6,244건에 바로
 * 적용되고, 고칠 곳도 한 군데입니다.
 *
 * 이미 loading 이 붙어 있는 것은 건드리지 않습니다. 회사가 일부러
 * 적어 뒀을 수 있어 우리가 뒤집지 않습니다.
 *
 * 첫 번째 이미지는 미루면 안 됩니다
 * ----------------------------------
 * 처음에 전부 미뤘더니 오히려 느려졌습니다. 재 보고 알았습니다.
 *
 *            첫 화면 뜨는 시점(LCP)    load 완료
 *   개선 전          560ms              645ms
 *   전부 미룸      1,000ms  ← 나빠짐     562ms
 *   첫 장만 남김     아래 측정값 참고
 *
 * 본문 맨 위 이미지는 대개 화면 안에 들어와 있고, 바로 그것이 "첫
 * 화면이 떴다" 를 판정하는 기준이 됩니다. 그걸 미루면 판정도 같이
 * 늦어집니다. 그래서 첫 장은 그대로 두고 둘째부터 미룹니다.
 *
 * 공고당 이미지가 1개인 것이 1,031건으로 가장 많은데, 그런 공고는
 * 아무것도 바뀌지 않습니다. 이미지가 여러 개인 650여 건에서 효과가
 * 납니다. 한 공고에 22개까지 있습니다.
 */
/*
 * 공고 본문에서 남의 <script> 를 걷어냅니다. (2026-10-16)
 *
 * 왜 필요한가
 * -----------
 * 본문은 회사가 쓴 HTML 을 그대로 보여줍니다(job/[id].astro 의 set:html).
 * 그래서 회사 페이지에 있던 <script> 태그까지 같이 들어옵니다.
 * 2026-10-16 기준 상세페이지가 있는 5,137건 중 21건이 그랬고, 전부
 * 네오위즈였습니다. 들어 있던 것은 이렇습니다.
 *
 *   <script src="/js/share-buttons.js"></script>
 *
 * 주소가 "/" 로 시작하는 상대 주소라, 우리 페이지에서는 네오위즈가 아니라
 * searchjob.co.kr/js/share-buttons.js 를 찾습니다. 그런 파일은 없으니
 * 404 가 납니다. 구글 서치콘솔에서 쫓던 404 중 일부가 이것이었습니다.
 *
 * 더 큰 문제는 구조화 데이터였습니다
 * -----------------------------------
 * 구조화 데이터는 <script type="application/ld+json"> 안에 JSON 으로
 * 넣습니다. 그 JSON 안에 본문이 들어가는데, 본문에 </script> 가 있으면
 * 브라우저가 거기서 블록이 끝난 줄 알고 JSON 을 잘라 버립니다.
 *
 *   PARSE FAIL: Unterminated string in JSON at position 2455
 *
 * 그래서 그 21건은 구글 채용정보에 노출되지 않았습니다. 서치콘솔이
 * "파싱할 수 없는 구조화된 데이터 · 잘못된 값 유형" 으로 알려준 것이
 * 이것입니다.
 *
 * 잘리는 문제 자체는 ldJson() 의 escape 로 막았습니다. 여기서 또 한 번
 * 지우는 이유는 다릅니다. 남이 쓴 자바스크립트를 우리 페이지에서 실행할
 * 이유가 없습니다.
 *
 * <style> <link> <iframe> 는 두는 이유
 * ------------------------------------
 * 같이 확인했더니 <link> 65건, <style> 19건, <iframe> 106건이 있었습니다.
 * iframe 은 대부분 유튜브 회사 소개 영상이어서 지우면 내용이 사라집니다.
 * style 19건은 전부 body·a·p 같은 공통 요소를 건드려서 위험하긴 한데,
 * 지우면 회사가 꾸민 글꼴과 색이 함께 사라집니다. 2026-10-16 에
 * script 만 지우기로 정했습니다. 문제가 생기면 그때 다시 봅니다.
 *
 * 닫는 태그가 없는 경우도 지웁니다
 * ---------------------------------
 * <script ...> 만 있고 </script> 가 없으면 브라우저는 그 뒤 본문 전체를
 * 코드로 읽습니다. 쌍을 먼저 지우고, 남은 한쪽도 지웁니다.
 */
export const stripScripts = (htmlText) => {
  if (!htmlText) return htmlText;
  return htmlText
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<script\b[^>]*>/gi, '')
    .replace(/<\/script\s*>/gi, '');
};

/*
 * 본문에 통째로 박힌 그림을 걷어냅니다. (2026-10-20)
 *
 * 무슨 일이 있었나
 * ----------------
 * 2026-10-19 15:00 공고갱신부터 배포가 멈췄습니다. 빌드가 이렇게
 * 끝났습니다.
 *
 *   [page-size-guard] 가장 큰 페이지
 *     1.  6,337KB  /job/slworld-130983/      ← 한도 3,994KB
 *   → 가장 큰 페이지에 남은 여유 -2,241KB
 *
 * 에스엘 공고 하나 때문입니다. 본문이 3,073KB 인데 그중 2,652KB 가
 * 그림 두 장이었습니다.
 *
 * 보통 그림은 주소만 들어옵니다(<img src="https://...">). 그러면 본문에
 * 들어가는 건 주소 한 줄입니다. 그런데 어떤 채용 시스템은 그림 파일
 * 자체를 글자로 바꿔서 본문 안에 적어 넣습니다.
 *
 *   <img src="data:image/png;base64,iVBORw0KGgoAAAANSUh...">
 *                                   └─ 이게 190만 자까지 이어집니다
 *
 * 그림 1장이 본문 190만 자가 됩니다. 게다가 페이지에는 본문이 두 번
 * 들어갑니다 — 사람이 읽는 쪽과 구글에 보내는 구조화 데이터 쪽.
 * 그래서 3MB 공고가 6.3MB 페이지가 됩니다.
 *
 * 얼마나 있나 (2026-10-20 전수 조사)
 * -----------------------------------
 *   박혀 있는 공고        41건 / 6,670건
 *   박힌 그림 합계         6.27MB
 *   가장 큰 것            에스엘 slworld-130983 (190만 자 1장)
 *   회사                  에스엘·케이씨텍·세방전지·동아쏘시오·GC계열 등
 *
 * 걷어내면
 * --------
 *   에스엘      3,073KB → 421KB   (읽을 글자 48,699자 그대로 남음)
 *   케이씨텍      313KB →  73KB
 *   클래시스      549KB →   1KB   (읽을 글자 931자)
 *   GC계열 20건    40KB →  0.3KB  (회사 로고였습니다)
 *
 * 상세 페이지가 없어지는 공고는 0건입니다. 41건 모두 그림을 빼도 읽을
 * 내용이 남습니다. GC계열은 박힌 것이 로고라 빼는 쪽이 오히려 낫습니다.
 *
 * <img> 는 태그를 통째로 지웁니다
 * -------------------------------
 * 안쪽 글자만 비워 <img src=""> 로 남기면 브라우저가 지금 보고 있는
 * 페이지 주소를 그림으로 또 받아 갑니다. 처음 만들 때 실제로 23건이
 * 그렇게 남는 것을 확인하고 고쳤습니다.
 *
 * ";base64," 를 반드시 같이 봅니다
 * --------------------------------
 * 그냥 "data:" 로 찾으면 안 됩니다. 기술스택을 적은 공고 5건에
 * "Data: PostgreSQL, MySQL..." 같은 영어 문장이 있습니다. 그것까지
 * 지워 버립니다. 조사해 보고 알았습니다.
 *
 * 왜 수집할 때가 아니라 그릴 때 하는가
 * -------------------------------------
 * lazyImages 와 같은 이유입니다. 수집기를 고치면 공고갱신을 한 번
 * 돌려야 반영되고 한 시간 반이 걸립니다. 여기서 고치면 이미 모아둔
 * 것에 바로 적용됩니다.
 *
 * 그림이 안 보이게 됩니다
 * -----------------------
 * 에스엘 공고의 모집 포스터는 화면에서 사라집니다. 대신 글로 적힌
 * 48,699자가 남고, 포스터는 "원문 사이트" 를 눌러 보면 됩니다.
 * 6MB 를 받다가 멈추는 것보다 낫다고 보고 이렇게 정했습니다.
 */
const BASE64_DATA = /data:[a-z0-9.+-]*\/?[a-z0-9.+-]*;base64,/i;
export const stripDataImages = (htmlText) => {
  if (!htmlText) return htmlText;
  return htmlText
    // 그림 태그는 통째로.
    .replace(/<img\b[^>]*>/gi, (tag) => (BASE64_DATA.test(tag) ? '' : tag))
    .replace(/<source\b[^>]*>/gi, (tag) => (BASE64_DATA.test(tag) ? '' : tag))
    // 그 밖의 자리(style 의 background-image 등)는 내용물만 비웁니다.
    .replace(/data:[a-z0-9.+-]*\/?[a-z0-9.+-]*;base64,[A-Za-z0-9+/=\s]*/gi, '');
};

/*
 * 본문을 손보는 순서를 한 군데로 모았습니다. (2026-10-20)
 *
 * 화면에 그리는 쪽과 구글에 보내는 쪽이 같은 내용이어야 합니다. 전에
 * 같은 규칙이 네 군데에 흩어져 셋이 서로 달라서 404 가 났습니다
 * (hasDetail 주석 참고). 또 그러지 않게 여기 하나만 둡니다.
 *
 * 순서가 중요합니다. <script> 를 먼저 지웁니다. 지울 태그 안에 들어
 * 있는 <img> 를 따로 건드리지 않게 하기 위해서입니다.
 */
export const cleanBody = (htmlText) => stripDataImages(stripScripts(htmlText));

export const lazyImages = (htmlText) => {
  if (!htmlText) return htmlText;
  let n = 0;
  return htmlText.replace(/<img\b[^>]*>/gi, (tag) => {
    n += 1;
    // 첫 장은 화면 안에 있을 가능성이 높아 그대로 둡니다.
    if (n === 1) return tag;
    if (/\bloading\s*=/i.test(tag)) return tag;
    const extra = /\bdecoding\s*=/i.test(tag)
      ? ' loading="lazy"'
      : ' loading="lazy" decoding="async"';
    // 홑따옴표로 닫히는 경우(/>)를 살려 둡니다.
    return tag.replace(/\s*\/?>$/, (end) => extra + end);
  });
};

/*
 * 구조화 데이터를 <script> 안에 안전하게 넣습니다. (2026-10-16)
 *
 * 무슨 일이 있었나
 * ----------------
 * 그냥 JSON.stringify 한 값을 넣고 있었습니다. 그런데 JSON 은 "<" 를
 * 특별하게 다루지 않습니다. 본문 안에 </script> 가 있으면 그 글자가
 * 그대로 나가고, 브라우저는 거기서 <script> 블록이 끝났다고 봅니다.
 * JSON 은 문장 중간에서 잘려 버립니다.
 *
 *   PARSE FAIL: Unterminated string in JSON at position 2455
 *
 * 구글은 이것을 "파싱할 수 없는 구조화된 데이터" 로 보고하고, 그 페이지는
 * 채용정보 검색 결과에서 빠집니다. 2026-10-16 메일로 알려 왔습니다.
 *
 * 어떻게 막나
 * -----------
 * "<" ">" "&" 를 JSON 의 유니코드 표기로 바꿉니다. < 는 JSON 규격
 * 그대로이고, 읽는 쪽에서 되돌리면 글자가 완전히 같습니다. 즉 구글이
 * 받는 내용은 하나도 달라지지 않고, 블록이 끊기는 일만 없어집니다.
 *
 * U+2028 · U+2029 도 같이 바꿉니다. JSON 은 허용하지만 자바스크립트
 * 문자열에서는 줄바꿈으로 취급되어, 엄격한 파서에서 사고가 납니다.
 * s2w 공고 14건에 실제로 들어 있었습니다.
 *
 * 왜 Base.astro 가 아니라 여기 두는가
 * ------------------------------------
 * 구조화 데이터를 내는 페이지가 홈·산업·직무·기업·공고 다섯 종류입니다.
 * 넣는 곳은 Base.astro 한 군데지만, 규칙은 데이터 쪽 규칙이라 다른
 * 스키마 함수들과 함께 둡니다. 새 페이지를 만들어도 Base 를 쓰면
 * 자동으로 적용됩니다.
 */
export const ldJson = (obj) =>
  JSON.stringify(obj)
    .replace(/</g, '\\u003C')
    .replace(/>/g, '\\u003E')
    .replace(/&/g, '\\u0026')
    // U+2028 · U+2029 는 소스에 그대로 적으면 자바스크립트가 줄바꿈으로
    // 읽어 파일 자체가 깨집니다. 그래서 문자 코드로 만들어 씁니다.
    .replace(new RegExp(String.fromCharCode(0x2028), 'g'), '\\u2028')
    .replace(new RegExp(String.fromCharCode(0x2029), 'g'), '\\u2029');

/*
 * 구인정보 스키마를 내보낼 최소 글자 수.
 *
 * 요약이 이보다 짧으면 JobPosting 을 아예 만들지 않습니다. 얇은 구인정보를
 * 올려 사이트 전체 평가를 떨어뜨리느니 그 몇 건이 구인 검색에서 빠지는
 * 편이 낫습니다. 페이지와 목록에는 그대로 남습니다.
 * 2026-11-02 기준 요약 5,970건 중 51건이 여기에 걸립니다.
 */
export const SCHEMA_MIN = 150;

/*
 * 해외 근무 공고의 나라 (2026-12-22 코드 점검).
 *
 * 구조화 데이터의 addressCountry 를 모든 공고에 'KR' 로 적고 있어서, 베트남·
 * 미국·일본 근무 공고 170건이 구글에 「한국 근무」로 나갔습니다.
 *
 * 공고에 적힌 근무지와 제목에서 나라 이름을 찾습니다. 나라가 딱 하나이고 국내
 * 지명이 섞여 있지 않을 때만 그 나라로 보냅니다. 여러 곳이거나(「미국 / 멕시코」,
 * 「서울 및 해외 현장」) 나라를 알 수 없으면 구조화 데이터를 내지 않습니다.
 * 틀린 나라를 보내는 것보다 구인 검색에서 빠지는 편이 낫습니다. 페이지와
 * 목록에는 그대로 나옵니다.
 */
const COUNTRY = [
  ['US', /미국|\bUSA?\b|,\s*(CA|TX|AZ|MI|NY|CT)\b|Detroit|New York/],
  ['VN', /베트남|viet ?nam|하노이|호치민/i], ['JP', /일본|도쿄|오사카|\bjapan\b|\btokyo\b/i],
  ['CN', /중국|북경|베이징|상해|상하이|광저우|\bchina\b/i], ['HU', /헝가리|hungary/i],
  ['ID', /인도네시아|indonesia/i], ['IN', /인도(?!네시아)|\bindia\b/i],
  ['SG', /싱가포르|singapore/i], ['HK', /홍콩|hong ?kong/i], ['TW', /대만|타이완|타이난|taiwan/i],
  ['GB', /영국|런던|\bUK\b/], ['MY', /말레이시아|malaysia/i], ['MX', /멕시코|mexico/i],
  ['CA', /캐나다|canada|\(QC\)/i], ['DE', /독일|germany/i], ['PL', /폴란드|poland/i],
  ['CZ', /체코|czech/i], ['SK', /슬로바키아|slovakia/i], ['TH', /태국|thailand/i],
  ['PH', /필리핀|philippines/i], ['FR', /프랑스|france/i], ['TR', /튀르키예|터키|turkey/i],
  ['BR', /브라질|brazil/i], ['AE', /아랍에미리트|두바이|\bUAE\b/], ['SA', /사우디/],
  ['AU', /호주|australia/i], ['IQ', /이라크/], ['CL', /칠레/],
];
const DOMESTIC = /서울|부산|대구|인천|광주(?!우)|대전|울산|세종|경기|강원|충[북남청]|전[북남라]|경[북남상]|제주|분당|판교|수원|안성|아산|천안|국내|본사|한국|korea|\bKOR\b/i;

/** 국내면 'KR', 해외인데 나라가 하나로 정해지면 그 나라, 아니면 null. */
export const jobCountry = (j) => {
  const place = jobPlace(j);
  if (!/^해외/.test(place)) return 'KR';
  const raw = stated((SUMMARIES[j.id] || {}).loc);
  // 근무지에 나라가 적혀 있으면 그것만 봅니다. 없을 때만 제목을 봅니다.
  for (const text of [raw, j.title || '']) {
    if (text === raw && DOMESTIC.test(raw)) return null;
    const hit = COUNTRY.filter(([, re]) => re.test(text)).map(([c]) => c);
    if (hit.length === 1) return hit[0];
    if (hit.length > 1) return null;
  }
  return null;
};

export const jobPostingSchema = (j, pageUrl) => {
  if (!hasDetail(j)) return null;
  // 회사가 내린 공고는 채용공고로 알리지 않습니다 (2026-12-15, job/[id].astro 주석 참고).
  if (isGone(j)) return null;
  const datePosted = pickDatePosted(j);
  if (!datePosted) return null;
  /*
   * 고용형태는 넣지 않습니다 (2026-11-02 대표님 지시)
   *
   * 전에는 career(신입/경력/무관)를 보고 FULL_TIME 을 넣었습니다. 잘못된
   * 짝짓기였습니다 — 신입이냐 경력이냐는 **경력 요건** 이고, 정규직이냐
   * 계약직이냐는 **고용형태** 입니다. 계약직 공고에도 FULL_TIME 이 나갔습니다.
   *
   * 그래서 공고가 알려준 값만 쓰도록 바꿨는데, 실제로 고용형태를 적어 주는
   * 공고가 드물어 거의 전부 빈 값이었습니다. 쓸모가 없어 칸 자체를 뺐습니다.
   * employmentType 은 구글이 요구하는 필수 칸이 아니라 빼도 문제없습니다.
   *
   * 모르는 것을 FULL_TIME 이라고 되돌리는 일은 하지 마세요. 그게 처음의
   * 잘못이었습니다.
   */
  /*
   * description 은 화면에 보이는 요약으로 만듭니다 (2026-11-02)
   * ==========================================================
   * 전에는 cleanBody(j.description) 즉 회사 원문을 보냈습니다. 그런데
   * 같은 날 화면이 우리 요약을 그리도록 바뀌면서 둘이 어긋났습니다.
   * 구조화 데이터의 내용은 사용자에게 보여야 한다는 것이 구글의 명시적
   * 요구라, 어긋난 채로 두는 것이 바꾸는 것보다 위험합니다.
   *
   * 분량이 줄어드는 것은 감수합니다
   *   원문 평균 2,020자 → 요약 평균 539자
   *   구글 구인정보는 "완전한 직무 설명" 을 요구합니다. 요약은 책임·자격·
   *   우대를 다 담지만 분량은 4분의 1입니다. 그래서 너무 짧은 것은 아예
   *   내보내지 않습니다(아래 SCHEMA_MIN).
   *
   * HTML 서식으로 보냅니다
   *   구글이 <p>·<ul> 을 권장합니다. 평문 한 덩어리로 보내면 같은 글자
   *   수라도 더 얇게 평가됩니다.
   *
   * 되돌리려면 이 블록을 cleanBody(j.description) 한 줄로 바꾸면 됩니다.
   * 단 원문을 jobs.json 에서 빼고 난 뒤에는 되돌릴 수 없습니다.
   */
  const sum = summaryOf(j);
  if (!sum) return null;
  const plain = [sum.gist, ...(sum.duties || []), ...(sum.quals || []), ...(sum.prefs || [])]
    .filter(Boolean).join(' ');
  if (plain.length < SCHEMA_MIN) return null;
  const country = jobCountry(j);
  if (!country) return null;

  const esc = (t) => String(t)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const block = (head, items) => (items && items.length
    ? `<h3>${head}</h3><ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`
    : '');
  const body = [
    sum.gist ? `<p>${esc(sum.gist)}</p>` : '',
    block('주요 업무', sum.duties),
    block('자격 요건', sum.quals),
    block('우대 사항', sum.prefs),
  ].filter(Boolean).join('');

  return {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: j.title,
    // 화면에 그리는 쪽(job/[id].astro)과 반드시 같은 내용이어야 합니다.
    // 둘 다 summaryOf 하나를 씁니다. 한쪽만 고치지 마세요.
    description: body,
    identifier: { '@type': 'PropertyValue', name: j.company, value: j.id },
    datePosted,
    ...(j.closesAt ? { validThrough: j.closesAt + 'T23:59:59+09:00' } : {}),
    hiringOrganization: {
      '@type': 'Organization',
      name: j.company,
    },
    jobLocation: {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        // stated() 로 걸러 「미표기」 같은 말이 주소로 나가지 않게 합니다.
        // 구글 구조화 데이터에 「미표기」가 근무지로 들어가면 안 됩니다.
        // 「해외」는 지명이 아니라 나라 칸이 대신하므로 뺍니다.
        addressLocality: (country === 'KR' && jobPlace(j)) || undefined,
        // 알아낼 수 있을 때만 넣습니다. 원본에 없는 주소를 지어내지 않습니다.
        addressRegion: country === 'KR' ? addressRegion(jobPlace(j)) : undefined,
        addressCountry: country,
      },
    },
    url: pageUrl,
    directApply: false,
  };
};
