/*
 * 회원 수 통계를 가져와 읽기 쉽게 출력합니다. (.github/workflows/member-stats.yml 이 실행)
 * 서버의 /api/internal/stats 를 비밀키로 부르며, 이름·별명 없이 숫자만 옵니다.
 *   NOTIFY_URL     예) https://searchjob.co.kr
 *   NOTIFY_SECRET  클라우드플레어의 NOTIFY_SECRET 과 같은 값
 */
const URL_BASE = (process.env.NOTIFY_URL || '').replace(/\/$/, '');
const SECRET = process.env.NOTIFY_SECRET || '';
if (!URL_BASE || !SECRET) { console.log('NOTIFY_URL / NOTIFY_SECRET 이 없습니다.'); process.exit(1); }

const r = await fetch(`${URL_BASE}/api/internal/stats`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json',
    'User-Agent': 'searchjob-notify/1.0 (+https://searchjob.co.kr)', Accept: 'application/json',
  },
  body: '{}',
});
const text = await r.text();
if (!r.ok) {
  console.log(`실패 ${r.status} (cf-ray ${r.headers.get('cf-ray') || '-'}) ${text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300)}`);
  process.exit(1);
}
const s = JSON.parse(text);
const P = { kakao: '카카오', naver: '네이버', google: '구글' };
console.log('── 서치잡 회원 통계 ──');
console.log(`가입한 회원(약관 동의 완료): ${s.members}명`);
console.log('  로그인한 곳별: ' + (Object.entries(s.byProvider).map(([k, v]) => `${P[k] || k} ${v}명`).join(' · ') || '없음'));
console.log(`오늘 가입: ${s.signedUpToday}명 · 최근 7일 가입: ${s.signedUpLast7Days}명 · 최근 7일 접속: ${s.loggedInLast7Days}명`);
console.log(`동의 전 임시 기록: ${s.pendingConsent}건 (하루 지나면 자동 삭제)`);
console.log(`알림 켠 회원: ${s.pushUsers}명 (기기 ${s.pushDevices}대)`);
console.log(`기능을 쓰는 회원 — 팔로우 ${s.usersUsing.follow}명 · 찜 ${s.usersUsing.bookmark}명 · 검색 알림 ${s.usersUsing.savedSearch}명 · 내 키워드 ${s.usersUsing.keyword}명 (지역·경력 조건 ${s.usersUsing.prefs ?? 0}명)`);
const cr = s.companyRequests;
if (cr) {
  console.log(`기업 등록 요청: 최근 24시간 ${cr.last24h}건 · 누적 ${cr.total}건`);
  for (const r of cr.recent || []) {
    const d = new Date((r.at + 9 * 3600) * 1000).toISOString().slice(5, 16).replace('T', ' ');
    console.log(`  · ${d} ${r.company} — ${r.url}`);
  }
}
const lv = s.level;
if (lv) console.log(`레벨 진단: 저장 동의 회원 ${lv.members}명 · 최근 24시간 진단 ${lv.runs24h}회 (전체 ${lv.runsTotal}회) · 결과 메일 등록 ${lv.emails}명 · 24시간 발송 ${lv.mails24h}통`);
if (lv && Array.isArray(lv.byLevel)) console.log(`  레벨 분포(회원별 최근 진단): ${lv.byLevel.length ? lv.byLevel.map(([l, n]) => `레벨 ${l} ${n}명`).join(' · ') : '아직 없음'}`);
// 2026-12-01 로그인 단계별 걸린 시간 (동의 화면까지 1분 걸림 점검)
if (Array.isArray(s.loginTimings)) {
  const P2 = { kakao: '카카오', naver: '네이버', google: '구글' };
  const sec = (ms) => (ms == null ? '-' : `${(ms / 1000).toFixed(1)}초`);
  console.log(`로그인 시간 기록(최근 7일 ${s.loginTimings.length}건, 최신순):`);
  for (const r of s.loginTimings.slice(0, 15)) {
    const d = new Date((r.at + 9 * 3600) * 1000).toISOString().slice(5, 16).replace('T', ' ');
    console.log(`  · ${d} ${P2[r.provider] || r.provider} ${r.newUser ? '신규' : '기존'} ${r.outcome} — 업체화면 ${sec(r.atProvider)} · 토큰 ${sec(r.token)} · 프로필 ${sec(r.profile)} · 저장 ${sec(r.db)} · 서버 전체 ${sec(r.total)}`);
  }
}
if (Array.isArray(s.providerPing)) console.log('로그인 업체 연결 점검(서치잡 서버에서): ' + s.providerPing.map((x) => `${x.name} ${x.status} ${x.ms}ms`).join(' · '));
// 2026-12-26 공고별 조회·원문 이동 횟수
if (s.hits) {
  const H = s.hits;
  console.log(`공고 조회·원문 이동(최근 7일, ${H.from}부터):`);
  for (const d of H.days) console.log(`  · ${d.day} 조회 ${d.v} · 원문 이동 ${d.c} (공고 ${d.jobs}건)`);
  if (H.companies.length) console.log('  회사별: ' + H.companies.map((x) => `${x.slug} ${x.v}/${x.c}`).join(' · ') + '  (조회/원문 이동)');
  if (H.jobs.length) console.log('  공고별: ' + H.jobs.map((x) => `${x.id} ${x.v}/${x.c}`).join(' · '));
}
const er = s.errorReports;
if (er) console.log(`오류 신고: 최근 24시간 버튼 ${er.manual24h}건 · 자동 기록 ${er.auto24h}건 · 보관 중 ${er.total}건 (내용은 「오류 신고」 작업으로 확인)`);
console.log(`저장된 항목 — 팔로우 ${s.rows.follows} · 찜 ${s.rows.bookmarks} · 검색 ${s.rows.savedSearches} · 키워드 ${s.rows.keywords} · 새 소식 ${s.rows.alerts}`);
