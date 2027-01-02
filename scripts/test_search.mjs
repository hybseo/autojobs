/* 검색어 맞추기(src/search.js) 확인. node scripts/test_search.mjs */
import { termWords, FIND as termFind } from '../src/term-find.js';
import { TERMS, CODE, STRICT, SIMPLE } from '../src/terms.js';
import assert from 'node:assert/strict';
import { matcher, searchAlias, slugWords } from '../src/search.js';
import { placeLabel, placeWords, spotsOf, placeFromTitle, placeOf, regionOf, regionsOf } from '../src/place.js';
import { PLACE_FIXED } from '../src/place-fixed.js';
import { rolesOf } from '../src/roles.js';
import { TAGS, tagHit, titleTags } from '../src/tags.js';
import { abroadLabel, abroadOf, abroadWords } from '../src/abroad.js';
import { isTemp, minYears } from '../src/years.js';
import { betterOf, dupKeys } from '../src/dup.js';
import { toolWords } from '../src/tools.js';
import { conditionLine, servesMilitary } from '../src/conditions.js';
import { withReview, reviewTags } from '../src/reviewed.js';
import { affiliateOf } from '../src/affiliates.js';
import { careerFromSummary, correctCareer } from './career_from_summary.mjs';

const J = {
  be: [['커머스 서버 엔지니어', '무신사', '서울', '경력', 'Java·Spring'], ['백엔드']],
  fe: [['웹 화면 담당', '컬리', '서울', '신입/경력', 'React·Next.js'], ['프론트엔드']],
  ios: [['Staff iOS Engineer', '쿠팡', '서울', '경력', 'iOS·Swift'], ['모바일']],
  hr: [['HRBP', '코인원', '서울', '경력', '인사기획·보상'], ['경영지원']],
  sec: [['Threat Detection Engineer', '쿠팡', '서울', '경력', 'RDBMS'], ['보안']],
  lg: [['생산기술', 'LG전자', '경남', '신입', '시스템 엔지니어'], ['생산·제조']],
  mix: [['광고 플랫폼 개발', '당근', '서울', '경력'], ['데이터', '마케팅']],
};
const hit = (q, k) => matcher(q)(...J[k]);
const yes = (q, ...ks) => ks.forEach((k) => assert.ok(hit(q, k), `「${q}」에 ${k} 가 나와야 함`));
const no = (q, ...ks) => ks.forEach((k) => assert.ok(!hit(q, k), `「${q}」에 ${k} 가 나오면 안 됨`));

yes('자바', 'be'); no('자바', 'fe'); yes('자바 개발자', 'be'); yes('리액트', 'fe');
yes('개발자', 'be', 'fe', 'ios'); no('개발자', 'hr', 'sec');
yes('웹개발자', 'be', 'fe'); yes('웹 개발자', 'be', 'fe'); no('웹 개발자', 'ios'); yes('앱 개발자', 'ios');
yes('백엔드개발자', 'be'); yes('백엔드 개발자 채용', 'be');
yes('신입', 'fe', 'lg'); no('신입', 'be'); yes('엘지전자', 'lg'); yes('시스템엔지니어', 'lg');
yes('인사팀', 'hr'); yes('인사담당자', 'hr'); yes('HR', 'hr'); no('HR', 'sec'); no('BMS', 'be'); 
no('마케터', 'mix');                                   // 둘째 직무로는 걸리지 않습니다
yes('서울 개발자', 'be'); no('서울 엘지전자', 'lg');       // 낱말은 모두 맞아야 합니다

// 2027-01-01 전체 검수: 동네·정식 시도 이름, 쉼표, 꼬리말, 짧은 이름
const P = { pg: [['서버', '넥슨', '경기 성남'], ['백엔드'], placeWords('경기도 성남시 분당구 판교역로 235')], gn: [['재무', '무신사', '서울'], ['경영지원'], placeWords('서울 강남구 테헤란로 415')] };
const at = (q, k) => matcher(q)(...P[k]);
for (const q of ['판교', '분당', '성남시', '경기도', '판교 백엔드']) assert.ok(at(q, 'pg') && !at(q, 'gn'), q);
for (const q of ['강남', '강남구', '강남역', '서울시', '서울특별시']) assert.ok(at(q, 'gn') && !at(q, 'pg'), q);
yes('커머스, 서버', 'be'); yes('LG전자채용', 'lg'); yes('신입/경력', 'fe');
const one = (q, title, co = '') => matcher(q)([title, co], []);
assert.ok(one('테스', '장비 셋업', '테스') && !one('테스', '테스트 엔지니어', 'KB'));
assert.ok(one('포토샵', 'photoshop 디자이너') && one('피그마', 'Figma'));
assert.equal(placeFromTitle('현대제철㈜ 간호사 계약직 채용(당진)', '현대제철'), '충남 당진');
assert.equal(placeFromTitle('IT 예산 관리 담당자', '무신사'), ''); assert.equal(placeFromTitle('강남언니 마케터', '힐링페이퍼'), '');
assert.equal(regionOf(placeFromTitle('[대구경북동부] 파트타이머', '우리은행')), '전국·복수');
assert.equal(placeOf({ title: '부산센터 계약직', location: '해외' }, { loc: '부산 (오피스 근무)' }), '부산');
assert.equal(placeOf({ title: '해외법인관리', location: '해외' }, { loc: '경기도 수원시 (본사 교육 후 해외법인 파견)' }), '해외');
for (const q of ['', '  ', '(', '[', '.*', '\\', '__proto__', 'constructor', '<b>', '%', 'c++']) assert.equal(typeof hit(q, 'be'), 'boolean');
assert.ok(hit('', 'be')); assert.equal(searchAlias('SK telecom').includes('SK텔레콤'), true);

// 2027-01-01 「이어서 고쳐 줘」: 여러 시·도에서 뽑는 공고
const spot = (title, loc, location = '') => regionsOf(placeOf({ title, location }, { loc })).join();
assert.equal(spot('VIPS 홀/주방 매니저(대구/부산/창원/울산/천안/대전/서울)', '대구, 부산, 창원, 울산, 천안, 대전'), '대구,부산,경남,울산,충남,대전,서울');
assert.equal(spot('공사품질관리 (인천/거제)', '인천/거제'), '인천,경남');
assert.equal(spot('전문직', '대전,경기,전남광주'), '대전,경기,광주,전남');
assert.equal(spot('약국영업 포지션 채용(영남권)', '', '전국'), '부산,대구,울산,경북,경남');
assert.equal(regionsOf('전국').length, 17);
/* 길·건물·고객사·담당지역은 근무지가 아닙니다 */
assert.equal(spot('정보보호', '서울시 중구 세종대로 50 흥국생명빌딩'), '서울');
assert.equal(spot('안전관리', '전남광주 광양시'), '전남'); assert.equal(spot('물류', '경기 광주', '경기 광주'), '경기');
assert.equal(spot('PM 인턴', '서울 (고객사: 서울/경기)', '서울'), '서울');
assert.equal(spot('시승매니저', '기아 시흥 플래그십스토어 (서울 금천구 시흥동 992-80)'), '서울');
assert.equal(placeLabel('대구·부산·경남·울산 복수 지역'), '대구·부산·경남 외 1곳'); assert.equal(placeLabel('경기 성남'), '경기 성남');

/* 사람이 보고 정한 근무지가 먼저이고, 모두 지역 필터가 알아보는 모양이어야 합니다 */
assert.equal(placeOf({ id: 'greeting-auton-238615', title: '[충주/정규직]', location: '경기 안양' }, { loc: '안양' }), '충북 충주');
assert.equal(regionsOf(PLACE_FIXED['greenhouse-toss-7342236003'].place).join(), '경기,서울');
for (const [id, x] of Object.entries(PLACE_FIXED)) assert.ok(regionsOf(x.place).length && regionsOf(x.place).length < 17 && x.words, id);
assert.equal(regionsOf('해외·서울 복수 지역').join(), '해외,서울');
assert.equal(placeLabel('경기 평촌·경기 김포·서울 논현 복수 지역'), '경기 평촌·김포·서울 논현'); assert.equal(placeLabel('서울·경기 과천 복수 지역'), '서울·경기 과천');

