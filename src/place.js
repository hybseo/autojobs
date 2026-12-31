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

/* 「본사」·「샤시공장」·「국내현장」처럼 어디인지 알 수 없는 이름은 근무지로 내보내지 않고
   「제공정보 없음」으로 둡니다. 본사 주소로 채우지는 않습니다 (2026-12-31).
   지역을 짐작할 말이 함께 있으면(강남 또는 과천·수도권·재택) 적힌 그대로 보여 줍니다. */
const LABEL_ONLY = /본사|사옥|공장|사무소|사업장|현장|센터|오피스|한국|korea/i;
const HINT = /경인|수도권|전라|경상|충청|영남|호남|강남|과천|재택|remote/i;
const ABROAD = /사우디|리야드|루마니아|파나마|칠레|태국|방콕|베트남|멕시코|폴란드|헝가리|인도네시아|세르비아|미국|독일|중국|일본/;

/* 공고 하나의 근무지. 수집한 값이 먼저고, 없으면 요약의 근무지 칸에서 시·도만 뽑습니다.
   까닭은 lib.js jobPlace 위 설명을 보세요. */
export const placeOf = (j, sum) => {
  const own = stated(j.location);
  if (own) return own;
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
  for (const s of REGIONS) if (v.indexOf(s) === 0) return s;
  if (/해외|Overseas/i.test(v)) return '해외';
  if (/전국|복수|각지/.test(v)) return '전국·복수';
  return '지명 정리 대기';
};
