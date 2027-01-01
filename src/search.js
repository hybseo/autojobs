/*
 * 검색어 맞추기 (2026-12-27)
 * ------------------------------------------------------------
 * 공고 검색(src/v2/views.js)과 저장 검색 알림(worker/index.js)이 같이 씁니다.
 * 전에는 친 글자가 공고에 그대로 있어야만 나왔습니다. 「자바」·「웹개발자」·「엘지전자」는
 * 공고가 있는데도 0건이었고, 「신입」은 경력 칸을 보지 않아 제목에 적힌 것만 나왔습니다.
 *
 * 띄어 쓴 낱말은 모두 맞아야 합니다. 낱말 하나는 아래 가운데 하나라도 맞으면 됩니다.
 *   1) 글자 그대로          2) 띄어쓰기만 다른 것 (시스템엔지니어 = 시스템 엔지니어)
 *   3) 같은 뜻의 다른 표기 (SAME)   4) 직무를 가리키는 말이면 그 직무가 본업인 공고 (JOB)
 *      본업은 직무 가운데 첫째입니다. 둘째 직무까지 보면 「마케터」에 개발 공고가 섞였습니다.
 * 영문 세 글자 이하(AI·IT·HR·PM)는 낱말 첫머리에서만 찾습니다. 「AI」에 affairs 가,
 * 「IT」에 security 가 걸렸습니다. 두 글자는 낱말 전체가 같아야 합니다(TWO 에 적은 꼬리만 허용).
 * 「RA」에 RAG·Radar 가, 「PO」에 Pool·Policy 가, 「SK」에 sketchup 이 걸렸습니다 (2027-01-01).
 *
 * 다른 파일을 불러오지 않습니다(워커와 브라우저에서 함께 씁니다).
 *
 * 2027-01-01 전체 검수에서 고친 것 (대표님 승인 「모두 고쳐 줘」)
 *   · 동네 이름  「판교」·「역삼동」·「강남역」은 셋째 칸(places, src/place.js placeWords)에서 찾습니다.
 *     공고의 근무지 칸에 적힌 말만 들어 있어, 본문에 스친 지명에는 걸리지 않습니다.
 *   · 정식 이름  「서울시」·「부산광역시」·「경상남도」·「수원시」
 *   · 쉼표·빗금  「쿠팡, 물류」·「UX/UI」도 두 낱말로 봅니다.  「삼성전자채용」은 채용을 떼고 찾습니다.
 *   · 다른 낱말에 들어 있는 회사 이름  「테스」에 테스트가, 「토스」에 판토스가 걸리던 것 (INSIDE)
 *   · 산업 이름  「자동차부품」은 그 산업에 넣은 회사의 공고입니다. 공고에는 그 말이 없어 0건이었습니다.
 *   · 프로그램 이름  「포토샵」·「피그마」·「파이토치」. 공고마다의 목록은 src/tools.js 가 만듭니다.
 */
