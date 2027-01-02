/*
 * 검색창 추천어 목록 만들기 (2027-01-01 대표님 승인 「그래 그게 좋겠다」)
 * ------------------------------------------------------------
 * 「해외영」까지 치면 145건, 「해외영업」까지 치면 216건입니다. 낱말을 끝까지 쳐야 같은 뜻의 다른 표기까지
 * 함께 찾기 때문입니다. 글자를 치는 동안 완성된 낱말을 보여 주어 그 차이를 줄입니다.
 * 검색이 공고를 찾는 규칙(src/search.js)은 바꾸지 않습니다. 여기서는 그 규칙을 불러 쓰기만 합니다.
 *
 * 추천어는 지금 진행중인 공고에서만 뽑습니다. 사이트를 지을 때마다(하루 두 번 갱신 포함) 새로 만듭니다.
 *   1) 공고 제목에 여러 회사가 함께 쓰는 말   2) 직무·기술 이름   3) 전문 용어(src/terms.js)
 *   4) 회사 이름(한글·영문 다른 이름으로 쳐도 나옵니다)   5) 근무지 이름
 * 마지막에 하나씩 실제 검색 규칙으로 찾아보고, 나오는 공고가 없는 말은 뺍니다.
 *
 * 화면에서 고르는 일은 public/suggest.js 가 합니다. 목록 주소는 /suggest.json 입니다.
 */
import { matcher, slugWords } from './search.js';
import { TERMS } from './terms.js';

/* 혼자서는 검색어가 되지 못하는 말 */
const ALONE = new Set(('경력직 정규직 계약 등록 신청 인재 인재등록 영입 기반 공통 대응 개선 실행 구축 완제품 체계 전사 전용 사내 자회사 부문별 실장 팀원급 석사 박사 학사 모집중 검토 통제 평가 진단 보조 일반직 전문직 전문가 경력자 커피챗 온사이트 성장 성능 인식 학습 시험 주문 위협 정보 등급 개인 제작자 기획·운영 w개발 de us jp etc unit line module core general public native forward deployed foundation chain relations information applied advanced acquisition experience excellence engagement response success detection enablement development engineering employee ta ad os pc user lab power line officer regional site native de ' + '신규 정규 각 및 등 외 내 또는 포함 관련 가능 가능자 우대 필수 이상 이하 미만 최대 년 년차 개월 월 일 명 급 중 전 후 총 주 팀원 팀장급 과장급 대리급 차장급 부장급 사원급 대리 과장 차장 부장 사원 '
  + '채용 모집 공고 채용공고 지원 지원자 담당 담당자 담당자급 업무 직무 분야 부문 부서 본부 그룹 팀 실 센터 파트 직군 직원 인력 인원 구인 상시 상시채용 수시 수시채용 공개 공개채용 정기 상반기 하반기 상·하반기 오픈 포지션 대규모 추천 전환 전환형 정규직전환 전환가능 '
  + '회사 기업 본사 지사 지점 지역 근무 근무지 근무자 출근 협의 국내 전국 기타 일반 전문 종합 통합 신설 충원 대체 휴직 육아휴직 육아휴직대체 대체인력 및경력 경력사원 신입사원 경력직원 경력무관 신입경력 무관 년이상 프로젝트성 제로 원 더 위한 위해 대한 통한 따른 함께 하실 분을 분 찾습니다 모십니다 합니다 있는 하는 '
  + 'the a an of for and or to in on at with by from new sr jr ii iii iv i v vp korea global group team part time full based level lv year years yr month months open position job jobs role roles member staff').split(' '));