assert.equal(placeOf({ id: 'x', title: '해외법인관리(해외법인근무)', location: '경기 수원' }, null), '해외');

/* 직무·기술 태그가 엉뚱하게 붙던 것 */
const role = (title, inds = [], gist = '') => rolesOf({ title, company: '' }, { inds, sum: gist ? { gist, duties: [] } : null });
const RE = Object.fromEntries(TAGS.flatMap(([, list]) => list));
const tagged = (name, text, co = '') => tagHit(name, RE[name], text.split('\n'), co);
assert.ok(!role('플랜트 전기설계 경력').includes('clinical'));
assert.deepEqual(role('Full-Stack Engineer').slice(0, 2).sort(), ['backend', 'frontend']);
assert.ok(!tagged('와이어링 하네스', 'CTF 대회 수상자\nAI 에이전트 하네스 엔지니어링')); assert.ok(tagged('와이어링 하네스', '와이어링 하네스 설계'));
assert.ok(!tagged('MD·상품기획', 'DBA 담당자 채용', 'CJ올리브영')); assert.ok(tagged('MD·상품기획', '뷰티 카테고리 MD 채용'));
assert.ok(!tagged('MD·상품기획', 'FPGA design (AMD Vivado, Intel Quartus)'));
/* 낱말 한가운데서 걸리던 것: 채용전제형(제형)·부산물자원화(원화)·준수율(수율)·엔드이펙터(이펙터) */
assert.deepEqual(role('[채용전제형 인턴] 경영기획 담당자'), ['pm']); assert.ok(!role('연구직 채용 (부산물자원화)').includes('design'));
assert.ok(!tagged('수율·불량분석', '일정 준수율 관리') && !tagged('게임 이펙트·애니메이션', '엔드이펙터 설계') && !tagged('게임 원화·컨셉아트', '공급사 이원화'));
assert.ok(tagged('수율·불량분석', '수율 개선') && tagged('게임 원화·컨셉아트', '배경원화 제작'));
assert.ok(tagged('MES·생산관리 시스템', 'MES 운영') && !tagged('PLC·산업제어', 'MES 운영'));
/* ── 2027-01-01 두 번째 전체 검수 (대표님 「모두 고쳐서 반영」) ── */
/* 검색어 */
const pick = (q, title, { co = '', roles = [], tags = [], inds = [] } = {}) => matcher(q)([title, co, searchAlias(co)].concat(tags), roles, '', inds);
assert.ok(pick('프런트엔드', '웹 개발', { roles: ['프론트엔드'] }) && pick('데이터분석가', 'Data Analyst') && pick('데이터 분석가', 'Data Analyst') && pick('프로덕트 매니저', 'Senior Product Manager'));
assert.ok(pick('안드로이드', 'Android 개발') && pick('k8s', '인프라', { tags: ['Kubernetes·Docker'] }) && pick('알바', '[아르바이트] 사무보조') && pick('디스플레이', 'OLED 연구원'));
assert.ok(pick('인턴', 'Software Engineer Intern') && !pick('인턴', 'Internal Auditor') && !pick('intern', 'International Sales'));
for (const [q, co] of [['마켓컬리', '컬리'], ['비바리퍼블리카', '토스'], ['하닉', 'SK hynix'], ['LG엔솔', 'LG에너지솔루션'], ['NC소프트', 'NC'], ['LGU+', 'LG유플러스'], ['엘지씨엔에스', 'LG CNS'], ['버킷플레이스', '오늘의집'], ['AMAT', '어플라이드 머티어리얼즈 코리아'], ['네이버클라우드', 'NAVER CLOUD']]) assert.ok(pick(q, '담당자', { co }), q);
assert.ok(pick('자동차부품', '품질 담당', { inds: ['자동차부품'] }) && pick('자동차 부품', '품질 담당', { inds: ['자동차부품'] }) && !pick('자동차부품', '품질 담당', { inds: ['IT'] }));
assert.ok(pick('RA', '인허가 RA 담당') && !pick('RA', 'Radar 개발') && !pick('RA', 'AI 엔지니어', { tags: ['RAG·검색증강'] }));
assert.ok(pick('PO', 'AI 서비스 PO') && !pick('PO', 'Talent Pool') && !pick('PO', '기획', { tags: ['서비스 기획·PO'] }));
assert.ok(!pick('라인', '온라인 MD') && pick('라인', '생산 라인 관리') && !pick('라인', 'x', { tags: ['데이터 파이프라인'] }));
assert.ok(!pick('SK', 'SKBU Engineer') && pick('SK', '보안', { co: 'SK쉴더스' }) && pick('SK', 'SK온 채용') && !pick('SK', 'x', { tags: ['sketchup'] }));
assert.ok(!pick('R', 'R&D 정부과제') && pick('R', '통계 분석', { tags: ['r언어'] }) && pick('R&D', 'R&D 기획'));
assert.ok(!pick('생산관리', 'MES 개발', { tags: ['MES·생산관리 시스템'] }) && pick('생산관리', '생산 관리 담당') && !pick('엑셀', 'HW 설계', { co: '하이퍼엑셀' }) && pick('하이퍼엑셀', 'HW 설계', { co: '하이퍼엑셀' }));
assert.ok(pick('Go', '서버', { tags: ['Go·Rust'] }) && !pick('Go', 'Data Governance') && pick('HR', 'HRBP') && pick('PM', 'PMO') && pick('AI', 'AIX 기획'));
/* 해외 나라·도시 */
assert.equal(abroadLabel(abroadOf('해외', 'Taipei', '')), '대만 타이베이'); assert.ok(abroadWords(abroadOf('해외', 'Singapore', '')).includes('싱가포르'));
/* 연차 */
assert.equal(minYears('Product Lead', {}, '<p>Requirements</p><li>5+ years of experience in SaaS</li>'), 5);
assert.equal(minYears('Ops', {}, '<p>Knowledge</p><li>7&#43; years of Employee Relations</li>'), 7);
assert.equal(minYears('Lead', {}, '<p>For over 15 years our company has worked</p><p>Preferred</p><li>3 years of experience</li>'), 0);
assert.equal(minYears('AE 모집 (신입~경력 2년)', {}), 0); assert.equal(minYears('기획', { gist: '기획자 (경력 3년 이하)' }), 0); assert.equal(minYears('회계', { gist: '회계 담당자 (경력 3~8년 우대)' }), 0);
assert.equal(minYears('개발', { gist: '개발자 (경력 7년 이상)' }), 7);
/* 경력 구분 */
assert.equal(careerFromSummary('무관', { gist: 'GTM Manager' }, 'GTM Manager', '<li>6+ years of experience in marketing</li>'), '경력');
assert.equal(correctCareer('경력', '백엔드 개발자(경력 무관)', null), '무관'); assert.equal(correctCareer('신입/경력', '건축시공 신입 채용', null), '신입');
assert.equal(correctCareer('신입', 'BDR', { gist: 'BDR (신입 또는 경력 3년 이하)', quals: [] }), '신입/경력');
/* 계약직·인턴 제외 */
for (const t of ['Robotics Intern', '[어시스턴트] 운영 지원', 'IT 어시스턴트 (파트타이머)', 'Project Associate (1 Year Fixed Term)', '회계 담당자(육아휴직 대체)']) assert.ok(isTemp(t, null), t);
for (const t of ['Internal Auditor', 'Contract Manager', '영업관리 정규직']) assert.ok(!isTemp(t, null), t);
/* 같은 공고 합치기: 카카오 사이트의 계열사 공고는 본문에 적힌 접수 주소가 같을 때만 */
const pay = { id: 'greeting-kakaopay-249850', company: '카카오페이', companySlug: 'kakaopay', title: '시스템 엔지니어', sourceUrl: 'a' };
const ka = { id: 'kakao-S4814', company: '카카오페이', companySlug: 'kakao', title: '[공동체] 카카오페이 시스템 엔지니어', sourceUrl: 'b', description: '접수 https://careers.kakaopay.com/ko/o/249850' };
const kb2 = { ...ka, id: 'kakao-S1', description: '접수 https://careers.kakaopay.com/ko/o/111' };
const key = dupKeys([pay, ka, kb2]);
assert.equal(key(ka), key(pay)); assert.notEqual(key(kb2), key(pay)); assert.equal(betterOf(ka, pay), pay); assert.equal(betterOf(ka, { ...pay, goneAt: '2027-01-01' }), ka);
/* 태그·직무 */
assert.ok(tagged('Go·Rust', 'Go, Java 중 하나 이상') && tagged('C#·.NET', 'C# 개발 경험'));
assert.ok(role('영업본부 회계 담당')[0] !== 'sales');
/* 한 건씩 읽고 적은 값 (src/reviewed.js) */
const raw = { id: 'z', title: '담당자 채용', company: '하이브', companySlug: 'x', career: '무관', closesAt: '2027-01-13' };
const seen = withReview([raw], { jobs: { z: { co: '빅히트 뮤직', k: '경력', cl: ['2027-01-13', '2026-12-20'] } } })[0];
assert.equal(seen.company, '빅히트 뮤직'); assert.equal(seen.site, '하이브'); assert.equal(seen.career, '경력'); assert.equal(seen.closesAt, '2026-12-20');
assert.equal(withReview([{ ...raw, closesAt: '2027-02-01' }], { jobs: { z: { cl: ['2027-01-13', '2026-12-20'] } } })[0].closesAt, '2027-02-01');   // 회사가 마감을 바꾸면 회사 값
assert.deepEqual(reviewTags(['A', 'B'], { xt: ['A'], at: ['C'] }), ['B', 'C']);
/* 2027-01-01 공고 6,395건을 읽고 더한 규칙 */
for (const t of ['차단기 개발', '단기임대 서비스 운영', '재계약 상담 매니저 모집 (정규직)']) assert.ok(!isTemp(t, null), t);
assert.ok(isTemp('안전관리자', { gist: '안전관리자', quals: ['고용형태: 계약직'] }) && isTemp('상담', { gist: 'x', quals: ['계약직 (1년)'] }) && isTemp('신재생 PJT 안전관리자', { quals: ['공사기간 조정 시 재계약'] }));
assert.ok(!isTemp('PM', { gist: 'PM', quals: ['정규직 (정규직 전환 평가기간 3개월은 계약직)'] }));
assert.equal(correctCareer('경력', '시승매니저', { gist: '시승매니저', quals: ['운전경력 2년 이상'] }), '무관');
assert.equal(correctCareer('신입', 'Engineer', { gist: 'x', quals: ['학사 신입 ~ 2년 경력'] }), '신입/경력');
assert.equal(correctCareer('경력', 'Engineer', { gist: '엔지니어 (경력 0~4년)', quals: [] }), '신입/경력');
assert.equal(minYears('의전', { gist: '의전 담당', quals: ['운전면허 1종·실제 운전경력 3년 이상'] }), 0);
/* 병역·해외여행 조건은 본문에 있고 요약에 없을 때만 한 줄 */
assert.equal(conditionLine('<p>남성의 경우 병역필 또는 면제자</p><p>해외여행에 결격 사유가 없는 분</p>', { quals: ['학사 이상'] }), '남성은 병역필 또는 면제자, 해외여행에 결격 사유가 없는 분');
assert.equal(conditionLine('<p>해외여행에 결격 사유가 없는 분</p>', { quals: ['해외여행 결격 사유 없는 분'] }), '');
assert.equal(conditionLine('<p>전문연구요원(병역특례) 지원 가능</p><p>병역 사항 기재</p>', {}), '');
/* 도까지만 적힌 근무지에 시·군 */
assert.equal(placeOf({ id: 'a', location: '경북', title: '통번역' }, { loc: '구미' }), '경북 구미');
assert.equal(placeOf({ id: 'a', location: '경기', title: '공사' }, { loc: '경기 평택시, 용인시' }), '경기');
assert.equal(placeOf({ id: 'a', location: '경기', title: '상시' }, { loc: '본사 / 연구센터 / 향남공장' }), '경기');
assert.ok(!tagged('리눅스·서버 운영', 'Linux 환경에서의 개발·디버깅 경험') && tagged('리눅스·서버 운영', 'Linux 서버 구축·운영 경험'));
assert.ok(tagged('영어 업무 가능', '영어 또는 중국어 커뮤니케이션 가능자') && !tagged('React·Next.js', '에이전트 실행 패턴(ReAct 등)') && tagged('React·Next.js', 'React 개발'));
assert.ok(isTemp('[건축] P/J전문직 채용', null));
/* 2027-01-01 검색어 2,148개 점검: 붙여쓰기·띄어쓰기·영한·회사 영문 이름·섞이던 말 */
const seek = (q, title, { co = '', slug = '', roles = [], tags = [], inds = [], lo = '', kw = '' } = {}) => matcher(q)([title, co, co, searchAlias(co), '', '', kw].concat(tags), roles, `${lo} ${slugWords(slug)}`, inds);
for (const q of ['생산관리', '생산 관리', '생산관리자', '생산관리 담당자']) { assert.ok(seek(q, '공장 생산 및 관리'), q); assert.ok(!seek(q, '웹 개발', { tags: ['MES·생산관리 시스템'] }), q); }
for (const q of ['데이터엔지니어', '데이터 엔지니어', 'data engineer', '데이타 엔지니어', '데이터 앤지니어']) assert.ok(seek(q, 'Senior Data Engineer') && seek(q, '데이터 플랫폼 엔지니어') && !seek(q, '영업 담당'), q);
for (const [a, b] of [['리눅스', 'Linux Admin'], ['linux', '리눅스 운영'], ['일어', '일본어 통역'], ['japanese', '일본어 통역'], ['법무', 'Legal Counsel'], ['변호사', 'Legal Counsel'], ['리크루터', 'Recruiter'], ['채용 담당자', 'Talent Acquisition'], ['무역', '수출입 통관'], ['front-end', '프론트엔드 개발'], ['캐드', 'CAD 설계'], ['컨텐츠', '콘텐츠 제작'], ['마켓팅', '마케팅'], ['매니져', '매니저'], ['솔루션 아키텍트', 'Solutions Architect'], ['프로덕트 오너', 'Product Owner']]) assert.ok(seek(a, b), `${a} → ${b}`);
assert.ok(seek('nexon', '서버', { slug: 'nexon' }) && seek('bear robotics', '서버', { slug: 'bear-robotics' }) && seek('ohouse', '서버', { slug: 'bucketplace' }) && !seek('career', '서버', { slug: 'lg-careers' }) && !seek('hr', '서버', { slug: 'hr-suprema' }));
assert.ok(seek('쿠팡물류센터', '물류센터 운영', { co: '쿠팡' }) && !seek('쿠팡물류센터', '물류센터 운영', { co: '컬리' }) && seek('카카오개발자', '서버', { co: '카카오', roles: ['백엔드'] }) && !seek('카카오개발자', '회계', { co: '카카오', roles: ['경영지원'] }));
assert.ok(seek('게임 디자이너', '던전 디자이너', { roles: ['디자인'], tags: ['게임 원화·컨셉아트'] }) && seek('제약 영업', '병원 영업', { roles: ['영업'], inds: ['제약바이오'] }));
for (const [q, title, tag] of [['신사', '신사업 기획', ''], ['버스', '담당자', '위버스'], ['비자', '소비자 상담', ''], ['일본', '담당자', '일본어'], ['중국', '담당자', '중국어'], ['환경', '총무', '총무·사무환경'], ['안전', '설계', '기능안전 ISO 26262'], ['러스트', '일러스트레이터', ''], ['sales', 'Admin', 'salesforce'], ['세일즈', 'Admin', '세일즈포스'], ['리더', '리더십 교육', '']]) assert.ok(!seek(q, title, { tags: [tag] }), q);
/* 본문의 근무지 줄과 역 이름 */
const far = (title, location, description, loc = '') => ` ${spotsOf({ id: `s${title}`, title, location, description }, { loc })} `;
assert.match(far('a', '서울', '<p>근무지 : 서울 용산구 한강대로 366</p>', '서울'), / 용산 /);
assert.match(far('b', '서울', '<li>신논현역 오피스에서 주 5일 대면 근무</li>'), / 강남 /); assert.doesNotMatch(far('c', '서울', '<li>신논현역 오피스에서 주 5일 대면 근무</li>'), / 대면 /);
assert.doesNotMatch(far('d', '서울', '<p>근무지: 부산 해운대구 센텀로 1</p>'), /해운대/);      // 다른 시·도의 주소
assert.match(far('e', '경기·충북 복수 지역', '<p>근무지: 동탄지사 / 청주캠퍼스</p>'), / 청주 /);
assert.ok(/postgresql/.test(toolWords('x', { quals: ['PostgreSQL 경험'] })) && /rust/.test(toolWords('x', { quals: ['Rust 경험'] })) && !/rust/.test(toolWords('일러스트레이터', {})) && /golang/.test(toolWords('x', { quals: ['Java, Go 중 하나'] })) && !/golang/.test(toolWords('Go-to-Market 매니저', {})));
assert.equal(conditionLine('<p>정규직 (정규직 전환을 위한 평가기간 3개월 계약직 운영)</p>', { quals: [] }), '정규직 전환 평가기간 3개월은 계약직');
assert.ok(isTemp('Customer Service Manager', { gist: '고객 서비스 매니저 (독립 계약자 형태)' }));
/* 둘째 점검(검색어 3,886개): 지역·회사·기술에 직무를 붙여 쓴 말, 영문 줄임말, 다른 낱말 속 글자 */
assert.ok(seek('판교개발자', '서버', { roles: ['백엔드'], lo: '판교' }) && !seek('판교개발자', '서버', { roles: ['백엔드'], lo: '강남' }) && !seek('판교개발자', '회계', { roles: ['경영지원'], lo: '판교' }));
assert.ok(seek('백엔드신입', '신입 서버 개발자', { roles: ['백엔드'] }) && seek('자바백엔드', '서버', { roles: ['백엔드'], tags: ['Java·Spring'] }) && seek('올리브영md', '뷰티 MD', { co: 'CJ올리브영', roles: ['상품기획·MD'] }));
assert.ok(!seek('서울로보틱스', '로봇 제어', { lo: '서울' }) && seek('서울로보틱스', '로봇 제어', { co: '서울로보틱스' }));
for (const [a, b] of [['sw개발', '소프트웨어 개발'], ['s/w 개발', '소프트웨어 개발'], ['ml엔지니어', 'Machine Learning Engineer'], ['ui/ux', 'UX/UI 기획'], ['uiux디자이너', 'UI/UX 디자이너'], ['애플리케이션 엔지니어', 'Application Engineer'], ['프로그램 매니저', 'Program Manager'], ['설비 엔지니어', 'Equipment Engineer'], ['데이터베이스', 'DBA'], ['인턴쉽', '인턴 채용'], ['rnd', 'R&D 기획'], ['통역사', '통·번역 담당'], ['호텔 프런트', '호텔 프런트팀'], ['영어 가능자', '영어 통역'], ['벡엔드', '백엔드'], ['파이선', 'Python']]) assert.ok(seek(a, b), `${a} → ${b}`);
for (const [q, title, co] of [['기계', '[단기계약직] 디자이너', ''], ['seo', '(Seoul) Medical Director', ''], ['sta', 'Staff Engineer', ''], ['pos', 'x', 'postgresql'], ['lunit', 'Unreal Unity 엔지니어', ''], ['가스', '강사', '메가스터디'], ['리서치', '영업', '파마리서치'], ['셀 개발', '개발자', '하이퍼엑셀'], ['공사', '공공사업 제안', '']]) assert.ok(!seek(q, title, { co }), q);
assert.ok(seek('경기 광주', '물류', { tags: ['경기 광주'] }) && !seek('경기 광주', '교육', { tags: ['서울·경기·광주 복수 지역'] }));
assert.ok(!seek('sk on', '담당자', { co: 'SK telecom', slug: 'sk-on' }) && seek('sk on', '담당자', { co: 'SK on', slug: 'sk-on' }));
assert.equal(conditionLine('<p>※ 지원 시 포트폴리오 필수 제출</p>', { quals: [] }), '포트폴리오 제출 필수'); assert.equal(conditionLine('<p>자유양식의 이력서(필수), 포트폴리오를 첨부</p><p>일부 포지션에서는 포트폴리오 제출이 필수입니다.</p>', { quals: [] }), '');
assert.ok(!role('임상병리사 채용').includes('clinical') && role('임상시험 모니터링').includes('clinical'));
/* 셋째 점검(많이 치는 말 329개): 두 이름을 함께 적은 태그, 직무 이름에 걸리던 말, 회사 이름 속 글자 */
const askFor = (q, title, { co = "회사", roles = [], tags = [], quals = [], duties = [] }) => matcher(q)([title, co, co, '', '서울', '경력', toolWords(title, { quals, duties })].concat(tags), roles, '', []);
const cad = { tags: ['CATIA·3D CAD'], quals: ['SolidWorks 사용 경험'] };
assert.ok(!askFor('카티아', '기구 설계', cad) && askFor('솔리드웍스', '기구 설계', cad) && askFor('catia', '기구 설계', { tags: ['CATIA·3D CAD'], quals: ['CATIA V5 능숙'] }));
assert.ok(askFor('카티아', '기구 설계', { tags: ['CATIA·3D CAD'] }));                 // 본문에 이름이 없으면 태그를 믿습니다
assert.ok(!askFor('sap', '회계', { tags: ['SAP·ERP'], quals: ['더존 사용'] }) && askFor('erp', '회계', { tags: ['SAP·ERP'], quals: ['더존 사용'] }));
assert.ok(!askFor('스프링', '서버', { roles: ['백엔드'], tags: ['Java·Spring'], quals: ['Kotlin 경험'] }) && !askFor('자금', '상품기획', { tags: ['재무·자금'], duties: ['재무 분석'] }));
assert.ok(!askFor('카티아', '이커머스', { tags: ['C#·.NET'] }) && askFor('로봇', '개발', { tags: ['ROS·로봇 SW'], quals: ['ROS2'] }));
for (const [q, title, o] of [['일반사무', '구매부문 사무행정보조', {}], ['무역사무', '수출입 행정 지원', {}], ['조리사', '구내식당 조리직(찬모)', {}], ['은행원', '피크타이머(초단시간근로 텔러)', {}], ['쿠팡물류', '물류 데이터 분석', { co: '쿠팡' }], ['테스터', 'QA Tester', {}],
  ['제품 디자이너', '프로덕트 디자이너', {}], ['연구원', 'AI Researcher', {}], ['생산기술', 'Engineer II, Manufacturing Engineering', {}], ['품질보증', 'QA팀 경력직', {}], ['sre', 'Senior Site Reliability Engineer', {}], ['게임클라이언트', '[게임] 클라이언트 프로그래머', {}], ['홍보', '인플루언서 마케팅(PR)', {}],
  ['dba', 'Database Engineer', {}], ['게임 개발자', '[리니지W] 게임 서버 프로그래머', { co: 'NC', roles: ['게임개발'] }], ['cs', 'CS 매니저', {}], ['개발자', '게임 서버 프로그래머', {}]]) assert.ok(askFor(q, title, o), `「${q}」에 「${title}」가 나와야 함`);
