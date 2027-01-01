/*
 * 근무지 읽는 규칙 한곳에 모음 (2026-12-26)
 * ------------------------------------------------------------
 * 사이트(src/lib.js · src/v2/views.js)와 알림(scripts/notify_delta.mjs)이 같은 규칙을
 * 써야 「지역 필터에서는 경기인데 알림에서는 지역 미표기」 같은 어긋남이 없습니다.
 * Node 와 브라우저 양쪽에서 불러 쓰므로 파일을 읽는 기능은 넣지 않습니다.
 */
import { PLACE_FIXED } from './place-fixed.js';
import { abroadOf } from './abroad.js';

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
  // 2026-12-31: 「음성공장」·「고양하이테크센터」처럼 공장·지점 이름에만 지명이 있던 공고에서 확인
  고양: '경기', 시화: '경기', 안성: '경기', 음성: '충북', 오송: '충북', 제천: '충북', 홍성: '충남', 창녕: '경남',
  신논현: '서울',
};

export const addressRegion = (location) => {
  const s = (location || '').trim();
  if (!s || s.endsWith(MANY)) return undefined;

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

// 값이 들어 있으나 사실은 "안 적혀 있다" 는 뜻인 말들.
/* 시·도 여러 곳에서 뽑는 공고의 꼬리말. 「대구·경북 복수 지역」 — 지역 필터는 「전국·복수」로 봅니다. */
export const MANY = ' 복수 지역';
const UNSTATED_WORDS = /^(미표기|미공개|미정|없음|해당\s*없음|협의|추후\s*협의|협의\s*후\s*결정|비공개|-{1,2})$/;

export const stated = (v) => {
  const s = String(v ?? '').trim();
  if (!s) return '';
  // 「미표기 (공고의 근무지 칸에 회사명만 적혀 있습니다)」 처럼 꼬리말이 붙은 것까지 봅니다.
  const head = s.split(/[(（]/)[0].trim();
  if (UNSTATED_WORDS.test(head)) return '';
  return s;
};

/* 「본사」·「샤시공장」·「국내현장」처럼 어디인지 알 수 없는 이름은 근무지로 내보내지 않고
   「제공정보 없음」으로 둡니다. 본사 주소로 채우지는 않습니다 (2026-12-31).
   지역을 짐작할 말이 함께 있으면(강남 또는 과천·수도권·재택) 적힌 그대로 보여 줍니다. */
const LABEL_ONLY = /본사|사옥|공장|사무소|사업장|현장|센터|오피스|한국|korea/i;
const HINT = /경인|수도권|전라|경상|충청|영남|호남|강남|과천|재택|remote/i;

/*
 * 제목에 적힌 근무지 (2027-01-01 전체 검수)
 * ------------------------------------------------------------
 * 「현대제철㈜ 간호사 계약직 채용(당진)」·「[경기서부] 영업점 파트타이머」처럼 제목에 근무지가 있는데
 * 근무지 칸과 본문에 없어 「제공정보 없음」이던 공고가 57건이었습니다. 수집한 근무지와 요약의 근무지가
 * 모두 비었을 때만 봅니다. 회사가 그 공고에 적은 말이라 「본사로 추측해 채우지 않는다」와 어긋나지 않습니다.
 *
 * 「IT 예산 관리」·「부산물 활용」·「강남언니」를 지명으로 읽지 않도록, 괄호 안에 있거나
 * 바로 뒤에 공장·지점 같은 말이 붙은 것만 봅니다. 시·도 이름은 띄어 쓴 낱말이면 됩니다.
 */
const TITLE_CITY = {
  수원: '경기 수원', 성남: '경기 성남', 판교: '경기 성남', 분당: '경기 성남', 용인: '경기 용인', 기흥: '경기 용인', 화성: '경기 화성', 동탄: '경기 화성', 향남: '경기 화성',
  평택: '경기 평택', 안산: '경기 안산', 안양: '경기 안양', 안성: '경기 안성', 이천: '경기 이천', 여주: '경기 여주', 시흥: '경기 시흥', 파주: '경기 파주', 김포: '경기 김포', 과천: '경기 과천', 의왕: '경기 의왕', 부천: '경기 부천', 고양: '경기 고양',
  천안: '충남 천안', 아산: '충남 아산', 당진: '충남 당진', 서산: '충남 서산', 금산: '충남 금산', 공주: '충남 공주', 예산: '충남 예산',
  청주: '충북 청주', 오송: '충북 청주', 오창: '충북 청주', 충주: '충북 충주', 진천: '충북 진천', 음성: '충북 음성', 제천: '충북 제천',
  구미: '경북 구미', 포항: '경북 포항', 경산: '경북 경산', 김천: '경북 김천', 창원: '경남 창원', 김해: '경남 김해', 거제: '경남 거제', 양산: '경남 양산',
  전주: '전북 전주', 익산: '전북 익산', 군산: '전북 군산', 광양: '전남 광양', 여수: '전남 여수', 순천: '전남 순천', 원주: '강원 원주', 춘천: '강원 춘천', 강릉: '강원 강릉',
  송탄: '경기 평택', 송도: '인천', 청라: '인천', 청담: '서울', 서초: '서울', 송파: '서울', 강북: '서울', 서대문: '서울', 강남: '서울', 강동: '서울', 강서: '서울', 용산: '서울', 여의도: '서울', 마곡: '서울', 성수: '서울', 구로: '서울', 가산: '서울', 잠실: '서울',
};
const WIDE = { 충청: '충청', 영남: '영남', 호남: '호남' };   // 시·도를 정할 수 없는 말
const SPOT = `(?:공장|지점|사업소|제철소|통합센터|공항|지사|현장|캠퍼스)`;
const T_SIDO = SIDO.join('|');
const T_CITY = Object.keys(TITLE_CITY).join('|');
const T_GLUE = new RegExp(`^(?:${T_SIDO}|${T_CITY}|${Object.keys(WIDE).join('|')}|[동서남북]부)+$`);
const T_WORD = new RegExp(`${T_SIDO}|${T_CITY}|${Object.keys(WIDE).join('|')}`, 'g');
export const placeFromTitle = (title, company) => {
  const co = String(company || '').replace(/㈜|\(주\)|주식회사/g, '').trim();
  const t = co.length >= 2 ? String(title || '').split(co).join(' ') : String(title || '');
  const got = [];
  const add = (w) => { const v = TITLE_CITY[w] || WIDE[w] || w; if (!got.includes(v)) got.push(v); };
  for (const m of t.matchAll(/[([]([^()[\]]*)[)\]]/g)) {
    for (const x of m[1].split(/[^가-힣]+/)) if (x && T_GLUE.test(x)) for (const w of x.match(T_WORD) || []) add(w);
  }
  for (const m of t.matchAll(new RegExp(`(?<![가-힣])(${T_SIDO}|${T_CITY})\\s?${SPOT}`, 'g'))) add(m[1]);
  if (!got.length) for (const m of t.matchAll(new RegExp(`(?<![가-힣])(${T_SIDO})(?![가-힣])`, 'g'))) add(m[1]);
  for (const m of t.matchAll(new RegExp(`(?:러셀|메가)\\s?(${T_CITY})(?:기숙)?학원`, 'g'))) add(m[1]);
  if (/양지\s?\d?\s?센터/.test(t)) add('용인');
  /* 같은 시·도의 시가 있으면 좁은 쪽만 */
  const fine = got.filter((g) => !got.some((o) => o !== g && o.startsWith(`${g} `)));
  if (!fine.length || fine.every((x) => WIDE[x])) return '';
  if (fine.length === 1) return fine[0];
  const heads = [...new Set(fine.map((x) => x.split(' ')[0]))];
  return heads.length === 1 ? heads[0] : `${heads.join('·')}${MANY}`;
};

/*
 * 여러 시·도에서 뽑는 공고 (2027-01-01 대표님 「이어서 고쳐 줘」)
 * ------------------------------------------------------------
 * 「VIPS 홀/주방 매니저(대구/부산/창원/울산/천안/대전/서울)」처럼 여러 곳에서 뽑는데 첫 곳만 근무지로
 * 나와서, 부산을 고른 분에게는 보이지 않았습니다. 요약의 근무지 칸에 적힌 시·도를 모두 모읍니다.
 *
 * 글에 적힌 곳만 모읍니다. 「세종대로」·「세종그랑시아」·「인천타워대로」 같은 길·건물 이름과
 * 고객사·담당지역으로 적힌 곳은 근무지가 아니므로 세지 않습니다.
 */
const WIDE_SIDO = { 수도권: ['서울', '경기', '인천'], 충청: ['충북', '충남'], 전라: ['전북', '전남'], 경상: ['경북', '경남'], 경인: ['경기', '인천'],
  충청권: ['대전', '세종', '충북', '충남'], 호남: ['광주', '전북', '전남'], 영남: ['부산', '대구', '울산', '경북', '경남'] };
/* 다른 시의 구 이름과 겹치는 곳(강서·강동)과 흔한 낱말(예산·공주·음성)은 뺍니다. */
const M_CITY = Object.keys(TITLE_CITY).filter((c) => !/^(강서|강동|강북|송탄|예산|공주|음성|가산|성수|구로)$/.test(c));
const M_NAME = new RegExp(`전남광주|${SIDO.join('|')}|${M_CITY.join('|')}|대산|보령(?=[시(])|충청권|경인(?!고속|로|아라)|충청[남북]도|전라[남북]도|경상[남북]도|수도권|충청|전라|경상|호남|영남`, 'g');
const M_TAIL = /^(?:$|[^가-힣]|특별자치[시도]|특별시|광역시|도(?![가-힣])|시(?![가-힣])|지역|지[사점]|권역?(?![가-힣])|본사|사옥|공장|사[무업][소장]|센터|물류|캠퍼스|연구소|오피스|현장|와(?![가-힣])|과(?![가-힣])|[동서남북]부)/;
const LONG = { 대산: '충남', 보령: '충남', 충청남도: '충남', 충청북도: '충북', 전라남도: '전남', 전라북도: '전북', 경상남도: '경남', 경상북도: '경북' };
export const sidosIn = (text) => {
  const t = String(text || '').replace(/[(（][^()（）]*(?:고객사|담당|자격요건|본사 포함|출장|기숙사|있을 수|이전\s*(?:예정|가능)|최초 \d|칸에는[^()（）]*본사)[^()（）]*[)）]/g, ' ')
    .replace(/주\s*\d\s*회\s*본사\s*(?:근무|출근)\s*[(（][^)）]*[)）]/g, ' ')   // 평소 근무지가 아닙니다
    .replace(/비수도권/g, ' ')
    .replace(/시흥(?=[^]*시흥동)/g, ' ');   // 「시흥 플래그십스토어 (서울 금천구 시흥동)」
  const out = [];
  let end = -1; let last = '';
  for (const m of t.matchAll(M_NAME)) {
    const w = m[0]; const at = m.index; const after = t.slice(at + w.length);
    const glued = at === end;
    const isGlue = glued && last;
    end = at + w.length;
    if (!isGlue && /[가-힣A-Za-z]/.test(t[at - 1] || '')) { last = ''; continue; }
    if (!M_TAIL.test(after) && !new RegExp(`^(?:${SIDO.join('|')}|충청|전라)`).test(after)) { last = ''; continue; }
    /* 「인천권」은 물류센터가 맡는 범위라 세지 않습니다. */
    if (/^권/.test(after) && SIDO.includes(w)) { last = ''; continue; }
    const before = t.slice(Math.max(0, at - 6), at);
    let v;
    if (w === '전남광주') v = /^\s*[가-힣]+[시군](?![가-힣])/.test(after) ? ['전남'] : /^\s*(?:[동서남북]|광산)구/.test(after) ? ['광주'] : ['광주', '전남'];
    else if (w === '광주' && (/경기(?:도)?\s*$/.test(before) || (/^시/.test(after) && !/^시\s*(?:[동서남북]|광산)구/.test(after) && /경기/.test(t)))) v = ['경기'];
    else if (/^(충청|호남|영남)$/.test(w) && /^권/.test(after)) v = WIDE_SIDO[`${w}권`] || WIDE_SIDO[w];
    else v = WIDE_SIDO[w] || [LONG[w] || (TITLE_CITY[w] || w).split(' ')[0]];
    for (const x of v) if (!out.includes(x)) out.push(x);
    last = w;
  }
  return out;
};
const join = (list) => (list.length > 1 ? `${list.join('·')}${MANY}` : list[0] || '');
/* 제목에 「(대구/부산/창원…)」·「[울산/대구]」처럼 늘어놓은 곳 */
const sidosInTitle = (title) => {
  const out = [];
  for (const m of String(title || '').matchAll(/[([]([^()[\]]*)[)\]]/g)) {
    if (!/[/,·]/.test(m[1])) continue;
    const parts = m[1].split(/[/,·]/).map((x) => x.trim());
    const got = parts.map((x) => sidosIn(x));
    if (got.filter((g) => g.length).length >= 2 && got.every((g) => g.length)) got.flat().forEach((x) => { if (!out.includes(x)) out.push(x); });
  }
  return out;
};
const severalOf = (own, j, sum) => {
  const raw = stated((sum || {}).loc);
  if (own === '전국') {
    /* 회사가 모든 공고에 「전국」을 걸어 두고 제목에 권역을 적은 것 (일동제약 「약국영업(영남권)」) */
    const t = /[([](수도권|충청권|영남권|호남권|강원)[)\]]/.exec(j.title || '');
    if (t) return join(WIDE_SIDO[t[1]] || WIDE_SIDO[t[1].slice(0, 2)] || [t[1]]);
    return raw && !/전국|비수도권/.test(raw) ? join(sidosIn(raw)) : '';
  }
  if (!raw) return '';
  const first = own ? addressRegion(own) : '';
  const list = sidosIn(raw);
  /* 「대전/충청 영업 담당자」 — 재택근무라 근무지 칸에는 회의하러 가는 본사만 있습니다 */
  if (/^재택/.test(raw)) { const t = sidosIn(j.title); if (t.length) return join(t); }
  if (own && !list.includes(first) && /본사 및/.test(raw)) list.unshift(first);   // 「본사 및 수요기업 현장(부산·울산·경남)」
  /* 대전 지점의 「충청지역」, 광주 지점의 「전라지역」 */
  if (/^(대전|세종)$/.test(first) && list.length && list.every((x) => /^충/.test(x))) list.unshift(first);
  if (first === '광주' && list.length && list.every((x) => /^전/.test(x))) list.unshift(first);
  /* 회사 근무지 칸은 「서울」인데 제목과 본문이 함께 다른 곳을 적은 것(「Surgical Sales (부산)」)은 그곳을 씁니다. */
  const inTitle = (x) => sidosIn(String(j.title || '').replace(/[[\]/]/g, ' ')).includes(x);
  if (own && list.length && !list.includes(first) && !inTitle(first) && list.some(inTitle)) return join(list);
  if (list.length < 2) {
    if (own || !list.length || addressRegion(placeOfSummary(sum)) === list[0]) return '';
    const t = placeFromTitle(j.title, j.company);
    return !t ? list[0] : addressRegion(t) === list[0] ? t : '';
  }
  /* 제목이 한 공장만 못 박은 것(「예산 품질관리약사」)은 그곳만 */
  const spot = own.split(' ')[1];
  const more = sidosInTitle(j.title);
  if (spot && !more.length && String(j.title || '').includes(spot)) return '';
  if (own && !list.includes(first)) return '';
  if (more.some((x) => list.includes(x))) more.forEach((x) => { if (!list.includes(x)) list.push(x); });
  return join(first ? [first, ...list.filter((x) => x !== first)] : list);
};

/* 공고 하나의 근무지. 수집한 값이 먼저고, 없으면 요약의 근무지 칸에서 시·도만 뽑습니다.
   둘 다 없으면 제목을 봅니다. 까닭은 lib.js jobPlace 위 설명을 보세요. */
/* 「경북」처럼 도까지만 적힌 값은 요약의 근무지 칸(「구미」·「전북 익산시 석암로」)이나 제목의 「(구미)」에서
   시·군 하나를 찾아 붙입니다. 다른 공고는 「경북 포항」까지 나오는데 111건이 도까지만 나왔습니다 (2027-01-01).
   같은 도의 시·군이 두 곳 이상이면 그대로 둡니다. */
const CITY_MORE = { 옥천: '충북 옥천', 홍성: '충남 홍성', 창녕: '경남 창녕', 속초: '강원 속초', 화순: '전남 화순', 부천: '경기 부천', 고양: '경기 고양', 남양주: '경기 남양주', 마산: '경남 창원' };
const DO_ONLY = /^(경기|강원|충북|충남|전북|전남|경북|경남)$/;
const CITY_ALL = { ...TITLE_CITY, ...CITY_MORE };
const CITY_ANY = new RegExp(`(?<![가-힣])(${Object.keys(CITY_ALL).filter((x) => CITY_ALL[x].includes(' ')).sort((a, b) => b.length - a.length).join('|')})`, 'g');
const CITY_RE = new RegExp(`(?<![가-힣])(?:${Object.keys(CITY_ALL).sort((a, b) => b.length - a.length).join('|')})(?=시(?![가-힣])|군(?![가-힣])|\\s|\\d|공장|사업장|캠퍼스|연구소|서비스센터|하이테크센터|물류|제\\d|[^가-힣]|$)`, 'g');
const withCity = (v, j, sum) => {
  if (!DO_ONLY.test(v) || /마산\s*\/\s*김해/.test(j.title || '')) return v;
  const raw = stated((sum || {}).loc).replace(/^본사\s*\/.*$/, ' ').replace(/담당\s*지역[^()]*/g, ' ');
  const list = [...new Set([...raw.matchAll(CITY_RE)].map((m) => CITY_ALL[m[0]]).filter((x) => x.startsWith(`${v} `)))];
  if (list.length === 1) return list[0];
  if (list.length) return v;
  const t = placeFromTitle(j.title, j.company);
  return t.startsWith(`${v} `) && !t.endsWith(MANY) ? t : v;
};
export const placeOf = (j, sum) => (PLACE_FIXED[j.id] ? PLACE_FIXED[j.id].place : withCity(placeRaw(j, sum), j, sum));
const placeRaw = (j, sum) => {
  if (PLACE_FIXED[j.id]) return PLACE_FIXED[j.id].place;   // 사람이 보고 정한 것이 먼저
  if (j.rv?.l) return j.rv.l;   // 본문과 대조해 확인한 것 (src/reviewed.js)
  const own = stated(j.location);
  // 「Field Service Engineer III - N. Phoenix, AZ.」처럼 제목이 미국 한 곳을 못 박은 것은 해외입니다.
  // 회사가 근무지 칸에 88곳을 함께 걸어 두어 국내로 읽힙니다 (2027-01-01).
  if (/[a-z],\s?(?:AZ|TX|CA|OR|NY|WA|ID|MA|MI)\b/.test(j.title || '')) return '해외';
  // 「해외법인관리(해외법인근무)」는 본사에서 교육만 받고 해외에서 일합니다. 근무지 칸의 본사 주소를 쓰지 않습니다.
  if (/\(해외\s*법인\s*근무\)/.test(j.title || '')) return '해외';
  // 크래프톤의 해외 개발사(언노운월즈·일레븐스아워)는 근무지 칸에 「Remote」만 적습니다. 현지 원격 근무입니다.
  if (/^greenhouse-(unknownworlds|eleventhhourgames|studiokraftonboard|ludorobotics|tangogameworks)-/.test(j.id) && /^(remote)?$/i.test(own || stated((sum || {}).loc))) return '해외';
  if (own === '해외') {
    const home = homeOfSummary(sum, j.title);
    return home ? severalOf(home, j, sum) || home : own;
  }
  if (!own.endsWith(MANY)) { const many = severalOf(own, j, sum); if (many) return many; }
  return own || placeOfSummary(sum) || placeFromTitle(j.title, j.company) || abroadInTitle(j.title);
};
/* 「멕시코법인 재무팀」·「인도 물류운영 (현지채용)」 — 근무지 칸과 본문이 모두 빈 공고의 제목 */
const abroadInTitle = (title) => (/법인|현지\s*채용|주재원/.test(title || '') && abroadOf('해외', '', title).length ? '해외' : '');
/* 근무지 칸에는 「해외」인데 본문에 국내 근무지가 적힌 공고 (2027-01-01 전체 검수)
   리얼월드 「Location: Teheran-ro, Gangnam-gu, Seoul」, 토스씨엑스 「부산센터」. 요약의 근무지 칸이
   국내 지명으로 시작할 때만 그것을 씁니다. 「수원(본사 교육 후 해외법인 파견)」은 해외 그대로 둡니다. */
const homeOfSummary = (sum, title) => {
  const raw = stated((sum || {}).loc).replace(/향후.*$/, '');
  if (!raw || /파견|주재|법인|연수|교육\s*후/.test(raw) || /주재|법인|해외\s*근무|현지/.test(title || '')) return '';
  const head = raw.split(/[·,/(（]/)[0].trim().replace(/^(?:대한민국|한국)\s*/, '');
  const first = new RegExp(`^(?:${SIDO.join('|')}|${Object.keys(CITY_TO_SIDO).join('|')}|분당)`);
  if (!first.test(head)) return '';
  return addressRegion(head) || (head.startsWith('분당') ? '경기' : '');
};
const placeOfSummary = (sum) => {
  const raw = stated((sum || {}).loc);
  if (!raw) return '';
  const sido = addressRegion(raw);
  if (sido) return sido;
  if (/전국/.test(raw)) return '전국';
  if (/해외|overseas/i.test(raw) || abroadOf('해외', raw, '').length) return '해외';
  if (LABEL_ONLY.test(raw) && !HINT.test(raw)) return '';
  return raw.length <= 20 ? raw : '';
};

/* 근무지 → 시·도. 지명만 적힌 것은 「지명 정리 대기」로 묶습니다.
   회사 본사로 추측해 채우지 않는다는 결정(2026-11-01)을 그대로 따릅니다. */
export const REGIONS = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남',
  '전북', '전남', '경북', '경남', '제주'];
export const UNSET = '제공정보 없음';
export const regionOf = (loc) => {
  const v = (loc || '').trim();
  if (!v || v === UNSET || v === '미표기') return UNSET;
  if (v.endsWith(MANY)) return '전국·복수';
  for (const s of REGIONS) if (v.indexOf(s) === 0) return s;
  if (/해외|Overseas/i.test(v)) return '해외';
  if (/전국|복수|각지/.test(v)) return '전국·복수';
  return '지명 정리 대기';
};

/* 지역 필터가 보는 시·도 목록. 여러 곳에서 뽑는 공고는 적힌 곳마다, 「전국」은 국내 모든 시·도에 듭니다.
   항목 옆 숫자와 거른 목록이 이것 하나를 함께 써서 서로 어긋나지 않습니다 (2027-01-01). */
export const regionsOf = (loc) => {
  const v = (loc || '').trim();
  const one = regionOf(v);
  if (one === UNSET || one === '지명 정리 대기') return [];
  if (v.endsWith(MANY)) {
    const list = [...new Set(v.slice(0, -MANY.length).split('·').flatMap((x) => (x === '전국' ? REGIONS : WIDE_SIDO[x] || [x.split(' ')[0]])))].filter((x) => REGIONS.includes(x) || x === '해외');
    if (list.length) return list;
  }
  return one === '전국·복수' ? [...REGIONS] : [one];
};
/* 화면에 적는 근무지. 여러 곳이면 「대구·부산·경남 외 4곳」 */
export const placeLabel = (loc) => {
  const v = (loc || '').trim();
  if (!v.endsWith(MANY)) return v;
  /* 「경기 성남·경기 안양」은 「경기 성남·안양」으로 줄여 적습니다 */
  const list = v.slice(0, -MANY.length).split('·').map((x, i, all) => {
    const [sido, city] = x.split(' ');
    return city && i && all[i - 1].split(' ')[0] === sido ? city : x;
  });
  return list.length > 3 ? `${list.slice(0, 3).join('·')} 외 ${list.length - 3}곳` : list.join('·');
};
/* 해외면 나라와 도시를 붙입니다. 「해외(대만 타이베이)」 — abroad 는 src/abroad.js abroadLabel */
export const withAbroad = (loc, abroad) => {
  const t = placeLabel(loc);
  return abroad ? t.replace('해외', `해외(${abroad})`) : t;
};

/*
 * 검색용 동네 이름 (2027-01-01 전체 검수)
 * ------------------------------------------------------------
 * 화면의 근무지는 시·도와 시까지만 적습니다(2026-11-02). 그래서 「판교」로 검색하면 제목에
 * 판교를 적은 7건만 나왔습니다. 요약의 근무지 칸에 적힌 주소에서 지명만 골라 검색에 씁니다.
 * 본문이 아니라 근무지 칸만 보므로, 본문에 스친 지명에는 걸리지 않습니다.
 *
 * 건물 이름은 넣지 않습니다. 「미래에셋벤처타워」·「포스코타워」에 있는 다른 회사 공고가
 * 「미래에셋」·「포스코」 검색에 나오면 안 됩니다. 「삼성동」에서 「삼성」을 떼지 않는 것도 같은 까닭입니다.
 */
const AREAS = ['판교', '분당', '정자', '야탑', '동탄', '기흥', '광교', '향남', '평촌', '행신', '위례', '신갈', '수지',
  '강남', '역삼', '선릉', '논현', '신논현', '청담', '압구정', '양재', '서초', '교대', '수서', '잠실', '송파', '문정', '성수', '뚝섬', '왕십리',
  '여의도', '영등포', '당산', '문래', '신도림', '구로', '가산', '마곡', '상암', '마포', '공덕', '홍대', '합정', '연남', '용산', '이태원',
  '을지로', '광화문', '종로', '명동', '충무로', '서대문', '성북', '구의', '건대', '강서', '강동', '관악', '신림',
  '송도', '청라', '부평', '해운대', '센텀', '오창', '오송', '왜관', '내포', '문막', '마산', '빛가람'];
/* 길 이름만 적힌 주소에서 동네를 알 수 있는 것. 강남대로처럼 여러 구를 지나는 길은 넣지 않습니다. */
const ROADS = [[/^(대왕)?판교(역)?로/, '판교'], [/^가산디지털/, '가산'], [/^마곡중앙/, '마곡'], [/^송도(과학|국제|문화|미래)/, '송도'], [/^인천신항대로/, '송도'],
  [/^성수[이일]로/, '성수'], [/^을지로/, '을지로'], [/^여의(대로|도|나루)/, '여의도'], [/^동탄(대로|첨단|기흥|순환|산단)/, '동탄'], [/^광교(로|중앙|산)/, '광교']];
const NOT_AREA = new Set(['삼성', '현대', '신한', '대한', '한국', '오피스', '사무', '타워', '연구', '부', '이', '상세', '근무', '거리', '서울', '아이', '활']);

/* 지명처럼 끝나지만 지명이 아닌 말: 변동 · 대면 · 거리 · 회의가 · 안전관리 · 평택으로 */
const NOT_PLACE = /(?:지역|관리|으로|지사로|사무실로|위치로|별로|권역|거리|팩토리|사옥으로|출구|연구|아이밸리)$|^(?:변동|대면|추가|추가로|회의가?|불가|차이가?|활동|이동|헝가리|지브리|근무로|전기로|상세근무지가?|근무지가?|주로|실제로|별도로|서로|바로|새로|오피스로|본사로|현장으로|자동|수동|공동|노동|유동|연동|운동|행동|측면|전면|양면|화면|서면|국면|장면|경리|대리|수리|처리|정리|우리|유리|원리|물리|논리|분리|승리|머리|시리|빌리|컬리|평가|국가|전가|참가|인가|허가|단가|증가|불가|휴가|요구|기구|도구|친구|항구)$/;
export const placeWords = (loc) => {
  const raw = stated(loc);
  if (!raw) return '';
  const out = new Set();
  for (const t of raw.split(/[^가-힣A-Za-z0-9]+/)) {
    if (!/^[가-힣]{2}/.test(t) || NOT_PLACE.test(t)) continue;
    const m = /^([가-힣]+?)(\d*가|역|동|구|읍|면|리)$/.exec(t);
    if (m && m[1].length >= 1 && t.length >= 2 && t.length <= 6 && !NOT_AREA.has(m[1])) {
      out.add(t);
      if (m[1].length >= 2) out.add(m[1]);
    } else if (/^삼성동$|^삼성역$/.test(t)) out.add(t);
    const road = /^([가-힣]{2,}?(?:대로|로))(?:\d.*)?$/.exec(t);
    if (road && road[1].length <= 6) out.add(road[1]);
    for (const a of AREAS) if (t === a || (t.startsWith(a) && /^(본사|사옥|사무실|사무소|오피스|지사|지점|센터|캠퍼스|연구소|테크노|에이스|IDC|IT|DMC|일대|야탑|점|단지)/.test(t.slice(a.length)))) out.add(a);
    if (/^분당야탑/.test(t)) out.add('야탑');
    for (const [re, a] of ROADS) if (re.test(t)) out.add(a);
  }
  return [...out].join(' ');
};

/*
 * 본문의 「근무지」·「근무 장소」 줄과 「○○역 도보 7분」 (2027-01-01 검색어 2,148개 점검)
 * 요약의 근무지 칸이 「서울」뿐이어도 본문에는 「서울 용산구 한강대로 366」이 적힌 공고가 많았습니다.
 * 시·도가 그 공고의 근무지와 다르면 쓰지 않습니다(회사 소개의 다른 사무실 주소).
 */
const WORK_LINE = /^[^가-힣A-Za-z]*(?:근무\s*(?:지역|지|장소|위치)|work\s*location|location)\s*(?:및[^:：]{0,8})?[\s\]】)>:：-]*(.*)$/i;
const STATION = /(?<![가-힣])([가-힣]{2,7}역)(?=\s*(?:\(?\d+\s*호선\)?\s*)?(?:\d+\s*번?\s*출구|도보|에서\s*도보|인근|부근|근처|역세권|바로|오피스|사무실|과\s*연결))/g;
const plain = (html) => String(html || '').replace(/<(?:br|\/p|\/li|\/div|\/h\d|\/tr|\/td)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&[lg]t;/g, ' ');
const workLines = (html) => {
  const list = plain(html).split('\n').map((x) => x.trim()).filter(Boolean);
  const out = [];
  list.forEach((l, i) => {
    const m = l.length < 200 && WORK_LINE.exec(l);
    if (m) out.push((m[1] || list[i + 1] || '').slice(0, 110));
    for (const t of l.matchAll(STATION)) out.push(t[1]);
  });
  return out.slice(0, 12);
};
/* 그 동네가 든 구·시. 「강남」으로 찾으면 신논현역·역삼역 사무실도 나와야 합니다 */
const WIDER = { 강남: ['신논현', '논현', '역삼', '선릉', '선정릉', '삼성동', '삼성역', '압구정', '청담', '학동', '언주', '대치', '도곡', '개포', '신사동', '신사역', '봉은사', '삼성중앙', '강남구청'], 서초: ['양재', '교대', '방배', '반포', '남부터미널', '매헌'],
  송파: ['문정', '가락', '잠실', '방이', '석촌', '장지', '잠실나루', '몽촌토성'], 금천: ['가산', '독산'], 영등포: ['여의도', '당산', '문래', '선유도', '국회의사당', '샛강'], 성동: ['성수', '뚝섬', '왕십리', '서울숲'], 마포: ['상암', '공덕', '홍대', '합정', '연남', '홍대입구', '망원', '디지털미디어시티'],
  강서: ['마곡', '발산', '마곡나루', '양천향교'], 분당: ['판교', '정자', '야탑', '서현', '수내', '미금', '오리', '삼평', '백현'], 용산: ['이태원', '한남', '한강진', '신용산', '삼각지'], 강동: ['천호', '고덕', '강일', '상일동'], 구로: ['신도림'] };
