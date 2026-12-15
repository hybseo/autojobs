import { COLLECTED_AT, openJobs, parseDate, industries, roles, techPages, byTech, companyPages } from '../lib.js';
import { indLabel } from '../v2/views.js';

/*
 * RSS 피드 (2026-11-03 처음 만듦, 2026-12-15 모음 페이지 소식으로 바꿈)
 * =====================================================================
 * 네이버 서치어드바이저에 등록해 두면, 네이버가 사이트맵보다 이 주소를
 * 더 자주 들여다보고 "새 글이 생겼다" 는 신호로 씁니다. 사이트맵은
 * "이 주소들이 존재한다" 는 전체 목록이고, RSS 는 "방금 이게 새로
 * 올라왔다" 는 알림이라 역할이 다릅니다.
 *
 * 2026-12-15 에 바꾼 이유 (대표님 승인 「그렇게 하자」)
 * ------------------------------------------------------
 * 전에는 최근 공고 상세 50건을 담았습니다. 그런데 네이버가 서치잡을 두 달
 * 넘게 거의 색인하지 않고, 공고 상세는 회사 원문과 평균 48% 겹칩니다.
 * 그래서 12-01 에 네이버 전용 사이트맵(/sitemap-naver.xml)은 서치잡이
 * 직접 만든 모음 페이지만 담게 했는데, RSS 는 여전히 원문과 겹치는
 * 공고 상세만 「새 글」로 알리고 있었습니다. 두 신호가 서로 반대였습니다.
 *
 * 이제 RSS 도 모음 페이지(산업·직무·기술·기업)만 담습니다. 각 항목은
 * 「이 모음 페이지에 최근 7일 동안 새 공고가 몇 건 들어왔다」는 소식입니다.
 * 담는 페이지는 네이버 전용 사이트맵과 같은 기준이라, RSS 의 모든 주소가
 * 그 사이트맵에도 있습니다.
 *
 * 담는 기준
 *   - 산업·직무 전부, 기술은 진행중 공고 3건 이상, 기업은 진행중 공고 1건 이상
 *     (sitemap-naver.xml.js 와 같은 기준)
 *   - 그중 최근 7일(수집일 포함) 안에 처음 확인한 공고가 1건 이상인 페이지만
 *   - 가장 최근 새 공고 날짜가 늦은 순, 같으면 새 공고가 많은 순으로 50개
 *
 * guid 에 가장 최근 새 공고 날짜를 붙입니다. 새 공고가 들어온 날 guid 가
 * 바뀌므로 네이버가 그 페이지를 「새 글」로 보고 다시 수집하러 옵니다.
 * 새 공고가 없으면 guid 가 그대로라 헛걸음을 시키지 않습니다.
 *
 * 설명(description)은 실제 건수와 실제 공고 제목만으로 만듭니다.
 */
const FEED_SIZE = 50;
const RECENT_DAYS = 7;
const MIN_TECH = 3;     // sitemap-naver.xml.js 의 MIN_TECH 와 같은 값
const SAMPLE = 3;       // 설명에 예로 드는 새 공고 수

const escapeXml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/*
 * YYYY-MM-DD → RFC 822 (한국시간 자정 기준). RSS pubDate 는 이 형식이어야 합니다.
 *
 * d.toUTCString() 을 그냥 쓰면 "+0900" 이라고 적어 놓고 실제 시각은 UTC
 * 그대로 찍혀 9시간이 어긋납니다 (parseDate 는 한국시간 자정을 UTC
 * 인스턴트로 담고 있으므로). 그래서 9시간을 더한 뒤 UTC 필드를 읽어
 * 한국시간 그대로의 요일·날짜·시각을 뽑습니다.
 */