/* 게임개발은 뺐습니다 — 그림·효과 직무도 들어 있습니다. 게임 프로그래머는 제목이나 다른 직무로 걸립니다. */
const DEV = ['백엔드', '프론트엔드', '모바일', '소프트웨어개발', '임베디드·펌웨어'];
/* 낱말 → 직무 이름(src/roles.js). 직무 분류가 그대로 그 뜻인 것만 둡니다. */
const JOB = {
  개발자: DEV, 프로그래머: DEV, developer: DEV, 개발팀: DEV,
  웹개발자: ['프론트엔드', '백엔드'], 웹개발: ['프론트엔드', '백엔드'],
  앱개발자: ['모바일'], 앱개발: ['모바일'],
  프론트: ['프론트엔드'], frontend: ['프론트엔드'], backend: ['백엔드'], 서버개발자: ['백엔드'], 서버개발: ['백엔드'],
  게임개발자: ['게임개발'], 디자이너: ['디자인'], designer: ['디자인'], 마케터: ['마케팅'], marketer: ['마케팅'], marketing: ['마케팅'],
  기획자: ['기획·PM'], 기획팀: ['기획·PM'], 영업사원: ['영업'], sales: ['영업'], 세일즈: ['영업'], 연구원: ['연구개발'],
  javascript: ['프론트엔드'], 자바스크립트: ['프론트엔드'],
};
/* 낱말 → 산업 이름(companies.json). 공고에 잘 안 적히는 산업 이름만 둡니다. */
const IND = { 자동차부품: ['자동차부품'], 자동차부품사: ['자동차부품'], 제약바이오: ['제약바이오'], 전기전자: ['전기전자'] };
/* 낱말 → 같은 뜻으로 함께 찾을 표기 */
const PART = ['아르바이트', '알바', '파트타임', '파트 타임', '파트타이머', '단시간', 'part-time', 'part time', 'parttime'];
const SAME = {
  데이터분석가: ['data analyst', '데이터 분석가', '데이터 애널리스트'], dataanalyst: ['data analyst', '데이터 분석가'],
  프로덕트매니저: ['product manager', '프로덕트 매니저'], productmanager: ['product manager', '프로덕트 매니저'],
  프로덕트오너: ['product owner', '프로덕트 오너', '=po'], productowner: ['product owner', '프로덕트 오너', '=po'], po: ['product owner', '프로덕트 오너'],
  프로젝트매니저: ['project manager', '프로젝트 매니저'], projectmanager: ['project manager', '프로젝트 매니저'],
  안드로이드: ['android'], android: ['안드로이드'], 데브옵스: ['devops'], devops: ['데브옵스'], k8s: ['kubernetes', '쿠버네티스'], kubernetes: ['쿠버네티스', 'k8s'],
  인턴: ['intern'], 인턴십: ['intern', '인턴'], intern: ['인턴'], internship: ['intern', '인턴'],
  알바: PART, 아르바이트: PART, 파트타임: PART, 디스플레이: ['display', '=oled', '=lcd'], display: ['디스플레이'],
  ra: ['regulatory affairs'], go: ['go·rust', 'golang'], nc소프트: ['=nc'],
  자바: ['java'], 파이썬: ['python'], 스프링: ['spring'], 리액트: ['react'], 코틀린: ['kotlin'], 스위프트: ['swift'], 플러터: ['flutter'],
  도커: ['docker'], 쿠버네티스: ['kubernetes', 'k8s'], javascript: ['node.js'], 자바스크립트: ['javascript', 'node.js'], 타입스크립트: ['typescript'],
  unity: ['유니티'], unreal: ['언리얼'], 오토사: ['autosar'], 인공지능: ['ai'], ml: ['머신러닝'], 엑셀: ['excel'], excel: ['엑셀'],
  소프트웨어: ['sw', 's/w'], sw: ['소프트웨어', 's/w'], 하드웨어: ['hw', 'h/w'], hw: ['하드웨어', 'h/w'],
  인사: ['hr'], hr: ['인사'], 피엠: ['pm'], 엠디: ['md'], 큐에이: ['qa'], 세일즈: ['sales'],
  현대차: ['현대자동차'], 기아차: ['기아'], 당근마켓: ['당근'], 네이버: ['naver'], kakao: ['카카오'], toss: ['토스'], samsung: ['삼성'], hyundai: ['현대'],
  엔씨소프트: ['=nc'], ncsoft: ['=nc'],   // = 는 그 낱말과 똑같을 때만
  티빙: ['tving'], 아프리카tv: ['soop'], 노션: ['notion'], 펍지: ['pubg'], krafton: ['크래프톤'], coupang: ['쿠팡'],
  /* 프로그램·언어 이름 (src/tools.js 의 이름과 같게 적습니다) */
  포토샵: ['photoshop'], 일러스트레이터: ['illustrator'], 인디자인: ['indesign'], 프리미어: ['premiere'], 프리미어프로: ['premiere'], 애프터이펙트: ['aftereffects'],
  피그마: ['figma'], 파이토치: ['pytorch'], 텐서플로: ['tensorflow'], 텐서플로우: ['tensorflow'], 솔리드웍스: ['solidworks'], 오토캐드: ['autocad'],
  카티아: ['catia'], 크레오: ['creo'], 매트랩: ['matlab'], 태블로: ['tableau'], 지라: ['jira'], 블렌더: ['blender'], 스케치업: ['sketchup'],
  nodejs: ['node.js'], 노드js: ['node.js'], golang: ['go·rust'], 카프카: ['kafka'], 레디스: ['redis'], 오라클: ['oracle'], 테라폼: ['terraform'], 토익: ['toeic'], 오픽: ['opic'],
};
/* 시·도 정식 이름 → 화면에 적는 짧은 이름 */
const SIDO = { 서울: '서울', 부산: '부산', 대구: '대구', 인천: '인천', 광주: '광주', 대전: '대전', 울산: '울산', 세종: '세종',
  경기: '경기', 강원: '강원', 제주: '제주', 충청북: '충북', 충청남: '충남', 전라북: '전북', 전라남: '전남', 경상북: '경북', 경상남: '경남', 전북: '전북' };