/* 이 말이 들어 있으면 검색어가 아니라 안내문입니다 */
const NOISE = /채용|모집|공고|지원서|접수|마감|우대|가능자|이상|이하|년차|개월|정규직|휴직|대체|합격|입사|충원|분기|보험$|인재풀|인재db|pool|직급|\d{2,4}\s*년|\d+월|\d+명|^\d+$|^\d+년|[~※★◆■●▶]/i;
/* 이름 뒤에 붙어 뜻을 더하지 않는 꼬리. 꼬리를 뗀 말이 있으면 붙은 말은 뺍니다 */
const TAIL = /\s*(?:담당자|담당|팀|파트|파트너|부문|업무|직무|분야|직군|직원|사원|포지션|경력직|경력|신입|인력)$/;
const HEAD = /^(?:신입|경력|경력직|정규|국내|시니어|주니어|senior|junior|sr\.?|jr\.?|staff|principal|lead|각|및)\s+/i;
/* 기술 이름을 「·」로 나눴을 때 혼자서는 뜻이 흐린 조각 */
const PIECE = new Set('엑셀 고급|UI 툴|3D 그래픽 툴|영어 점수|영어 업무 가능|사내 협업|협업 환경|문서 도구|최적화|측정|심사|기타 외국어|사내 복지 서비스|디자인 시스템|실시간 처리|정렬|측위|판단|인지(Perception)|비전모델|관측|온보딩|상용차|특장|확산|검수|자산|운영 지원|공차|열|전극|조립 공정|화성|검사 공정|커넥터|단자|세정|민원|급여 등재|현장|선로|접근성|레벨|약가|사내소통|사무환경|디자인|도금|처방·개발|소재|설계|운영|관리|분석|제어|개발|제작|테스트|환경|물류|안전|기판|인증|보상|자금|대관|전략|검색|문서|구조|상담|창고|계약|정산|수수료|결제|모니터링|실험 지원|기사 자격|보안 자격증|환자 케어|치료 지원'.split('|'));

/* 많이 찾는 직무·기술 이름 */
const OFTEN = ('웹 개발자|앱 개발자|서버 개발자|게임 개발자|웹 디자이너|그래픽 디자이너|영상 편집|영상 디자이너|제품 디자이너|웹 퍼블리셔|퍼블리셔|데이터 분석가|데이터 사이언티스트|데이터 엔지니어|프로덕트 매니저|프로젝트 매니저|서비스 기획자|게임 기획자|상품기획자|전략기획|경영기획|사업기획|마케팅|콘텐츠 마케터|퍼포먼스 마케터|브랜드 마케터|국내영업|해외영업|기술영업|영업지원|영업관리|구매 담당자|자재관리|물류관리|생산관리|생산기술|품질관리|품질보증|공정 엔지니어|설비 엔지니어|연구원|기구설계|회로설계|전장설계|기계설계|전기설계|반도체 설계|임베디드 개발자|펌웨어 개발자|자율주행|로봇 개발자|정보보안|보안 엔지니어|네트워크 엔지니어|시스템 엔지니어|클라우드 엔지니어|인사 담당자|채용 담당자|총무|회계|재무|세무|법무|경리|비서|사무직|사무보조|생산직|현장직|운전기사|고객상담|콜센터|간호사|약사|변호사|회계사|세무사|노무사|변리사|통역|번역|강사|아르바이트|인턴|신입|계약직|재택근무|병역특례|전문연구요원|산업기능요원|주재원|공정기술|공정개발|안전관리자|시설관리|전기기사|배터리|2차전지|인공지능|파이썬|자바|자바스크립트|리액트|스프링|코틀린|안드로이드|아이폰 개발자|쿠버네티스|도커|리눅스|엑셀|포토샵|피그마|프론트엔드 개발자|백엔드 개발자|풀스택 개발자|소프트웨어 개발자|머신러닝 엔지니어|임상시험|의료기기|화장품|반도체 장비|수입검사|원가관리|내부감사|홍보|언론홍보|광고기획|MD|온라인 MD|리크루터|바리스타|조리사|물류센터|배송기사').split('|');

const flat = (s) => String(s).toLowerCase().replace(/[\s·]+/g, '');
const clean = (s) => String(s || '').replace(/\s+/g, ' ').replace(/^(?!\.[a-zA-Z])[\s\-–—,.:;/&+]+|[\s\-–—,.:;/&]+$/g, '').trim();