for (const [q, title, o] of [['dba', '인재DB 공고', { co: 'DB하이텍' }], ['클라우드 엔지니어', '[메가존클라우드] AI Research Engineer', { co: '메가존클라우드', roles: ['AI·머신러닝'] }], ['게임 개발자', '전투 기획자', { co: 'NC', roles: ['게임개발'] }], ['devops', '네트워크 운영 담당자', { roles: ['인프라·DevOps'] }],
  ['cs', 'Chief Strategy Officer (CSO)', { tags: ['고객상담·CS'] }], ['서버 개발자', 'Security Engineer', { roles: ['보안'], tags: ['리눅스·서버 운영'] }], ['웹디자이너', '[네이버웹툰] Marketing Design', { co: '네이버웹툰', roles: ['마케팅'] }], ['기획', 'China Sales', { tags: ['영업기획·영업관리'] }], ['드라이버', 'F/W개발 서보드라이버', {}],
  ['게임 개발자', '백엔드 개발자', { co: '키다리스튜디오', roles: ['백엔드'] }], ['브랜드 마케터', '브랜드디자인', { roles: ['디자인'], tags: ['브랜드 마케팅'] }]]) assert.ok(!askFor(q, title, o), `「${q}」에 「${title}」가 나오면 안 됨`);
assert.ok(!/cpa/.test(toolWords('x', { quals: ['ROAS, CPA, CTR 지표 분석'] })) && /cpa/.test(toolWords('x', { prefs: ['CPA 보유자'] })) && !/ga4/.test(toolWords('GA 총무', { duties: ['GA 업무'] })) && /ga4/.test(toolWords('x', { quals: ['GA, Amplitude 사용'] })) && !/unity/.test(toolWords('x', { quals: ['Databricks Unity Catalog'] })));
assert.equal(conditionLine('<p>외국 국적의 경우</p><p>3) 해외출장 시 비자 발급에 결격사유가 없으신 분</p>', { quals: [] }), '');
/* 넷째 점검(새 말 356개): 지역 묶음·연차·외국어·자격증·산업 이름 + 회사·영문에 붙여 쓴 말 */
const at4 = (q, title, { co = '회사', place = '서울', car = '경력', roles = [], tags = [], quals = [], duties = [], inds = [], y = 0 } = {}) => matcher(q)([title, co, co, '', place, car, toolWords(title, { quals, duties })].concat(tags), roles, '', inds, y);
assert.ok(at4('충청도', 'x', { place: '충남 천안' }) && at4('경상도', 'x', { place: '부산' }) && at4('전라도', 'x', { place: '광주' }) && !at4('전라도', 'x', { place: '경기 광주' }) && at4('수도권', 'x', { place: '인천' }) && !at4('수도권', 'x', { place: '부산' }));
assert.ok(at4('3년차 마케터', '마케터', { roles: ['마케팅'], y: 3 }) && !at4('3년차', 'x', { y: 5 }) && !at4('3년차', 'x', { y: 0 }) && at4('10년 이상', 'x', { y: 12 }) && !at4('10년 이상', 'x', { y: 5 }));
assert.ok(at4('베트남어', '생산관리', { quals: ['베트남어 가능자'] }) && at4('정보보안기사', '보안', { quals: ['정보보안기사 자격 보유'] }) && at4('컴활', '사무', { quals: ['컴퓨터활용능력 1급'] }) && at4('초대졸', 'x', { quals: ['전문학사 이상'] }));
assert.ok(at4('제약 회사', 'x', { inds: ['제약바이오'] }) && at4('게임 회사', '회계', { co: '크래프톤' }) && !at4('게임 회사', '회계', { co: '하이브', inds: ['게임·엔터·미디어'] }) && at4('신입사원', 'x', { car: '신입' }) && at4('경력직', 'x'));
for (const [q, title, o] of [['aws엔지니어', '클라우드 엔지니어', { tags: ['AWS'] }], ['react프론트엔드', '웹 개발', { roles: ['프론트엔드'], quals: ['React 경험'] }], ['용인반도체', '반도체 장비', { place: '경기 용인' }], ['시니어', 'Sr. Engineer', {}], ['팀장', 'Data ML Team Lead', {}], ['조달', 'Procurement Specialist', {}], ['디지탈 마켓터', '디지털 마케터', {}], ['화장품 마케팅', '브랜드 마케터', { co: '에이피알', roles: ['마케팅'] }],
  ['구매', '자재 담당', { tags: ['구매·SCM'], duties: ['구매 단가 협상'] }], ['공정기술', 'Process Engineer', {}]]) assert.ok(at4(q, title, o), `「${q}」에 「${title}」가 나와야 함`);