const WIDE_OF = {};
Object.entries(WIDER).forEach(([g, l]) => l.forEach((x) => { WIDE_OF[x] = g; }));
const EN_CITY = { hwaseong: '화성', icheon: '이천', pyeongtaek: '평택', cheongju: '청주', yongin: '용인', suwon: '수원', seongnam: '성남', cheonan: '천안', asan: '아산', giheung: '기흥', dongtan: '동탄', pangyo: '판교', incheon: '인천', gumi: '구미', songdo: '송도' };
const EN_RE = new RegExp(`\\b(${Object.keys(EN_CITY).join('|')})`, 'gi');
const spotMemo = new Map();
/* 공고 하나를 찾을 때 함께 볼 동네 이름 */
export const spotsOf = (j, sum) => {
  if (PLACE_FIXED[j.id]) return PLACE_FIXED[j.id].words;
  const key = j.description ? j : null;
  if (key && spotMemo.has(j.id) && spotMemo.get(j.id)[0] === j) return spotMemo.get(j.id)[1];
  const own = (sum || {}).loc;
  const place = placeOf(j, sum);
  const ok = regionsOf(place);
  /* 확인한 근무지가 글에 적힌 시·도와 다르면 그 글의 동네 이름은 쓰지 않습니다 */
  const same = (t) => sidosIn(t).every((x) => ok.includes(x));
  const texts = [];
  if (j.rv?.l) texts.push(j.rv.lt);
  if (!j.rv?.l || same(own)) texts.push(own);
  const body = !ok.length || ok.join() === '해외' ? [] : workLines(j.description).filter((t) => !/본사(?:는|의)|고객사/.test(t) && same(t));
  const out = new Set(texts.concat(body).map(placeWords).join(' ').split(' ').filter(Boolean));
  for (const t of texts.concat(body, [j.location])) {
    for (const m of String(t || '').matchAll(EN_RE)) if (ok.length && ok.join() !== '해외') out.add(EN_CITY[m[1].toLowerCase()]);
  }
  /* 「경기·충북 복수 지역」에는 시 이름이 없어 「청주」로 찾을 수 없었습니다 */
  if (place.endsWith(MANY)) for (const t of texts.concat(body, [j.title])) for (const m of String(t || '').matchAll(CITY_ANY)) if (ok.includes(CITY_ALL[m[1]].split(' ')[0])) out.add(m[1]);
  for (const w of [...out]) { const g = WIDE_OF[w] || WIDE_OF[w.replace(/[역동]$/, '')]; if (g && ok.join() === (g === '분당' ? '경기' : '서울')) out.add(g); }
  const v = [...out].join(' ');
  if (key) spotMemo.set(j.id, [j, v]);
  return v;
};
/* 근무지를 적은 글. 해외 나라를 읽고 상세 화면에 보여 줄 때 씁니다. */
export const locText = (j, sum) => j.rv?.lt || stated((sum || {}).loc);
