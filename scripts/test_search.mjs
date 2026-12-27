/* 검색어 맞추기(src/search.js) 확인. node scripts/test_search.mjs */
import assert from 'node:assert/strict';
import { matcher, searchAlias } from '../src/search.js';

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
for (const q of ['', '  ', '(', '[', '.*', '\\', '__proto__', 'constructor', '<b>', '%', 'c++']) assert.equal(typeof hit(q, 'be'), 'boolean');
assert.ok(hit('', 'be')); assert.equal(searchAlias('SK telecom').includes('SK텔레콤'), true);
console.log('검색어 맞추기: 모두 통과');