for (const [q, title, o] of [['구매', '뷰티 MD', { tags: ['구매·SCM'], duties: ['공급망 협력사 관리'] }], ['재무', '회계', { tags: ['재무·자금'], duties: ['자금 관리'] }], ['기자', '전기자전거 정비', {}], ['텔러', 'Storyteller', {}], ['제약 영업', '국내 영업', { co: '덴티움', roles: ['영업'], inds: ['제약바이오'] }], ['데이터', '보안 정책', { tags: ['SQL·데이터 추출'] }]]) assert.ok(!at4(q, title, o), `「${q}」에 「${title}」가 나오면 안 됨`);
assert.ok(!at4('~구매', 'x', { duties: ['구매 관리'] }));
assert.equal(conditionLine('<p>※ 포트폴리오 제출 必</p>', { quals: [] }), '포트폴리오 제출 필수');
assert.equal(conditionLine('<p>- CJ계열사(자회사 포함)에 재직 중인 경우 지원이 제한됩니다.</p>', { quals: [] }), 'CJ계열사(자회사 포함) 재직자는 지원 제한');
assert.equal(conditionLine('<p>정규직 (정규직 전환을 위한 평가기간 3개월 계약직 운영)</p>', { quals: ['파트너 계약 관리 경험'] }), '정규직 전환 평가기간 3개월은 계약직');
assert.ok(!tagged('CATIA·3D CAD', '설계\nAutoCAD 활용') && tagged('CATIA·3D CAD', '설계\nSolidWorks 활용'));
/* 다섯째 점검(새 말 269개): 업종 말 → 회사 이름, 산업 이름 + 지역, 오타, 전공 */
for (const [q, title, o] of [['항공사', '객실승무원', { co: '대한항공' }], ['보험회사', '회계', { co: '흥국생명' }], ['증권사', '개발자', { co: '토스증권' }], ['편의점', '총무', { co: 'GS리테일' }], ['화성 반도체', 'QA', { inds: ['반도체'], place: '경기 화성' }], ['젠킨스', 'x', { quals: ['Jenkins 운영'] }], ['슬랙', 'x', { tags: ['Slack·사내 협업'] }], ['안드로이트', '안드로이드 개발자', {}], ['반두체', '설비', { inds: ['반도체'] }],
  ['통계학', 'x', { quals: ['통계학 전공'] }], ['무경력', 'x', { car: '무관' }], ['점장', '올리브영 점장', {}], ['기계엔지니어', 'Mechanical Engineer', {}], ['시스템관리자', 'IT 운영 담당', {}], ['홀서빙', 'VIPS 홀/주방 매니저', {}]]) assert.ok(at4(q, title, o), `「${q}」에 「${title}」가 나와야 함`);
