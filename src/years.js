/*
 * 조건 검색용 값 두 가지 (2026-12-27 대표님 승인 「조건 검색」)
 * ------------------------------------------------------------
 * minYears  회사가 요구하는 최소 연차. 제목 → 요약 한 줄 → 자격 요건 순으로 「5년 이상」·
 *           「3~7년」을 찾습니다. 못 찾으면 0 이고, 화면은 「연차 미표기」로 다룹니다.
 *           2026-12-27 기준 경력 공고 4,891건 중 78%에서 읽힙니다.
 * isTemp    계약직·인턴·파견 공고인가. 채용 시스템이 고용형태를 주지 않는 곳이 많아
 *           제목과 요약 한 줄에 적힌 말로 봅니다. 안 적은 공고는 알 수 없습니다.
 */
const YEARS = /(?<!\d)(\d{1,2})\s*년?\s*(?:~|-|–)\s*(\d{1,2})\s*년|(?<!\d)(\d{1,2})\s*년\s*(?:차)?\s*(?:이상|내외|\+)/g;

export function minYears(title, s) {
  const texts = [title, (s || {}).gist, ...((s || {}).quals || [])];
  for (const t of texts) {
    for (const m of String(t || '').matchAll(YEARS)) {
      const lo = Number(m[1] || m[3]);
      if (lo > 0 && lo <= 20 && (!m[2] || (Number(m[2]) > lo && Number(m[2]) <= 30))) return lo;
    }
  }
  return 0;
}

const TEMP = /계약직|인턴|기간제|파견|체험형/;
export const isTemp = (title, s) => TEMP.test(String(title || '').replace(/정규직\s*전환|단기간/g, '')) || /단기|아르바이트/.test(title || '')
  || /계약직|인턴|기간제|파견직/.test((s || {}).gist || '');
