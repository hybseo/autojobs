/* 검색어 맞추기(src/search.js) 확인. node scripts/test_search.mjs */
import assert from 'node:assert/strict';
import { matcher, searchAlias } from '../src/search.js';
import { placeLabel, placeWords, placeFromTitle, placeOf, regionOf, regionsOf } from '../src/place.js';
import { PLACE_FIXED } from '../src/place-fixed.js';
import { rolesOf } from '../src/roles.js';
import { TAGS, tagHit } from '../src/tags.js';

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
console.log('검색어 맞추기: 모두 통과');