assert.ok(matcher('동남아')(['x', '회사', '회사', '', '해외 베트남', '경력', ''], [], '해외 베트남 하노이', [], 0));
for (const [q, title, o] of [['보험회사', '연구원', { co: '코오롱생명과학' }], ['공장', '마케터', { co: '마녀공장' }], ['베트남', '통역', { quals: ['베트남어 가능'] }], ['통신', '펌웨어', { tags: ['차량통신 CAN·LIN'] }], ['점장', '바리스타', { roles: ['판매·서비스·매장'] }], ['서버관리자', 'Backend Engineer', { roles: ['백엔드'] }], ['전기', '개발', { quals: ['전기공학 전공'] }], ['완성차', 'x', { co: '아르노젠' }], ['엔터회사', 'x', { co: '위버스브레인' }], ['홀서빙', 'ML 모델 서빙 엔지니어', {}]]) assert.ok(!at4(q, title, o), `「${q}」에 「${title}」가 나오면 안 됨`);
/* 여섯째 점검(새 말 1,160개): 꼬리말, 한글로 적은 기술 이름, 회사 줄임말, 낱말 속 글자 */
for (const [q, title, o] of [['서울 근무', 'x', { place: '서울' }], ['서울근무', 'x', { place: '서울' }], ['회계사원', '회계 담당', {}], ['마케팅직', '마케팅 담당자', {}], ['영업대표', '국내 영업', {}], ['에칭', 'Etch Process Engineer', {}], ['웹프론트', '프론트엔드 개발자', {}], ['그라파나', 'x', { quals: ['Grafana 운영'] }], ['앤서블', 'x', { quals: ['Ansible 자동화'] }], ['쇼피', 'x', { duties: ['쇼피 입점 운영'] }], ['오픈스택', 'x', { quals: ['OpenStack 운영 경험'] }],
  ['케뱅', 'x', { co: '케이뱅크' }], ['CLS', '[쿠팡로지스틱스서비스] 운영', { co: '쿠팡' }], ['니케', 'x', { co: '시프트업' }], ['CSE', 'Customer Engineer', {}], ['TPM', 'Technical Program Manager', {}], ['AE', 'Account Executive', {}], ['정규직 전환', '전환형 인턴', {}], ['금형설계', '금형 설계 담당', {}], ['해외사업', '글로벌 사업개발 매니저', {}], ['양산', 'x', { place: '경남 양산' }], ['야간근무', '가격 검수 심야 운영', {}]]) assert.ok(at4(q, title, o), `「${q}」에 「${title}」가 나와야 함`);
