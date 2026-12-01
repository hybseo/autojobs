import { companyPages, industries, roles, techPages, openJobs, COLLECTED_AT } from '../lib.js';

/*
 * 네이버 서치어드바이저 전용 사이트맵 (2026-12-01 대표님 지시 「오케이. 하자.」)
 * =====================================================================
 *
 * 왜 따로 두나
 *   네이버가 서치잡을 거의 수집하지 않습니다(서치어드바이저 수집 현황, 2026-12-01).
 *   URL 검사는 정상(200·robots 허용·메타 태그 허용)이고 Cloudflare 에서 네이버 주소가
 *   막힌 기록도 없습니다. 같은 방식으로 만든 다정리는 색인돼 있으므로, 차이는 내용으로 봤습니다.
 *   서치잡 페이지 1만 쪽 중 약 9천 쪽이 공고 상세이고, 업무·자격 목록은 원문과 평균 48%가
 *   겹칩니다(같은 공고가 회사 채용페이지·채용 사이트에도 있음).
 *
 *   그래서 네이버에는 서치잡이 직접 만든 모음 페이지만 담은 이 사이트맵을 제출합니다.
 *   네이버가 「이 사이트의 대표 페이지」를 모음 페이지로 보게 하려는 것입니다.
 *   공고 상세 페이지는 막지 않습니다(noindex 아님). 모음 페이지의 링크로 이어집니다.
 *   구글은 지금처럼 /sitemap.xml 을 씁니다.
 *
 *   2주쯤 뒤 수집 현황이 늘지 않으면 공고 상세 처리를 다시 정합니다.
 *
 * 무엇을 담나
 *   홈 · 소개 · 공고 목록 · 점검 기록 · 레벨 진단
 *   산업 · 직무 (목록 + 각 페이지)
 *   기술 (목록 + 진행 중 공고 3건 이상인 기술)
 *   기업 (목록 + 진행 중 공고가 1건 이상인 기업) — 공고 0건 기업은 내용이 얇아 뺍니다.
 */

const MIN_TECH = 3;

export async function GET({ site }) {
  const base = site.href.replace(/\/$/, '');
  const today = COLLECTED_AT || new Date().toISOString().slice(0, 10);
  const open = new Map();
  for (const j of openJobs()) open.set(j.companySlug, (open.get(j.companySlug) || 0) + 1);

  const page = (path, pri, freq = 'daily') => ({ loc: `${base}${path}`, pri, freq, mod: today });
  const urls = [
    page('/', '1.0'),
    page('/jobs/', '0.9'),
    page('/industry/', '0.8'),
    ...industries().map((i) => page(`/industry/${i.slug}/`, '0.9')),
    page('/role/', '0.8'),
    ...roles().map((r) => page(`/role/${r.code}/`, '0.9')),
    page('/tech/', '0.8'),
    ...techPages().filter((t) => t.count >= MIN_TECH).map((t) => page(`/tech/${t.slug}/`, '0.7')),
    page('/companies/', '0.8'),
    ...companyPages().filter((c) => open.get(c.slug) > 0).map((c) => page(`/company/${c.slug}/`, '0.7')),
    page('/level/', '0.7', 'weekly'),
    page('/scan/', '0.5'),
    page('/about/', '0.5', 'monthly'),
  ];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${u.mod}</lastmod><changefreq>${u.freq}</changefreq><priority>${u.pri}</priority></url>`).join('\n')}
</urlset>`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