const toRfc822 = (dateStr) => {
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(dateStr || '');
  const d = valid ? parseDate(dateStr) : new Date();
  const kst = new Date(d.getTime() + 9 * 3600000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${WEEKDAYS[kst.getUTCDay()]}, ${pad(kst.getUTCDate())} ${MONTHS[kst.getUTCMonth()]} ` +
    `${kst.getUTCFullYear()} ${pad(kst.getUTCHours())}:${pad(kst.getUTCMinutes())}:${pad(kst.getUTCSeconds())} +0900`;
};

const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');

/** 공고를 처음 확인한 날. 없으면 게시일. 둘 다 없으면 빈 문자열. */
const seenOn = (j) => {
  const f = String(j.firstSeenAt || '').slice(0, 10);
  if (isDate(f)) return f;
  return isDate(j.postedAt) ? j.postedAt : '';
};

/** YYYY-MM-DD 에서 n 일 뺀 날. */
const minusDays = (ymd, n) =>
  new Date(Date.parse(`${ymd}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);

export async function GET({ site }) {
  const base = site.href.replace(/\/$/, '');
  const today = isDate(COLLECTED_AT) ? COLLECTED_AT : new Date().toISOString().slice(0, 10);
  const since = minusDays(today, RECENT_DAYS - 1);

  const openIds = new Set(openJobs().map((j) => j.id));

  /* 모음 페이지 하나를 RSS 항목 하나로. 최근 7일 새 공고가 없으면 null. */
  const entry = (path, name, kind, jobs) => {
    const open = jobs.filter((j) => openIds.has(j.id));
    const fresh = open
      .filter((j) => seenOn(j) >= since)
      .sort((a, b) => seenOn(b).localeCompare(seenOn(a)));
    if (!fresh.length) return null;

    const newest = seenOn(fresh[0]);
    const url = `${base}${path}`;
    const coN = new Set(open.map((j) => j.companySlug)).size;
    const title = kind === 'company'
      ? `${name} 채용 — 최근 7일 새 공고 ${fresh.length}건`
      : `${name} 채용공고 — 최근 7일 새 공고 ${fresh.length}건`;
    const head = kind === 'company'
      ? `${today} 기준 ${name} 진행중 공고 ${open.length}건.`
      : `${today} 기준 ${name} 진행중 공고 ${open.length}건, 채용 중인 기업 ${coN}곳.`;
    const sample = fresh.slice(0, SAMPLE)
      .map((j) => (j.company && j.company !== name ? `[${j.company}] ${j.title}` : j.title))
      .join(', ');
    const more = fresh.length > SAMPLE ? ' 외' : '';
    const description = `${head} 최근 7일 새 공고 ${fresh.length}건: ${sample}${more}`;

    return { url, guid: `${url}#${newest}`, title, description, newest, count: fresh.length };
  };

  const items = [
    ...industries().map((i) => entry(`/industry/${i.slug}/`, indLabel(i.name), 'industry', i.jobs)),
    ...roles().map((r) => entry(`/role/${r.code}/`, r.name, 'role', r.jobs)),
    ...techPages().filter((t) => t.count >= MIN_TECH)
      .map((t) => entry(`/tech/${t.slug}/`, t.name, 'tech', byTech(t.slug)?.jobs || [])),
    ...companyPages().map((c) => entry(`/company/${c.slug}/`, c.name, 'company', c.jobs || [])),
  ]
    .filter(Boolean)
    .sort((a, b) => b.newest.localeCompare(a.newest) || b.count - a.count || a.url.localeCompare(b.url))
    .slice(0, FEED_SIZE);

  const rssItems = items.map((it) => `  <item>
    <title>${escapeXml(it.title)}</title>
    <link>${it.url}</link>
    <guid isPermaLink="false">${escapeXml(it.guid)}</guid>
    <pubDate>${toRfc822(it.newest)}</pubDate>
    <description>${escapeXml(it.description)}</description>
  </item>`).join('\n');

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>서치잡 — 자동차부품·전자 채용공고</title>
  <link>${base}/</link>
  <description>자동차부품·전자 업계 채용공고를 산업·직무·기술·기업별로 모아 새 공고 소식을 알려 드립니다. 매일 갱신됩니다.</description>
  <language>ko</language>
  <lastBuildDate>${toRfc822(COLLECTED_AT)}</lastBuildDate>
${rssItems}
</channel>
</rss>`;
  return new Response(body, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
