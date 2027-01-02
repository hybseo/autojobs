/*
 * 조건 검색용 값 두 가지 (2026-12-27 대표님 승인 「조건 검색」)
 * ------------------------------------------------------------
 * minYears  회사가 요구하는 최소 연차. 제목 → 요약 한 줄 → 자격 요건 순으로 「5년 이상」·
 *           「3~7년」을 찾습니다. 못 찾으면 0 이고, 화면은 「연차 미표기」로 다룹니다.
 *           2026-12-27 기준 경력 공고 4,891건 중 78%에서 읽힙니다.
 *           2027-01-01: 「10년의 경력」·「경력 5년(Senior) 또는 8년」도 읽고, 요약에 연차가 없는
 *           영어 공고는 본문의 「5+ years of experience」를 읽습니다(몰로코 등 42건).
 * isTemp    계약직·인턴·파견 공고인가. 채용 시스템이 고용형태를 주지 않는 곳이 많아
 *           제목과 요약 한 줄에 적힌 말로 봅니다. 안 적은 공고는 알 수 없습니다.
 */
const YEARS = /(?<!\d)(\d{1,2})\s*년?\s*(?:~|-|–)\s*(\d{1,2})\s*년|(?<!\d)(\d{1,2})\s*년\s*(?:차)?\s*(?:이상|내외|\+)/g;
/* 위에서 못 찾았을 때만 보는 꼴. 「경력 3년 이하」는 최소 연차가 아닙니다. */
const YEARS_MORE = /경[력험]\s*(?:최소\s*)?(\d{1,2})\s*년(?!\s*(?:제|도|이하|미만|이내|간|차?\s*이하))|(?<!\d)(\d{1,2})\s*년의\s*[^.]{0,16}경[력험]/g;
const EN = /(?<![\d-])(?<!\b0\s*(?:-|–|~|to)\s*)(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|–|to)\s*\d{1,2}\s*\+?\s*)?(?:or\s*more\s*)?years?['’]?\b(?!\s*(?:old|ago|in\s+a\s+row|in\s+business|contract))/gi;

const first = (texts, re) => {
  for (const t of texts) {
    for (const m of String(t || '').replace(/운전\s*경[력험][^()|,·/]{0,16}/g, ' ').replace(/경[력험][^()|]{0,14}\d\s*년[^()|,]{0,6}우대/g, ' ').matchAll(re)) {
      const lo = Number(m[1] || m[3] || m[2]);
      if (lo > 0 && lo <= 20 && (re !== YEARS || !m[2] || (Number(m[2]) > lo && Number(m[2]) <= 30))) return lo;
    }
  }
  return 0;
};

/* 영어 본문의 요구 연차. 회사 소개의 「over 15 years」와 우대 사항의 연차는 세지 않습니다. */
export function yearsInEnglish(html) {
  const raw = String(html || '');
  if (!/years?\b/i.test(raw) || (raw.match(/[가-힣]/g) || []).length > raw.length / 20) return 0;
  const t = raw.replace(/&amp;(?=#|nbsp|lt|gt)/g, '&').replace(/&#43;/g, '+').replace(/&#39;|&rsquo;|&#8217;/g, "'").replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/<\/(?:p|li|div|h\d|ul|tr)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ');
  let pref = false;
  for (const line of t.split('\n')) {
    const s = line.trim();
    if (!s) continue;
    if (s.length < 60 && /prefer|nice\s*to\s*have|bonus|plus(?:es)?\b|desired/i.test(s) && !/\d/.test(s)) pref = true;
    else if (s.length < 60 && /require|qualification|what\s+we|must|basic|minimum|you\s+(?:have|bring)|about\s+you|looking\s+for/i.test(s) && !/\d/.test(s)) pref = false;
    if (pref) continue;
    for (const m of s.matchAll(EN)) {
      const before = s.slice(Math.max(0, m.index - 60), m.index);
      const after = s.slice(m.index, m.index + 160);
      if (!/experience|track\s*record|background/i.test(before + after) && !/^\d+\s*\+[^.]{0,20}years?\s+(?:of|in|as|with)\s/i.test(after)) continue;
      if (/prefer|ideally|founded|history|for\s+over|\bour\s/i.test(before) || /^[^.;,]*(?:history|founded|vesting)/i.test(after)) continue;
      const lo = Number(m[1]);
      if (lo > 0 && lo <= 20) return lo;
    }
  }
  return 0;
}

export function minYears(title, s, body = '') {
  const texts = [title, (s || {}).gist, ...((s || {}).quals || [])];
  const sure = first(texts, YEARS);
  /* 「신입~경력 5년」·「경력 무관」은 최소 연차가 없는 공고입니다 */
  if (sure || /무관|신입|\b0\s*~/.test(`${title} ${(s || {}).gist || ''}`)) return sure;
  return first(texts, YEARS_MORE) || yearsInEnglish(body);
}

/* 2027-01-01: 영문 제목의 Intern·Contract, 파트타임·촉탁·위촉·휴직 대체도 함께 봅니다.
   「계약직·인턴 제외」를 켜도 45건이 남아 있었습니다. */
const TEMP = /계약직|인턴|기간제|파견(?!\s*(?:주재|근무\s*가능))|체험형|촉탁|위촉|휴직\s*대체|대체\s*(?:인력|근무)|파트\s*타이?머?|타이머|단시간|프리랜서|시간제|일용직|어시스턴트|\bInterns?\b|\bInternship\b|\bContract(?:or)?\b(?!\s*(?:Manage|Specialist|Admin|Lawyer|Counsel|Research|Develop|Manufactur|Negotiat))|\bPart[-\s]?time\b|\bFixed[-\s]?term\b|\bTemporary\b|\bFreelance/i;
/* 2027-01-01 공고 6,395건을 읽고: 「차단기」·「단기임대」의 단기는 계약 기간이 아니고, 「연봉계약직」·「1년 단위 계약」·
   「인턴 3개월 후 전환」·「PJT 계약」은 자격이나 업무 칸에만 적혀 있었습니다. */
const TEMP_TITLE = /(?<![가-힣])단기(?!간|임대)|아르바이트|알바|\bPJT직|P\/?J\s*전문직|PJT\s*채용|[([]\s*계약\s*[)\]]|계약\s*사원|실습생|임시직|외주\)|업무\s*보조|\bFellowship\b|\bVIE\b/;
const TEMP_LINE = /독립\s*계약자|연봉\s*계약직|(?:고용|근무)\s*형태\s*[:：]?\s*(?:계약직|인턴)|계약직\s*\(?\s*\d+\s*(?:개월|년)|(?:\d+\s*(?:년|개월)\s*단위\s*|기간제\s*|프로젝트\s*)계약(?!\s*(?:금액|규모|건|체결|협상|검토|관리|경험|이력|서))|계약\s*(?:기간\s*)?[:：(]?\s*\d+\s*(?:년|개월)|기간의\s*정함이\s*있는|(?:인턴|인턴십)\s*\(?\d+\s*개월|\d+\s*개월\s*(?:인턴|기간제|계약직)|육아\s*휴직\s*대체|근무\s*기간\s*\d+\s*년|재계약/;
/* 「정규직 (전환 평가기간 3개월은 계약직)」·「계약직(수습 3개월) 후 정규직」은 수습이 있는 정규직으로 봅니다 */
const PROBATION = /(수습|평가\s*기간|시용)|3개월[^/]{0,20}(전환|정규직)|신입은\s|경력은\s*정규직|정규직\s*[,(]|정규직은|중\s*근무\s*평가/;
export const isTemp = (title, s) => TEMP.test(String(title || '').replace(/정규직\s*전환|단기간|인턴\s*(?:제외|경험)|인턴매니저(?=[^\n]*정규직)/g, '')) || TEMP_TITLE.test(title || '')
  || /계약직|인턴(?!\s*(?:십\s*검증|등\s))|기간제|파견직|위촉직|촉탁|프리랜서(?!와|를|\s*관리)|외주\s*(?:아티스트|배경|작업|작가)|임시직|단기\s*계약|\d+\s*개월\s*계약/.test((s || {}).gist || '')
  || [(s || {}).gist, ...((s || {}).quals || [])].some((x) => TEMP_LINE.test(x || '') && !PROBATION.test(x || ''));

/* 계약직으로 뽑는 공고인가 (2027-01-02). isTemp 는 인턴·파트타임도 함께 봐서 「계약직」 검색에 쓸 수 없습니다.
   「무기계약직」은 기간이 없는 자리이고, 「수습은 계약직」은 정규직입니다. */
const CONTRACT = /(?<!무기\s?|비)계약직|기간제|촉탁|계약\s*사원|[([]\s*계약\s*[)\]]|단기\s*계약|\d+\s*(?:년|개월)\s*(?:단위\s*)?계약(?!\s*(?:금액|규모|건|체결))|휴직\s*대체|\bfixed[-\s]?term\b|\bcontract\s*(?:position|role|worker|employee)\b/i;
export const isContract = (title, s) => CONTRACT.test(title || '') || CONTRACT.test(String((s || {}).gist || '').replace(/정규직\s*[,(][^)]*/g, ' '))
  || ((s || {}).quals || []).some((x) => TEMP_LINE.test(x || '') && !/인턴|독립|연봉/.test(x || '') && !PROBATION.test(x || ''));