const SIDO_LONG = /^(.+?)(특별시|광역시|특별자치시|특별자치도|시|도)$/;
/* 시·군 이름. 「수원시」로 쳐도 「경기 수원」이 나오게 합니다. */
const CITY = new Set(('수원 성남 용인 고양 화성 부천 남양주 안산 평택 안양 시흥 파주 김포 의정부 광명 하남 군포 오산 이천 안성 구리 의왕 포천 양주 여주 동두천 과천 가평 양평 연천 '
  + '춘천 원주 강릉 동해 속초 삼척 태백 청주 충주 제천 음성 진천 증평 괴산 보은 옥천 영동 단양 천안 아산 서산 당진 논산 공주 보령 계룡 홍성 예산 금산 부여 서천 청양 태안 '
  + '전주 익산 군산 정읍 남원 김제 완주 고창 부안 여수 순천 목포 광양 나주 무안 영암 화순 장성 담양 고흥 해남 영광 포항 구미 경주 경산 안동 김천 영주 영천 상주 문경 칠곡 성주 고령 영덕 울진 '
  + '창원 김해 진주 양산 거제 통영 사천 밀양 함안 창녕 고성 하동 남해 산청 함양 거창 합천 서귀포 기장 달성 울주').split(' '));
/* 다른 낱말 안에 들어 있어 엉뚱한 공고가 걸리던 이름. 앞이나 뒤에 이 글자가 붙으면 다른 낱말입니다. */
const INSIDE = {
  테스: '테스(?![트터])', 토스: '(?<!판)토스', 노션: '(?<!이)노션', 약사: '(?<!계)약사',
  라인: '(?<!온|프|드|임|스|이|파이프|헤드|데드|아웃|핫)라인(?!드)', 엑셀: '(?<!하이퍼)엑셀(?!러)', excel: '(?<![a-z])excel(?!l)',
  intern: '(?<![a-z])intern(?:s|ship)?(?![a-z])', 생산관리: '(?<!mes·)생산\\s?관리', po: '(?<![a-z]|기획·)po(?![a-z])',
  r: "(?<![a-z&/'’])r(?![a-z]|\\s*&|/)", go: '(?<![a-z-])go(?=\\s*(?:언어|개발|백엔드|서버|backend|server|developer|engineer|[/,)]))',
};
/* 두 글자 영문 뒤에 붙어도 같은 뜻인 꼬리 */
const TWO = {
  ai: 'x|ops|ot|dd', hr: 'bp|d|m|is|er', sk: 't|c|iet|bp|on|ons', ml: 'ops|e', it: 'sm|o', ui: 'ux', ux: 'ui|r|w', pm: 'o|p', qa: 'e|c', db: 'a|ms|as',
  rf: 'ic', nc: 'soft|ai', kt: 'ng|ds|h', lg: 'e|es|u|cns|d', cs: 'o|m|v', bi: 'm', ev: 's', pr: '', ip: 's', va: '', md: 's', gs: 'k|eps', ls: 'i',
};
/* 회사 이름 앞머리의 한글 표기 → 영문 */
const HEAD = [['엘지', 'lg'], ['에스케이', 'sk'], ['씨제이', 'cj'], ['케이티', 'kt'], ['엘에스', 'ls'], ['지에스', 'gs'], ['에이치디', 'hd'], ['케이비', 'kb'], ['엔에이치', 'nh']];
/* 다른 낱말과 함께 쓰면 뜻이 없는 말 */
const EMPTY = new Set(['채용', '공고', '채용공고', '모집', '구인', '일자리', '취업']);
const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : []);
const tight = (s) => s.replace(/\s+/g, '');
/* 쉼표는 늘, 빗금과 가운뎃점은 양쪽이 두 글자 이상일 때만 띄어쓰기로 봅니다 (S/W·C/S 는 그대로). */
const split = (q) => String(q || '').trim().toLowerCase().replace(/[,，、]/g, ' ')
  .replace(/신입\/경력/g, '신입_경력').replace(/(?<=[^\s/·]{2})[/·](?=[^\s/·]{2})/g, ' ').replace(/신입_경력/g, '신입/경력').split(/\s+/).filter(Boolean);
