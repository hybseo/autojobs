/*
 * 회원 기능 데이터베이스 (Cloudflare D1)
 * =====================================================================
 * 표를 사람이 따로 만들 필요가 없습니다. 이 파일의 문장이 처음 요청이 올 때
 * 한 번 실행되어 없는 표만 만듭니다(CREATE TABLE IF NOT EXISTS).
 * 이미 있으면 아무 일도 하지 않으므로 몇 번을 돌려도 안전합니다.
 *
 * 받는 정보는 일부러 최소로 했습니다.
 *   - 로그인한 곳(카카오·네이버·구글)과 그곳이 준 회원 번호, 별명
 *   - 이메일·전화번호·실명은 받지 않습니다
 *   - 팔로우한 기업, 찜한 공고, 저장한 검색, 알림 받을 브라우저 주소
 * 개인정보처리방침(src/pages/privacy.astro)은 이 표 구성과 맞춰 적었습니다.
 * 표에 항목을 더하면 방침 글도 같이 고쳐야 합니다.
 */
export const SCHEMA = [
  // 2026-12-01 로그인 단계별 걸린 시간 (대표님 지시: 동의 화면까지 1분 걸림 점검).
  // 회원번호·별명·IP 는 넣지 않습니다. 어느 업체로, 어느 단계에서, 몇 ms 걸렸는지만.
  // 7일 지나면 회원 통계(stats) 때 지웁니다.
  `CREATE TABLE IF NOT EXISTS login_timings (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     at INTEGER NOT NULL,
     provider TEXT NOT NULL,
     outcome TEXT NOT NULL,
     at_provider_ms INTEGER,
     token_ms INTEGER,
     profile_ms INTEGER,
     db_ms INTEGER,
     total_ms INTEGER,
     new_user INTEGER
   )`,
  `CREATE TABLE IF NOT EXISTS users (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     provider TEXT NOT NULL,
     provider_uid TEXT NOT NULL,
     nickname TEXT,
     created_at INTEGER NOT NULL,
     last_login_at INTEGER NOT NULL,
     consent_at INTEGER,
     UNIQUE (provider, provider_uid)
   )`,
  // 로그인 상태. 쿠키에는 무작위 값만 있고, 여기에는 그 값의 해시만 둡니다.
  `CREATE TABLE IF NOT EXISTS sessions (
     token_hash TEXT PRIMARY KEY,
     user_id INTEGER NOT NULL,
     created_at INTEGER NOT NULL,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id)`,
  `CREATE TABLE IF NOT EXISTS follows (
     user_id INTEGER NOT NULL,
     company_slug TEXT NOT NULL,
     name TEXT,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (user_id, company_slug)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_follows_slug ON follows (company_slug)`,
  `CREATE TABLE IF NOT EXISTS bookmarks (
     user_id INTEGER NOT NULL,
     job_id TEXT NOT NULL,
     title TEXT,
     company TEXT,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (user_id, job_id)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_bookmarks_job ON bookmarks (job_id)`,
  `CREATE TABLE IF NOT EXISTS saved_searches (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     user_id INTEGER NOT NULL,
     q TEXT NOT NULL DEFAULT '',
     ind TEXT NOT NULL DEFAULT '',
     created_at INTEGER NOT NULL,
     UNIQUE (user_id, q, ind)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_ss_user ON saved_searches (user_id)`,
  // 내 키워드 (산업·직무·기술 태그 중 최대 3개). kind: ind | role | tag
  `CREATE TABLE IF NOT EXISTS keywords (
     user_id INTEGER NOT NULL,
     kind TEXT NOT NULL,
     value TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (user_id, kind, value)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_kw_user ON keywords (user_id)`,
  // 내 키워드 알림 조건 (2026-12-26). regions 는 시·도를 쉼표로, 빈칸이면 모든 지역. worker/prefs.js 참고.
  `CREATE TABLE IF NOT EXISTS alert_prefs (
     user_id INTEGER PRIMARY KEY,
     regions TEXT NOT NULL DEFAULT '',
     career TEXT NOT NULL DEFAULT '',
     skip_unset INTEGER NOT NULL DEFAULT 0,
     updated_at INTEGER NOT NULL
   )`,
  // 알림 받을 브라우저. endpoint 는 브라우저가 준 주소(알림을 보낼 곳)입니다.
  `CREATE TABLE IF NOT EXISTS push_subs (
     endpoint TEXT PRIMARY KEY,
     user_id INTEGER NOT NULL,
     p256dh TEXT NOT NULL,
     auth TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_push_user ON push_subs (user_id)`,
  // 알림함. pushed=0 은 아직 폰으로 보내지 않은 것입니다.
  `CREATE TABLE IF NOT EXISTS alerts (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     user_id INTEGER NOT NULL,
     kind TEXT NOT NULL,
     job_id TEXT NOT NULL,
     title TEXT NOT NULL,
     company TEXT,
     reason TEXT,
     created_at INTEGER NOT NULL,
     pushed INTEGER NOT NULL DEFAULT 0,
     UNIQUE (user_id, kind, job_id)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_alerts_user ON alerts (user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_alerts_unpushed ON alerts (pushed, user_id)`,
  // 이미 알림 대상으로 처리한 공고. 같은 공고로 알림이 두 번 가지 않게 합니다.
  /* 기업 채용담당자의 「채용페이지 등록 요청」 (2026-11-13). 로그인과 무관합니다.
     회사명·채용페이지 주소·담당자 이메일(회신용)·이름(선택)·메모(선택)만 받고,
     같은 사람의 반복 요청을 막으려고 접속 주소의 해시(원래 주소는 저장하지 않음)를 둡니다.
     처리 뒤 1년이 지나면 지웁니다(stats 호출 때). 개인정보처리방침과 맞춰 두었습니다. */
  `CREATE TABLE IF NOT EXISTS company_requests (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     company TEXT NOT NULL,
     career_url TEXT NOT NULL,
     email TEXT NOT NULL,
     name TEXT,
     message TEXT,
     ip_hash TEXT,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS company_requests_at ON company_requests(created_at)`,
  /* 레벨 진단 (2026-11-20 대표님 결정). 자세한 설명은 worker/level.js 첫머리.
     level_members: 저장 동의 시각, 결과 받을 이메일(선택, 화면에서 한 번 더 확인 후 기억).
       email_token_* 는 예전 확인 메일 방식의 칸으로 지금은 비워 둡니다(2026-11-20).
     level_runs: 진단 한 번 = 한 줄. snap 은 입력 화면을 다시 채우는 데 쓰는 입력 내용, result 는 레벨·항목 점수.
     회원당 최근 20회만 둡니다. 탈퇴하면 둘 다 지웁니다. 실명·연락처(전화)는 받지 않습니다. */
  `CREATE TABLE IF NOT EXISTS level_members (
     user_id INTEGER PRIMARY KEY,
     consent_at INTEGER,
     email TEXT,
     email_verified_at INTEGER,
     email_token_hash TEXT,
     email_token_exp INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS level_members_token ON level_members(email_token_hash)`,
  `CREATE TABLE IF NOT EXISTS level_runs (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     user_id INTEGER NOT NULL,
     created_at INTEGER NOT NULL,
     duty TEXT,
     rank TEXT,
     level INTEGER,
     snap TEXT,
     result TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS level_runs_user ON level_runs(user_id, created_at)`,
  /* 보낸 메일 기록 — 하루 발송 한도를 세는 데만 씀. 이틀 뒤 지움. 주소는 남기지 않음. */
  `CREATE TABLE IF NOT EXISTS mail_log (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     user_id INTEGER,
     kind TEXT,
     created_at INTEGER NOT NULL
   )`,
  /* 오류 신고 (2026-11-20 대표님 지시). 화면 오른쪽 아래 「오류 신고」 버튼(public/report.js)과
     화면 오류 자동 기록이 여기에 쌓입니다. 로그인과 무관하고 회원 번호는 받지 않습니다.
     받는 것: 페이지 주소·제목, 브라우저 정보, 화면 크기, 화면 오류 기록, 최근 동작(누른 메뉴·검색어·필터),
     덧붙인 말(선택). 반복 신고를 막으려고 접속 주소의 해시만 둡니다(원래 주소는 저장하지 않음).
     30일이 지나면 지웁니다(stats·error-reports 호출 때). 개인정보처리방침 1·3번과 맞춰 두었습니다. */
  `CREATE TABLE IF NOT EXISTS error_reports (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     kind TEXT NOT NULL,
     page TEXT NOT NULL,
     title TEXT,
     ua TEXT,
     screen TEXT,
     errors TEXT,
     actions TEXT,
     note TEXT,
     sig TEXT,
     token_hash TEXT,
     ip_hash TEXT,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS error_reports_at ON error_reports(created_at)`,
  `CREATE INDEX IF NOT EXISTS error_reports_ip ON error_reports(ip_hash, created_at)`,
  /* 공고별 조회·원문 이동 횟수 (2026-12-26). 하루·공고 단위 합계만 있고 누가 봤는지는 없습니다.
     day 는 한국 날짜(YYYY-MM-DD). 기업에 보여 줄 효과 자료의 바탕이라 지우지 않습니다. */
  `CREATE TABLE IF NOT EXISTS job_hits (
     day TEXT NOT NULL,
     job_id TEXT NOT NULL,
     slug TEXT NOT NULL,
     views INTEGER NOT NULL DEFAULT 0,
     clicks INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (day, job_id)
   ) WITHOUT ROWID`,
  `CREATE INDEX IF NOT EXISTS job_hits_slug ON job_hits(slug, day)`,
  `CREATE TABLE IF NOT EXISTS processed_jobs (
     job_id TEXT PRIMARY KEY,
     at INTEGER NOT NULL
   )`,
];

let ready = false;

export async function ensureSchema(db) {
  if (ready) return;
  await db.batch(SCHEMA.map((s) => db.prepare(s)));
  ready = true;
}
