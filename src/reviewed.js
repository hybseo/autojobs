/*
 * 사람처럼 본문을 읽고 확인한 값 (2027-01-01 대표님 「완벽하게 검수해」)
 * =====================================================================
 * 직무·기술 태그·연차·근무지는 규칙(src/roles.js · tags.js · years.js · place.js)이 제목과 요약의 낱말을 보고
 * 정합니다. 낱말만으로는 「협업 부서」와 「맡는 일」을 가를 수 없어, 진행중 공고 6,395건을 한 건씩 본문과
 * 대조해 읽고 규칙과 다른 것만 src/data/reviewed.json 에 적었습니다. 적힌 값이 규칙보다 먼저입니다.
 *
 *   co 회사(그룹 채용 사이트에서 실제로 뽑는 계열사)  r 직무  k 경력  y 최소 연차  tp 계약직·인턴(1·0)
 *   l 근무지(지역 필터용)  lt 근무지(화면·해외 나라 읽기용)  xt 뺄 태그  at 넣을 태그
 *   cl 마감일 [수집한 값, 본문에 적힌 값] — 회사가 마감일을 바꾸면 쓰지 않습니다
 *   h 확인할 때의 제목 지문
 *
 * 회사가 본문이나 제목을 고치면 scripts/stale_summaries.py 가 그 공고의 줄을 지웁니다(회사 이름만 남김).
 * 그러면 다시 규칙으로 정하고, 요약도 새로 만듭니다. 공고가 내려가면 줄도 사라집니다.
 * 근무지는 대표님이 정한 src/place-fixed.js 가 이것보다 먼저입니다.
 *
 * 이 파일은 데이터를 직접 부르지 않습니다. 화면 묶음(브라우저로 가는 코드)에 데이터가 섞이지 않게 하려는 것입니다.
 */
import { affiliateOf } from './affiliates.js';

export const withReview = (jobs, doc) => {
  const R = (doc && doc.jobs) || {};
  return jobs.map((j) => {
    const v = R[j.id];
    const co = (v && v.co) || affiliateOf(j);   // 제목에 적힌 계열사 (src/affiliates.js)
    if (!v && !co) return j;
    const out = { ...j };
    if (co && co !== j.company) { out.company = co; out.site = j.company; }   // site 채용 사이트의 회사 이름
    if (!v) return out;
    out.rv = v;
    if (v.k) out.career = v.k;
    if (v.cl && v.cl[0] === (j.closesAt || '')) [, out.closesAt] = v.cl;
    return out;
  });
};

/* 규칙이 뽑은 태그에서 뺄 것을 빼고 넣을 것을 넣습니다 */
export const reviewTags = (names, v) => {
  if (!v) return names;
  const out = names.filter((t) => !(v.xt || []).includes(t));
  for (const t of v.at || []) if (!out.includes(t)) out.push(t);
  return out;
};