/* 「삼성전자채용」 → 삼성전자. 「채용담당자」처럼 앞에 오는 것은 그대로 둡니다. */
const trim = (w) => { const m = /^(.{2,}?)(채용공고|채용정보|채용|공고|모집|구인)$/.exec(w); return m && !EMPTY.has(w) ? m[1] : w; };
/* 동네 이름: 근무지에 적힌 말과 똑같을 때만 맞습니다. 「강남역」·「역삼동」은 강남·역삼으로도 찾습니다. */
const spots = (w) => { const m = /^([가-힣]{2,})(역|동|구)$/.exec(w); return m ? [w, m[1]] : [w]; };

function expand(w) {
  const text = new Set([w]);
  const jobs = new Set(own(JOB, w));
  own(SAME, w).forEach((x) => text.add(x));
  HEAD.forEach(([k, e]) => { if (w.indexOf(k) === 0) text.add(e + w.slice(k.length)); });
  const sd = SIDO_LONG.exec(w);
  if (sd && own(SIDO, sd[1]).length) text.add(SIDO[sd[1]]);
  const ct = /^(.{2,})[시군]$/.exec(w);
  if (ct && CITY.has(ct[1])) text.add(ct[1]);
  /* 「인사팀」·「회계담당자」 → 인사 · 회계,  「백엔드개발자」 → 백엔드 */
  const m = (!jobs.size && /^(.{2,})(팀|담당자|담당)$/.exec(w)) || (!jobs.size && /^(.{2,})개발자$/.exec(w));
  if (m) {
    text.add(m[1]);
    own(SAME, m[1]).forEach((x) => text.add(x));
    own(JOB, m[1]).forEach((x) => jobs.add(x));
  }
  return { text: [...text].map(finder), jobs: [...jobs], inds: own(IND, w), spots: spots(w).map((x) => ` ${x} `) };
}
function finder(v) {
  if (own(INSIDE, v).length) { const re = new RegExp(INSIDE[v]); return (hay) => re.test(hay); }
  if (v[0] === '=') { const re = new RegExp(`(?<![a-z])${v.slice(1)}(?![a-z])`); return (hay) => re.test(hay); }
  if (/^[a-z]{1,3}$/.test(v)) {
    const tail = own(TWO, v);
    const re = new RegExp(`(?<![a-z])${v}${v.length === 3 ? '' : tail.length ? `(?:${tail})?(?![a-z])` : '(?![a-z])'}`);
    return (hay) => re.test(hay);
  }
  return v === 'java' ? (hay) => /java(?!script)/.test(hay)
    : (hay, sq) => hay.indexOf(v) >= 0 || (v.length >= 3 && sq.indexOf(v) >= 0);
}

/*
 * matcher(검색어) → (칸들, 직무 이름들, 동네 이름들, 산업들) => 맞는가
 *   칸들        제목·회사·태그·근무지·경력 같은 글자 배열. 칸을 넘어 이어 붙은 글자에는 걸리지 않습니다.
 *   산업들      회사의 산업 이름. 없어도 됩니다(마지막 칸).
 *   동네 이름들  근무지에 적힌 지명을 띄어쓰기로 이은 글자 (src/place.js placeWords). 없어도 됩니다.
 */