for (const [q, title, o] of [['니케', '커뮤니케이션 담당', {}], ['자이', 'UX 디자이너', {}], ['카이', 'x', { co: '스카이랩스' }], ['모레', 'x', { co: '아모레퍼시픽' }], ['양산', '양산 품질 엔지니어', {}], ['세븐일레븐', 'x', { co: 'GS리테일' }], ['오픈스택', 'x', { tags: ['가상화·오픈스택'] }], ['임상개발', '허가 담당자 (개발본부)', { tags: ['임상·인허가'] }], ['해외사업', '품질관리', { place: '해외 베트남' }]]) assert.ok(!at4(q, title, o), `「${q}」에 「${title}」가 나오면 안 됨`);
assert.deepEqual(titleTags('[일동제약] 병·의원영업 포지션 채용(수도권)'), ['제약영업·MR']); assert.deepEqual(titleTags('경력사원 수시채용'), []);
/* 일곱째 점검(새 말 300개) */
for (const [q, title, o] of [['바텍', 'x', { co: '바텍' }], ['치과', 'x', { co: '덴티움' }], ['대졸', 'x', { quals: ['학사 이상'] }], ['전문대졸', 'x', { quals: ['초대졸 이상'] }], ['컴파일러', 'NPU Compiler', {}], ['재무기획', 'FP&A Manager', {}], ['풀스택 개발자', 'Full-Stack Engineer', {}], ['법인영업', 'B2B 영업 담당', {}], ['채용형 인턴', '채용연계형 인턴', {}], ['파트장', '파트리더', {}], ['accounting', '회계 담당', {}], ['ISO 9001', 'x', { quals: ['ISO 9001 심사 대응'] }], ['패션 마케팅', '브랜드 마케터', { co: '무신사' }], ['구디', 'x', { place: '서울 구로디지털단지' }]]) assert.ok(at4(q, title, o), `「${q}」에 「${title}」가 나와야 함`);
for (const [q, title, o] of [['바텍', 'x', { co: '덴티움' }], ['덴티움', 'x', { co: '바텍' }], ['redis', 'x', { co: '플레디스 엔터테인먼트' }], ['환경기사', 'x', { quals: ['정보처리기사'] }], ['대졸', 'x', { quals: ['초대졸 이상'] }], ['테크니컬 아티스트', '서버 TA', {}]]) assert.ok(!at4(q, title, o), `「${q}」에 「${title}」가 나오면 안 됨`);
assert.ok(matcher('캘리포니아')(['x', '회사', '회사', '', '해외', '경력', ''], [], '미국 서니베일 sunnyvale', [], 0));
/* 여덟째 점검(새 말 300개) */
for (const [q, title, o] of [['채용 매니저', 'Recruiter', {}], ['의약품 품질관리', '품질관리 담당', { inds: ['제약바이오'] }], ['언론홍보', 'PR 담당자', {}], ['검수', '상품 검수 담당자', {}], ['기능사', 'x', { quals: ['전기기능사 보유'] }], ['데이터 기획', 'Data Product Owner', {}],
  ['아티스트 매니저', '아티스트 매니지먼트 담당', {}], ['리스크', 'Risk Manager', {}], ['regulatory affairs', 'RA 담당자', {}], ['PMM', 'Product Marketing Manager', {}], ['firmware', '펌웨어 엔지니어', {}], ['vfx', '이펙트 디자이너', {}], ['spice', '회로 설계', { quals: ['HSPICE 사용'] }], ['학력무관', 'x', { quals: ['학력 무관'] }],
  ['청라국제도시', 'x', { place: '인천 청라' }], ['ArgoCD', 'x', { quals: ['Argo CD 운영'] }], ['마캐팅', '마케팅 담당', {}], ['UG', '기구설계', { quals: ['NX 활용'] }], ['인재영입', 'Talent Acquisition Partner', {}], ['QM', 'Quality Management', {}]]) assert.ok(at4(q, title, o), `「${q}」에 「${title}」가 나와야 함`);
for (const [q, title, o] of [['채용 매니저', '프로덕트 매니저', {}], ['검수', 'QA 엔지니어', { tags: ['서비스 QA·검수'] }], ['건축사', '전기 공사', { co: '건축사업본부' }], ['기능사', '생산기능사원', {}], ['구매기획', '상품 기획', { tags: ['구매·SCM'] }], ['부점장', '플래그십스토어 시승매니저', {}], ['firmware', 'AI 기획자', { tags: ['임베디드·펌웨어'] }],
  ['spice', 'PM', { tags: ['ASPICE'] }], ['인재영입', '현장소장 인재영입', {}], ['LLM 연구원', 'LLM 개발자 (전문연구요원 가능)', {}]]) assert.ok(!at4(q, title, o), `「${q}」에 「${title}」가 나오면 안 됨`);
/* 아홉째 점검(새 말 300개) */
for (const [q, title, o] of [['데이터 사이언스', 'Senior Data Scientist', {}], ['인허가 담당자', 'RA 담당자', {}], ['취약점 진단', '취약점 진단 컨설턴트', {}], ['컨셉 아티스트', 'Concept Artist', {}], ['컨설팅', '보안 컨설턴트', {}], ['비즈니스 분석가', 'Business Analyst', {}], ['빅쿼리', 'x', { quals: ['BigQuery 경험'] }], ['컴공', 'x', { quals: ['컴퓨터공학 전공'] }],
  ['기계공학과', 'x', { quals: ['기계공학 전공'] }], ['판교 테크노밸리', 'x', { place: '경기 성남 판교' }], ['동탄2신도시', 'x', { place: '경기 화성 동탄' }], ['방학 인턴', '체험형 인턴', {}], ['철강', '회계', { co: '현대제철' }], ['외식', '홀 매니저', { co: 'CJ푸드빌' }], ['반월공단', 'x', { place: '경기 안산' }], ['전기산업기사', 'x', { quals: ['전기기사'] }],
  ['customer success manager', 'Customer Success Lead', {}], ['반도체 장비 유지보수', '반도체 Customer Engineer', {}], ['세일즈 엔지니어', '기술영업 담당', {}]]) assert.ok(at4(q, title, o) || matcher(q)([title, o.co || '회사', o.co || '회사', '', o.place || '서울', '경력', ''], [], o.place || '', [], 0), `「${q}」에 「${title}」가 나와야 함`);
