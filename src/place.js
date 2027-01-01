/*
 * 근무지 읽는 규칙 한곳에 모음 (2026-12-26)
 * ------------------------------------------------------------
 * 사이트(src/lib.js · src/v2/views.js)와 알림(scripts/notify_delta.mjs)이 같은 규칙을
 * 써야 「지역 필터에서는 경기인데 알림에서는 지역 미표기」 같은 어긋남이 없습니다.
 * Node 와 브라우저 양쪽에서 불러 쓰므로 파일을 읽는 기능은 넣지 않습니다.
 */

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
const ABROAD = /사우디|리야드|루마니아|파나마|칠레|태국|방콕|베트남|멕시코|폴란드|헝가리|인도네시아|세르비아|미국|독일|중국|일본/;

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
  송도: '인천', 청라: '인천', 강남: '서울', 강동: '서울', 강서: '서울', 용산: '서울', 여의도: '서울', 마곡: '서울', 성수: '서울', 구로: '서울', 가산: '서울', 잠실: '서울',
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
  /* 같은 시·도의 시가 있으면 좁은 쪽만 */
  const fine = got.filter((g) => !got.some((o) => o !== g && o.startsWith(`${g} `)));
  if (!fine.length || fine.every((x) => WIDE[x])) return '';
  if (fine.length === 1) return fine[0];
  const heads = [...new Set(fine.map((x) => x.split(' ')[0]))];
  return heads.length === 1 ? heads[0] : `${heads.join('·')}${MANY}`;
};

/* 공고 하나의 근무지. 수집한 값이 먼저고, 없으면 요약의 근무지 칸에서 시·도만 뽑습니다.
   둘 다 없으면 제목을 봅니다. 까닭은 lib.js jobPlace 위 설명을 보세요. */
export const placeOf = (j, sum) => {
  const own = stated(j.location);
  // 「Field Service Engineer III - N. Phoenix, AZ.」처럼 제목이 미국 한 곳을 못 박은 것은 해외입니다.
  // 회사가 근무지 칸에 88곳을 함께 걸어 두어 국내로 읽힙니다 (2027-01-01).
  if (/[a-z],\s?(?:AZ|TX|CA|OR|NY|WA|ID|MA|MI)\b/.test(j.title || '')) return '해외';
  if (own === '해외') return homeOfSummary(sum, j.title) || own;
  return own || placeOfSummary(sum) || placeFromTitle(j.title, j.company);
};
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
  if (/해외|overseas/i.test(raw) || ABROAD.test(raw)) return '해외';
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
const ROADS = [[/^(대왕)?판교(역)?로/, '판교'], [/^가산디지털/, '가산'], [/^마곡중앙/, '마곡'], [/^송도(과학|국제|문화|미래)/, '송도'],
  [/^성수[이일]로/, '성수'], [/^을지로/, '을지로'], [/^여의(대로|도|나루)/, '여의도'], [/^동탄(대로|첨단|기흥|순환|산단)/, '동탄'], [/^광교(로|중앙|산)/, '광교']];
const NOT_AREA = new Set(['삼성', '현대', '신한', '대한', '한국', '오피스', '사무', '타워', '연구', '부', '이', '상세', '근무', '거리', '서울', '아이', '활']);

export const placeWords = (loc) => {
  const raw = stated(loc);
  if (!raw) return '';
  const out = new Set();
  for (const t of raw.split(/[^가-힣A-Za-z0-9]+/)) {
    if (!/^[가-힣]{2}/.test(t)) continue;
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