export function matcher(q) {
  const all = split(q).map(trim).map((w) => w.replace(/프런트/g, '프론트'));
  /* 「웹 개발자」처럼 띄어 써도 「웹개발자」와 같게. 두 낱말이 따로 떨어져 있는 공고도 그대로 나옵니다. */
  const pair = new Map();
  for (let i = 0; i + 1 < all.length; i += 1) {
    const one = all[i] + all[i + 1];
    if (own(JOB, one).length || own(SAME, one).length || own(IND, one).length) { pair.set(one, [all[i], all[i + 1]].map(finder)); all.splice(i, 2, one); }
  }
  const real = all.filter((w) => !EMPTY.has(w));
  const words = (real.length ? real : all).map((w) => {
    const x = expand(w);
    if (pair.has(w)) x.text.push((hay, sq) => pair.get(w).every((f) => f(hay, sq)));
    return x;
  });
  return (cells, roles, places = '', inds = []) => {
    if (!words.length) return true;
    const at = places ? ` ${places} ` : '';
    const hay = cells.concat(roles).filter(Boolean).join(' | ').toLowerCase();
    let sq = null;
    return words.every((w) => w.jobs.indexOf(roles[0]) >= 0
      || w.inds.some((x) => inds.indexOf(x) >= 0)
      || (at && w.spots.some((x) => at.indexOf(x) >= 0))
      || w.text.some((f) => f(hay, sq === null ? (sq = hay.split(' | ').map(tight).join('|')) : sq)));
  };
}

/* 영문으로 적는 회사의 한글 이름. 회사 이름(공고에 적힌 그대로) → 함께 찾을 말. src/lib.js 에서 옮겨 왔습니다. */
const NAME_ALIAS = {
  /* 옛 이름·줄임말로 찾으면 0건이던 회사 (2027-01-01) */
  '컬리': '마켓컬리',
  '토스': '비바리퍼블리카',
  '삼성전자 DX부문': '삼전',
  'LG에너지솔루션': 'LG엔솔 엘지엔솔 엔솔',
  'LG유플러스': 'LGU+ LG U+ 엘지유플러스 유플러스',
  'LG CNS': '엘지씨엔에스 LG씨엔에스',
  '오늘의집': '버킷플레이스',
  '어플라이드 머티어리얼즈 코리아': 'AMAT 어플라이드머티리얼즈 Applied Materials',
  'NAVER': '네이버',
  'NAVER Cloud': '네이버 네이버클라우드 클라우드',
  'NAVER LABS': '네이버 네이버랩스 랩스',
  'NAVER WEBTOON': '네이버 네이버웹툰 웹툰',
  'SNOW': '스노우 네이버',
  'SK on': '에스케이온 SK온',
  'SK ons': '에스케이오앤에스 SK오앤에스',
  'SK ecoplant': '에스케이에코플랜트 SK에코플랜트 에코플랜트',
  'SK oceanplant': '에스케이오션플랜트 SK오션플랜트 오션플랜트',
  'SK D&D': '에스케이디앤디 SK디앤디',
  'SK gas': '에스케이가스 SK가스',
  'SK siltron': '에스케이실트론 SK실트론',
  /*
   * 2026-11-26 대표님이 「SK텔레콤」으로 검색했는데 안 나온다고 하셔서 추가.
   * SK 통합 채용은 회사명을 영문으로 줍니다(SK telecom). 한글로 치면 걸리지 않았습니다.
   * SK하이닉스도 같은 문제였습니다. SK 계열사 영문 표기를 모두 넣습니다.
   */
  'SK telecom': '에스케이텔레콤 SK텔레콤 SKT 텔레콤',
  'SK broadband': '에스케이브로드밴드 SK브로드밴드 브로드밴드',
  'SK hynix': '에스케이하이닉스 SK하이닉스 하이닉스 하닉',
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
const ALIAS_BY_LOWER = Object.fromEntries(Object.entries(NAME_ALIAS).map(([k, v]) => [k.toLowerCase(), v]));
export const searchAlias = (name) => ALIAS_BY_LOWER[String(name || '').toLowerCase()] || '';