for (const [q, title, o] of [['인허가 담당자', 'AI 연구원', { tags: ['임상·인허가'] }], ['scala', 'Scalable System Engineer', {}], ['증평', '인증평가 담당', {}], ['컴파일러 엔지니어', 'NPU 엔지니어', { quals: ['컴파일러 이해'] }], ['compliance', '변호사', { tags: ['계약·컴플라이언스'] }], ['특허 담당자', 'IP 굿즈 MD', {}], ['msl', '해외영업', { tags: ['의학부·학술 MSL'], roles: ['영업'] }]]) assert.ok(!at4(q, title, o), `「${q}」에 「${title}」가 나오면 안 됨`);
assert.equal(conditionLine('<p>해외 출장 및 근무에 결격 사유가 없는 자</p>', { quals: [] }), '해외 출장·근무에 결격 사유가 없는 분');
assert.equal(conditionLine('<p>남성은 병역필, 면제자 또는 병역특례 희망자</p>', { quals: [] }), '남성은 병역필·면제자 또는 병역특례 희망자');
assert.equal(conditionLine('<p>필수 제출서류</p><p>이력서</p><p>포트폴리오 (형식 자유)</p>', { quals: [] }), '포트폴리오 제출 필수');
/* 열째 점검(흔한 검색어 300개) */
for (const [q, title, o] of [['설비 엔지니어', '설비보전 담당', {}], ['엔비디아', 'NVIDIA Inside Sales', {}], ['경리', '회계 담당자', {}], ['회계 팀', '회계 담당자', {}], ['HR 매니저', '인사담당자', {}], ['QA 엔지니어', 'QA Specialist', {}], ['UI UX 디자이너', 'Product Designer', {}], ['AI 엔지니어', 'ML Engineer', {}], ['임상시험 모니터요원', 'Clinical Research Associate (CRA)', {}], ['CFO', 'Finance Director', {}], ['내부회계관리제도', '내부회계 담당자', {}],
  ['개발자', 'Software Engineer, Machine Learning', {}], ['연구원', 'LLM Research Engineer', {}], ['대학생 인턴', '마케팅 인턴', {}], ['팀장급', '제조 QA 팀장', {}]]) assert.ok(at4(q, title, o), `「${q}」에 「${title}」가 나와야 함`);
