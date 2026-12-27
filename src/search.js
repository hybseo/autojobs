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
 * 「IT」에 security 가 걸렸습니다.
 *
 * 다른 파일을 불러오지 않습니다(워커와 브라우저에서 함께 씁니다).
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
/* 낱말 → 같은 뜻으로 함께 찾을 표기 */
const SAME = {
  자바: ['java'], 파이썬: ['python'], 스프링: ['spring'], 리액트: ['react'], 코틀린: ['kotlin'], 스위프트: ['swift'], 플러터: ['flutter'],
  도커: ['docker'], 쿠버네티스: ['kubernetes'], javascript: ['node.js'], 자바스크립트: ['javascript', 'node.js'], 타입스크립트: ['typescript'],
  unity: ['유니티'], unreal: ['언리얼'], 오토사: ['autosar'], 인공지능: ['ai'], ml: ['머신러닝'], 엑셀: ['excel'], excel: ['엑셀'],
  소프트웨어: ['sw', 's/w'], sw: ['소프트웨어', 's/w'], 하드웨어: ['hw', 'h/w'], hw: ['하드웨어', 'h/w'],
  인사: ['hr'], hr: ['인사'], 피엠: ['pm'], 엠디: ['md'], 큐에이: ['qa'], 세일즈: ['sales'],
  현대차: ['현대자동차'], 기아차: ['기아'], 당근마켓: ['당근'], 네이버: ['naver'], kakao: ['카카오'], toss: ['토스'], samsung: ['삼성'], hyundai: ['현대'],
  엔씨소프트: ['=nc'], ncsoft: ['=nc'],   // = 는 그 낱말과 똑같을 때만 티빙: ['tving'], 아프리카tv: ['soop'], 노션: ['notion'], 펍지: ['pubg'],
};
/* 회사 이름 앞머리의 한글 표기 → 영문 */
const HEAD = [['엘지', 'lg'], ['에스케이', 'sk'], ['씨제이', 'cj'], ['케이티', 'kt'], ['엘에스', 'ls'], ['지에스', 'gs'], ['에이치디', 'hd'], ['케이비', 'kb'], ['엔에이치', 'nh']];
/* 다른 낱말과 함께 쓰면 뜻이 없는 말 */
const EMPTY = new Set(['채용', '공고', '채용공고', '모집', '구인', '일자리', '취업']);
const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : []);
const tight = (s) => s.replace(/\s+/g, '');

function expand(w) {
  const text = new Set([w]);
  const jobs = new Set(own(JOB, w));
  own(SAME, w).forEach((x) => text.add(x));
  HEAD.forEach(([k, e]) => { if (w.indexOf(k) === 0) text.add(e + w.slice(k.length)); });
  /* 「인사팀」·「회계담당자」 → 인사 · 회계,  「백엔드개발자」 → 백엔드 */
  const m = (!jobs.size && /^(.{2,})(팀|담당자|담당)$/.exec(w)) || (!jobs.size && /^(.{2,})개발자$/.exec(w));
  if (m) {
    text.add(m[1]);
    own(SAME, m[1]).forEach((x) => text.add(x));
    own(JOB, m[1]).forEach((x) => jobs.add(x));
  }
  return { text: [...text].map(finder), jobs: [...jobs] };
}
function finder(v) {
  if (v[0] === '=') { const re = new RegExp(`(?<![a-z])${v.slice(1)}(?![a-z])`); return (hay) => re.test(hay); }
  if (/^[a-z]{1,3}$/.test(v)) {
    const re = new RegExp(`(?<![a-z])${v}${v.length === 1 ? '(?![a-z])' : ''}`);
    return (hay) => re.test(hay);
  }
  return v === 'java' ? (hay) => /java(?!script)/.test(hay)
    : (hay, sq) => hay.indexOf(v) >= 0 || (v.length >= 3 && sq.indexOf(v) >= 0);
}

/*
 * matcher(검색어) → (칸들, 직무 이름들) => 맞는가
 *   칸들  제목·회사·태그·근무지·경력 같은 글자 배열. 칸을 넘어 이어 붙은 글자에는 걸리지 않습니다.
 */
export function matcher(q) {
  const all = String(q || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  /* 「웹 개발자」처럼 띄어 써도 「웹개발자」와 같게. 두 낱말이 따로 떨어져 있는 공고도 그대로 나옵니다. */
  const pair = new Map();
  for (let i = 0; i + 1 < all.length; i += 1) {
    const one = all[i] + all[i + 1];
    if (own(JOB, one).length) { pair.set(one, [all[i], all[i + 1]].map(finder)); all.splice(i, 2, one); }
  }
  const real = all.filter((w) => !EMPTY.has(w));
  const words = (real.length ? real : all).map((w) => {
    const x = expand(w);
    if (pair.has(w)) x.text.push((hay, sq) => pair.get(w).every((f) => f(hay, sq)));
    return x;
  });
  return (cells, roles) => {
    if (!words.length) return true;
    const hay = cells.concat(roles).filter(Boolean).join(' | ').toLowerCase();
    let sq = null;
    return words.every((w) => w.jobs.indexOf(roles[0]) >= 0
      || w.text.some((f) => f(hay, sq === null ? (sq = hay.split(' | ').map(tight).join('|')) : sq)));
  };
}

/* 영문으로 적는 회사의 한글 이름. 회사 이름(공고에 적힌 그대로) → 함께 찾을 말. src/lib.js 에서 옮겨 왔습니다. */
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
export const searchAlias = (name) => NAME_ALIAS[name] || '';
