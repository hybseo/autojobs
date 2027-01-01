/*
 * 같은 공고가 두 번 들어온 것 찾기. src/lib.js · scripts/build_redirects.mjs · scripts/notify_delta.mjs 가 같이 씁니다.
 * ------------------------------------------------------------
 * 1) 회사·제목·원문 주소가 모두 같은 공고 (2026-12-16)
 *    원문 주소가 다르면 회사가 따로 올린 공고이므로(토스 「HR Coordinator」 2건 등) 그대로 둡니다.
 * 2) 카카오 채용 사이트의 「[공동체] 카카오페이 …」·「[공동체] 카카오모빌리티 …」 (2027-01-01 전체 검수)
 *    카카오가 계열사 공고를 대신 걸어 둔 것이라, 본문의 접수 방법에 그 회사 채용 사이트의 공고 주소가
 *    적혀 있습니다. 그 주소의 공고를 우리가 이미 담고 있으면 같은 공고입니다. 제목이 비슷한지는 보지 않습니다.
 *    회사 채용 사이트 쪽을 남깁니다(본문이 더 길고 근무지가 있습니다).
 */
const LINK = /(?:greetinghr\.com|careers\.kakao(?:pay|mobility)\.com)\/(?:[a-z]{2}\/)?o\/(\d+)/;
const plain = (j) => `${j.companySlug}|${String(j.title || '').replace(/\s+/g, ' ').trim()}|${j.sourceUrl || j.id}`;
const isShared = (j) => /^kakao-/.test(j.id) && /^\s*\[공동체\]/.test(j.title || '');

/* 공고 목록 전체 → 공고 하나의 열쇠를 주는 함수. 열쇠가 같으면 같은 공고입니다. */
export function dupKeys(jobs) {
  const own = new Map();
  for (const j of jobs) { const m = /^greeting-kakao[a-z]+-(\d+)$/.exec(j.id || ''); if (m) own.set(m[1], j); }
  return (j) => {
    if (isShared(j)) {
      const m = LINK.exec(j.description || '');
      const real = m && own.get(m[1]);
      if (real && real.company === j.company) return plain(real);
    }
    return plain(j);
  };
}

/* 남길 쪽: ① 아직 회사 채용 페이지에 있는 것 ② 회사 채용 사이트의 것 ③ 요약이 있는 것 ④ 먼저 본 것 */
export function betterOf(a, b, hasSummary = () => false) {
  const rank = (j) => [j.goneAt ? 1 : 0, isShared(j) ? 1 : 0, hasSummary(j) ? 0 : 1, j.firstSeenAt || '9999', j.id.length, j.id];
  const x = rank(a); const y = rank(b);
  for (let i = 0; i < x.length; i += 1) if (x[i] !== y[i]) return x[i] < y[i] ? a : b;
  return a;
}