/* 제목을 괄호·기호에서 끊어 낱말 줄로 나눕니다 */
const lines = (t) => String(t || '').split(/[[\](){}<>|,/:;"'“”‘’【】〔〕「」『』*=_!?~※★◆■●▶]|\s[-–—]\s|\s-|-\s|[–—]/).map(clean).filter(Boolean);

/* 공고 하나를 검색 규칙에 넣는 모양 (src/v2/views.js filtered 와 같아야 합니다) */
const cellsOf = (D) => {
  const co = Object.fromEntries(D.companies.map((c) => [c.s, c]));
  const role = Object.fromEntries(D.roles.map((r) => [r.code, r.n]));
  return D.jobs.map((j) => [[j.t, co[j.c] ? co[j.c].n : j.n, j.n, j.a, j.l, j.k, j.kw].concat(j.g), j.r.map((r) => role[r] || r),
    `${j.lo || ''} ${slugWords(j.c)}`, j.i, j.y || 0, (j.s && j.s.g) || '']);
};

/*
 * 결과: [추천어, 공고 수 어림(순서를 정할 때만 씁니다), 종류('' 낱말 · 'c' 회사 · 'p' 근무지), 함께 칠 수 있는 다른 이름]
 * 많이 나오는 순서입니다.
 */
export function buildSuggest(D) {
  const found = new Map();   // 붙여 쓴 글자 → { w: 표기별 횟수, n, kind, alias }
  const put = (word, n, kind = '', alias = '') => {
    const w = clean(word); const k = flat(w);
    if (k.length < 2 || w.length > 30) return;
    const o = found.get(k);
    if (!o) { found.set(k, { forms: { [w]: n }, n, kind, alias }); return; }
    o.forms[w] = (o.forms[w] || 0) + n;
    o.n = Math.max(o.n, n); o.kind = o.kind || kind; o.alias = o.alias || alias;
  };

  /* 1) 제목에서: 한 낱말, 이어진 두 낱말(영문은 세 낱말까지) */
  const grams = new Map();
  for (const j of D.jobs) {
    const seen = new Set();
    for (const line of lines(j.t)) {
      const ws = line.split(' ').map(clean).filter(Boolean);
      for (let i = 0; i < ws.length; i += 1) for (let n = 1; n <= 3 && i + n <= ws.length; n += 1) {
        const part = ws.slice(i, i + n); const w = part.join(' ');
        if (n === 3 && /[가-힣]/.test(w)) continue;
        if (n === 1 && /^[a-z]$/i.test(w)) continue;
        const lo = part.map((x) => x.toLowerCase());
        if (ALONE.has(lo[0]) || ALONE.has(lo[n - 1]) || NOISE.test(w) || HEAD.test(w)) continue;
        const k = flat(w);
        if (k.length < 2 || w.length > 30) continue;
        let g = grams.get(k);
        if (!g) { g = { forms: {}, n: 0, cos: new Set() }; grams.set(k, g); }
        g.forms[w] = (g.forms[w] || 0) + 1;
        if (!seen.has(k)) { seen.add(k); g.n += 1; g.cos.add(j.c); }
      }
    }
  }
  /* 「Machine」처럼 거의 늘 더 긴 말(Machine Learning)의 일부로만 나오는 조각은 뺍니다 */
  const inside = new Set();
  for (const g of grams.values()) {
    if (g.n < 3 || g.cos.size < 3) continue;
    const ws = Object.keys(g.forms)[0].split(' ');
    for (let i = 0; i < ws.length; i += 1) for (let m = 1; m < ws.length && i + m <= ws.length; m += 1) {
      const k = flat(ws.slice(i, i + m).join('')); const s = grams.get(k);
      if (s && g.n >= s.n * 0.6) inside.add(k);
    }
  }
  for (const [k, g] of grams) {
    if (inside.has(k)) continue;
    const many = /^[a-z0-9 .+#&-]+$/i.test(k) ? 4 : 3;
    if (g.n < many || g.cos.size < 3) continue;
    found.set(k, { forms: g.forms, n: g.n, kind: '', alias: '' });
  }

  /* 2) 직무 이름과 기술 이름. 「CATIA·3D CAD」는 둘로 나눕니다 */
  for (const r of D.roles) if (r.c) r.n.replace(/\(.*?\)/g, '').split('·').forEach((x) => put(x, r.c));
  for (const [name, t] of Object.entries(D.tagIndex)) {
    if (PIECE.has(name)) continue;
    const bits = name.replace(/\(.*?\)/g, '').split('·');
    bits.filter((x) => !PIECE.has(clean(x))).forEach((x) => put(x, Math.ceil(t.n / bits.length)));
  }

  /* 3) 전문 용어. 영문은 공고 제목·요약에 적힌 대소문자를 따릅니다 */
  const text = D.jobs.map((j) => [j.t].concat(j.s ? [j.s.g].concat(j.s.d || [], j.s.q || [], j.s.p || []) : []).join(' ')).join('\n');
  const low = text.toLowerCase();
  for (const list of Object.values(TERMS)) for (const v of list.split('|')) {
    const cased = {}; let n = 0;
    for (let at = low.indexOf(v); at >= 0; at = low.indexOf(v, at + v.length)) {
      if (/[a-z]/.test(v) && (/[a-z]/.test(low[at - 1] || '') || /[a-z]/.test(low[at + v.length] || ''))) continue;
      const w = text.slice(at, at + v.length); cased[w] = (cased[w] || 0) + 1; n += 1;
    }
    if (n >= 3) put(Object.keys(cased).sort((a, b) => cased[b] - cased[a])[0], n);
  }

  /* 4) 회사. 그룹 통합 채용은 계열사 이름으로 넣습니다 */
  const cos = {};
  const slugName = Object.fromEntries(D.companies.map((c) => [c.s, c]));
  for (const j of D.jobs) {
    const c = slugName[j.c];
    const names = new Set([j.n, c ? c.n : '']);
    for (const n of names) if (n) { const o = cos[n] || (cos[n] = { n: 0, a: new Set() }); o.n += 1; if (n === j.n && j.a) o.a.add(j.a); if (c && !c.g) o.a.add(slugWords(j.c)); }
  }
  for (const [n, o] of Object.entries(cos)) {
    const k = flat(n);
    found.set(k, { forms: { [clean(n)]: 1 }, n: o.n, kind: 'c', alias: [...o.a].filter(Boolean).join(' ') });
  }

  /* 5) 근무지. 길 이름은 빼고, 「강남구」·「강남역」·「역삼동」은 강남·역삼 하나로 둡니다 */
  const spots = {};
  for (const j of D.jobs) new Set(`${j.l || ''} ${j.lo || ''}`.split(/[\s·,]+/)).forEach((x) => { if (/^[가-힣]{2,6}$/.test(x)) spots[x] = (spots[x] || 0) + 1; });
  for (const [x, n] of Object.entries(spots)) {
    if (n < 5 || x === '동내' || ALONE.has(x) || /미표기|제공|정보|복수|대기|이하|층$|호$|빌딩|타워|기준|단지$|[읍면]$/.test(x)) continue;
    if (/(?:로|길)$/.test(x) && !/^(?:구로|종로|을지로)$/.test(x)) continue;
    const base = x.replace(/[구동역]$/, '');
    if (base !== x && (base.length < 2 || spots[base])) continue;
    put(x, Math.ceil(n / 4), 'p');   // 근무지는 공고마다 있어 낱말보다 수가 훨씬 많습니다. 낱말을 밀어내지 않게 줄입니다
  }

  /* 6) 공고에 적힌 모양은 달라도 많이 찾는 말. 검색 규칙이 같은 뜻의 공고를 찾아 줍니다 */
  const titles = D.jobs.map((j) => flat(j.t));
  for (const w of OFTEN) if (!found.has(flat(w))) { const k = flat(w).toLowerCase(); put(w, 5 + titles.filter((t) => t.indexOf(k) >= 0).length); }

  /* 꼬리·머리만 다른 말은 짧은 쪽 하나만 둡니다 */
  for (const [k, o] of [...found]) {
    if (o.kind) continue;
    const w = Object.keys(o.forms)[0];
    const b = flat(w.replace(TAIL, ''));
    if (b !== k && b.length >= 2 && found.has(b)) found.delete(k);
  }

  /* 실제로 찾아 보고 0건인 말은 뺍니다. 하나라도 나오면 바로 멈춰 빌드가 길어지지 않게 합니다 */
  const rows = cellsOf(D);
  const out = [];
  for (const o of found.values()) {
    const w = Object.keys(o.forms).sort((a, b) => o.forms[b] - o.forms[a])[0];
    const hit = matcher(w); const k = flat(w);
    const near = titles.findIndex((t) => t.indexOf(k) >= 0);   // 제목에 적힌 공고부터 봅니다
    if ((near >= 0 && hit(...rows[near])) || rows.some((r) => hit(...r))) out.push(o.alias ? [w, o.n, o.kind, o.alias.toLowerCase()] : o.kind ? [w, o.n, o.kind] : [w, o.n]);
  }
  return out.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
}