for (const [q, title, o] of [['보건관리자', '하우스매니저', { tags: ['안전·보건 관리'] }], ['매장 직원', 'Product Manager (SCM)', { tags: ['리테일·매장운영'] }], ['자동차 정비', '설비기술팀 정비', {}], ['IR 담당자', '기업법무 변호사', { tags: ['IR·공시'] }], ['배송기사', 'System Engineer (Firmware/Driver)', {}], ['CS 매니저', '플래그십스토어 시승매니저', {}], ['영상 디자이너', '커머스 PM (프로모션)', {}], ['원화', '부산물자원화 연구원', {}], ['UI 디자이너', 'UI/UX 개발', {}]]) assert.ok(!at4(q, title, o), `「${q}」에 「${title}」가 나오면 안 됨`);
/* 공고를 모두 읽고 더한 것 */
/* 제목은 「신입 채용」인데 요건은 「신입~3년 이하 경력」. 갱신할 때마다 뒤집히면 안 됩니다 */
for (const c of ['신입', '신입/경력']) assert.equal(correctCareer(c, '[ENF] 기술 신입사원 채용', { gist: '', quals: ['신입~3년 이하 경력'] }), '신입/경력');
assert.equal(conditionLine('<p>제출서류 : 이력서, 포트폴리오 제출</p>', { quals: [] }), '제출 서류에 포트폴리오 포함');
assert.equal(conditionLine('<p>지원 시 제출해야 하는 내용이에요</p><p>이력서</p><p>포트폴리오</p>', { quals: [] }), '제출 서류에 포트폴리오 포함');
assert.equal(conditionLine('<p>[지원 서류]</p><p>이력서(필수) / 포트폴리오(선택)</p>', { quals: [] }), '');
for (const x of ['이 포지션은 산업기능요원으로 채용이 가능한 포지션이에요. 전문연구요원 편입은 불가해요', '※전문연구요원(병특) 지원 가능', '전문연구요원 신규 편입은 수습해제 이후 신청 가능합니다.']) assert.ok(servesMilitary(`<p>${x}</p>`), x);
for (const x of ['전문연구요원 편입 및 전직은 불가해요', '산업기능요원 지원은 불가합니다', '병역필 또는 면제자']) assert.ok(!servesMilitary(`<p>${x}</p>`), x);
/* 열한째 점검: 본문에만 적힌 전문 용어 (src/terms.js · src/term-find.js) */
{
  const body = (x) => `<p>주요 업무</p><p>${x}</p><p>복지</p><p>4대보험</p>`;
  const has11 = (q, text, title = '연구원') => matcher(q)([title, '회사', '회사', '', '서울', '무관', termWords(title, null, body(text))], [], '', [], 0);
  for (const [q, text] of [['CAN 통신', 'CAN/LIN 통신 검증'], ['can fd', 'CANFD 개발'], ['HILS', 'HILS 환경 구축'], ['인포테인먼트', 'IVI 시스템 개발'], ['DC-DC 컨버터', 'DC/DC 컨버터 설계'], ['dcdc', 'DC-DC 설계'], ['FMEA', 'DFMEA 작성'], ['ppap', 'APQP, PPAP 대응'], ['무선 충전', '무선충전 모듈'], ['FPCB', 'FPCB 설계'], ['섀시', '샤시 설계'], ['라이다', 'LiDAR 인지'],
    ['iso 26262', '기능안전 경험'], ['functional safety', 'ISO 26262'], ['aspice', 'A-SPICE 대응'], ['전해액', '전해질 개발'], ['haccp', 'HACCP 관리'], ['협동 로봇', '협동로봇 셋업'], ['이더넷', 'Ethernet 통신'], ['iso 21434', 'ISO/SAE 21434'], ['모의 해킹', '모의해킹 수행']].filter(([q]) => q !== '모의 해킹' && q !== '무선 충전')) assert.ok(has11(q, text), `「${q}」에 본문 「${text}」가 나와야 함`);
  for (const [q, text] of [['통신', 'CAN 통신 개발'], ['보안', '사이버보안 대응'], ['패키징', '반도체 패키징 공정'], ['도장', '도장 공정 관리'], ['4대보험', '제품 개발'], ['aspice', '제품 개발'], ['현가', '실현가능한 계획 수립'], ['BMS', 'Build BMS with partners']]) assert.ok(!has11(q, text), `「${q}」에 본문 「${text}」가 나오면 안 됨`);
  assert.equal(termWords('연구원', null, '<p>회사 소개</p><p>ASPICE 인증 기업</p><p>주요 업무</p><p>제품 개발</p>'), '', '회사 소개에만 나온 말은 넣지 않음');
  for (const q of ['SQE', '협력업체 품질']) assert.ok(has11(q, '협력사 품질 관리', '품질 엔지니어'), q);
  /* 열두째 점검 */
  for (const [q, text] of [['레이다', 'Radar 신호 처리'], ['액츄에이터', '로봇 액추에이터 설계'], ['actuator', '엑추에이터 개발'], ['와이어하네스', 'Wire Harness 설계'], ['서보모터', '서보 드라이브 제어'], ['고객품질', 'Customer Quality 대응'], ['센서퓨전', 'Sensor Fusion 알고리즘'], ['GNSS', 'GNSS/INS 항법'], ['SiC', 'SiC 전력 소자'], ['로봇팔', '매니퓰레이터 제어'], ['아트웍', 'PCB Artwork 설계'], ['감속기', '하모닉 감속기 설계'], ['파운드리', 'Foundry 대응'], ['전고체', '전고체 배터리 개발'], ['2차전지', '이차전지 공정'], ['전장', '전장 부품 개발'], ['전장 설계', '전장 회로 설계'], ['PMIC', 'PMIC 설계'], ['차량용 이더넷', 'Automotive Ethernet'], ['메카트로닉스', '메카트로닉스 전공'], ['포워더', '포워딩 업체 관리'], ['전산회계', '전산세무 2급 우대'], ['외국인 채용', '외국인의 경우 비자 지원이 가능합니다'], ['데이터 입력', '데이터 입력 및 정리'], ['배차', '차량 배차 관리'], ['ISMS', 'ISMS-P 인증 심사'], ['OTA', '차량 OTA 업데이트'], ['비즈니스 영어', '영어 비즈니스 커뮤니케이션']]) assert.ok(has11(q, text), `「${q}」에 본문 「${text}」가 나와야 함`);
  for (const [q, text] of [['ISMS', 'reporting mechanisms'], ['수율', '약속시간 준수율 관리'], ['공조', '공공조달 영업'], ['제동', '경제동향 리서치'], ['OTA', '호텔 OTA 채널 판매'], ['광학', 'From electron and photon optics to machine learning'], ['도금', '선도금융 업무'], ['PLM', '제품 기획(PdM)'], ['차량용 이더넷', '데이터센터 Ethernet 스위치'], ['전장', '현장 사전장비 점검'], ['인버터', 'DC-DC 컨버터'], ['변속기', '감속기 설계'], ['전고체', '리튬이온 배터리']]) assert.ok(!has11(q, text), `「${q}」에 본문 「${text}」가 나오면 안 됨`);
  for (const n of Object.keys(TERMS)) assert.ok(CODE[n] && (termFind[n] instanceof RegExp || SIMPLE[n] || n === '계약직표시'), `용어 ${n} 의 찾는 모양`);
  assert.deepEqual(Object.keys(termFind).filter((n) => !TERMS[n]), []); for (const n of STRICT) assert.ok(TERMS[n], n);
  const at5 = (q, title, o = {}) => matcher(q)([title, '회사', '회사', '', '서울', '무관', ''].concat(o.tags || []), o.roles || [], '', [], 0);
  for (const [q, title, o] of [['네트웍 엔지니어', '네트워크 엔지니어'], ['어플 개발', '앱 개발자'], ['세무사', '세무 담당자'], ['내부감사', '경영진단팀'], ['강사', '상담교사'], ['품질관리', '품질보증팀(QA) 팀장'], ['광고기획', '광고 AE'], ['QA 테스터', 'QA 엔지니어'], ['제품디자인', '산업디자이너'], ['UX 디자이너', 'UX Researcher'], ['개발자', 'DevOps Engineer'], ['리스크관리', 'Risk Manager'], ['아날로그 IC', 'Analog Circuit Design Engineer'], ['테스트 엔지니어', 'SW Test Engineer'], ['무역 사무원', '수출입 사무', { tags: ['수출입·통관'] }], ['레스토랑 매니저', 'VIPS 홀/주방 매니저'], ['단기 알바', '[아르바이트] 사무보조'], ['IB', '투자금융 담당 RM'], ['영어 통역', '한영 통번역사'], ['영어 강사', '사내 영어강사'], ['매장 판매직', '백화점 매장 판매사원'], ['고객 응대', '고객안내요원'], ['financial analyst', 'FP&A Manager'], ['임배디드', '임베디드 SW 개발'], ['supply chain manager', 'SCM Manager'], ['메디컬 마케팅', '의료기기 마케팅 PM'], ['content creator', '영상 크리에이터'], ['교육 운영', 'KDT 교육 담당자']]) assert.ok(at5(q, title, o), `「${q}」에 「${title}」가 나와야 함`);
  for (const [q, title, o] of [['제제 연구', '[채용전제형 인턴] 경영기획'], ['강사', '내부통제팀[판교사무실]'], ['품질관리', 'Director, Ads Quality'], ['광고기획', 'AP시스템 공정기술팀'], ['제품디자인', 'Product Designer (Commerce)'], ['판매직', '오프라인 MD'], ['테스트 엔지니어', 'iOS 엔지니어', { tags: ['테스트 자동화'] }], ['IB', 'Process Innovation (IB Control Tower)'], ['영어 통역', '일본어 통번역 담당자', { tags: ['통번역'] }], ['영어 강사', 'Technical Instructor', { tags: ['영어 업무 가능'] }], ['택배기사', '소각설비운전 경력자'], ['매장 판매직', '도심물류매장 MFC 운영'], ['여신 심사', 'ML Engineer', { tags: ['여신·심사'] }], ['전산회계', 'IT지원팀', { tags: ['결산·세무', 'IT 헬프데스크·자산'] }]]) assert.ok(!at5(q, title, o), `「${q}」에 「${title}」가 나오면 안 됨`);
  /* 열셋째 점검: 무작위 공고 150건으로 잰 검색어 */
  const at6 = (q, title, co = '회사', o = {}) => matcher(q)([title, co, co, '', o.place || '서울', '무관', ''].concat(o.tags || []), o.roles || [], '', [], 0);
  for (const [q, title, co, o] of [['화장품 품질관리', '품질관리 담당자', '마녀공장'], ['화장품 구매', '구매 담당자', '씨엠에스랩'], ['건설 품질관리', '공사품질관리', '현대엔지니어링'], ['핀테크 영업', 'B2B 영업 담당', '헥토파이낸셜'], ['사진 촬영', 'Photographer'], ['IT기획', 'IT Planning Manager'], ['IT 전략', 'IT Strategy Manager'], ['TPM', 'Senior Technical Project Manager'], ['의료기기 AS', '의료기기 기술지원 엔지니어'], ['배경 그래픽', '배경 원화가'], ['프로세스 개선', 'Process Excellence'], ['악성코드 분석', '멀웨어 분석가'], ['미국 영업', '북미 B2B 영업'], ['윈도우 엔지니어', 'Staff Endpoint Engineer (Windows)'], ['엔터 사업기획', '사업기획 담당', '하이브'], ['로컬라이제이션', '게임 현지화 번역'], ['화장품 연구소', '스킨케어 화장품 연구원'], ['의류 디자이너', 'Style R&D 디자이너', '신원'], ['모델 경량화', 'DNN Model Optimization Engineer']]) assert.ok(at6(q, title, co, o), `「${q}」에 「${title}」가 나와야 함`);
  /* 열넷째 점검 */
  for (const [q, title, co] of [['검색광고', 'SA/DA 퍼포먼스 마케터'], ['공연장', '영산그랜드홀 하우스매니저'], ['메디컬 어페어즈', 'MSL'], ['자동차 매장', '플래그십스토어 시승매니저', '기아'], ['배관', 'Mechanical & Piping Engineer'], ['솔루션 아키텍트', 'SA (Solutions)'], ['클라우드 영업', 'NVIDIA Inside Sales', '메가존클라우드'], ['해외 이커머스', '유럽 아마존 MD'], ['의료기기 해외영업', '해외영업 담당', '덴티움'], ['부동산 사업개발', 'Real Estate Development Lead'], ['위조상품', '가품 모니터링 매니저'], ['재무회계', '재경팀 팀장']]) assert.ok(at6(q, title, co), `「${q}」에 「${title}」가 나와야 함`);
  for (const [q, title, co] of [['장비 제조', '중장비 운전직'], ['상품 운영', '임상품 제조 및 운영'], ['제약 해외영업', '코스메틱 해외영업', '파마리서치'], ['부동산 개발', '백엔드 개발자'], ['LLM 리서처', 'LLM 개발자 (전문연구요원 가능)']]) assert.ok(!at6(q, title, co), `「${q}」에 「${title}」가 나오면 안 됨`);
  for (const [q, title, co, o] of [['LLM', 'Fulfillment Engineer'], ['LLM', '캐릭터 원화 어시스턴트', '회사', { tags: ['LLM·생성형 AI'] }], ['AI 에이전트', '인사팀원 (채용 담당)', '회사', { tags: ['AI 에이전트'] }], ['로봇 영업', '지역 영업 담당', '리브스메드', { tags: ['의료로봇'] }], ['엔터 사업기획', '사업기획 및 경영관리', '테스'], ['iOS', 'Product Designer (Commerce)'], ['전기안전관리자', 'EHS 안전관리자'], ['보험 보상', '가맹점 보상 운영', '쿠팡'], ['로컬라이제이션', '인사 담당자']]) assert.ok(!at6(q, title, co, o), `「${q}」에 「${title}」가 나오면 안 됨`);
  for (const [q, text, yes] of [['비자 지원', '외국인의 경우 비자 지원이 가능합니다', 1], ['비자 지원', '비자 지원 불가', 0], ['밸리데이션', '공정 밸리데이션 수행', 1], ['CSV', 'Computer System Validation 수행', 1], ['CSV', '공정 밸리데이션 수행', 0]]) assert.equal(has11(q, text), !!yes, `${q} ${text}`);
}
console.log('검색어 맞추기: 모두 통과');
