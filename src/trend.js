/*
 * 회사별 채용 추이 (2026-12-26 대표님 승인 「2차」)
 * ============================================================
 * 지금 보관 중인 공고(jobs.json)와 이미 빠진 공고의 이력(history/ended-jobs-*.jsonl)을
 * 합쳐, 회사마다 「달마다 새 공고가 몇 건 올라왔나」와 「다시 올라온 공고」를 셉니다.
 *
 * 없는 일을 있는 것처럼 보이지 않게 세 가지를 지킵니다.
 *   1) 처음 확인을 시작한 날 한꺼번에 들어온 공고는 새 공고로 세지 않습니다.
 *      그날 올라온 것이 아니라 그 전부터 열려 있던 것입니다.
 *   2) 회사가 채용 시스템을 바꾸면 같은 공고가 새 번호로 다시 들어옵니다. 제목이 같은
 *      공고가 열려 있었거나 막 끝났으면(REOPEN_DAYS) 새 공고로 세지 않습니다.
 *   3) 확인을 시작한 달은 온전한 한 달이 아니어서 막대를 그리지 않습니다.
 *
 * 새로 고친 공고가 아니라 새로 올라온 공고를 셉니다. 브라우저로는 보내지 않습니다.
 */
import { COLLECTED_AT, JOBS } from './lib.js';

const DAY = 86400000;
const REOPEN_DAYS = 14;   // 이 안에 같은 제목이 다시 뜨면 같은 공고로 봅니다
const LATE_DAYS = 7;      // 올린 날보다 이만큼 늦게 발견했으면 올린 날로 셉니다
const BULK = 15;          // 하루에 이만큼 + 그때까지의 절반을 넘게 들어오면 확인 방식이 바뀐 날입니다
const FLOOD = 100;        // 하루에 이만큼이면 올린 날과 상관없이 확인 방식이 바뀐 날로 봅니다
const HISTORY_FROM = '2026-08-24';
const MAX_MONTHS = 12;

const ms = (d) => Date.parse(`${d}T00:00:00Z`);
const gap = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
const day10 = (v) => (/^\d{4}-\d\d-\d\d/.test(v || '') ? v.slice(0, 10) : '');
const nextMonth = (m) => (m.slice(5) === '12' ? `${Number(m.slice(0, 4)) + 1}-01` : `${m.slice(0, 5)}${String(Number(m.slice(5)) + 1).padStart(2, '0')}`);
/* 제목 비교용. 「(~12/31)」·「[수시]」 같은 꾸밈과 띄어쓰기 차이를 없앱니다. */
const key = (t) => String(t || '').toLowerCase().replace(/\(\s*~[^)]*\)|\d{4}\s*년|[^0-9a-z가-힣]/g, '');

const files = import.meta.glob('/history/ended-jobs-*.jsonl', { query: '?raw', import: 'default', eager: true });

let memo = null;
function rows() {
  if (memo) return memo;
  const by = new Map();
  for (const raw of Object.values(files)) {
    for (const line of String(raw).split('\n')) {
      if (!line.trim()) continue;
      const r = JSON.parse(line);
      by.set(r.id, { id: r.id, slug: r.slug, co: r.company, title: r.title, posted: day10(r.posted), first: day10(r.first), gone: day10(r.gone), approx: r.approx });
    }
  }
  for (const j of JOBS) {
    by.set(j.id, {
      id: j.id, slug: j.companySlug, co: j.company, title: j.title, posted: day10(j.postedAt), first: day10(j.firstSeenAt),
      gone: day10(j.goneAt) || (day10(j.closesAt) && day10(j.closesAt) < COLLECTED_AT ? day10(j.closesAt) : ''),
    });
  }
  memo = new Map();
  for (const r of by.values()) {
    if (!memo.has(r.slug)) memo.set(r.slug, []);
    memo.get(r.slug).push(r);
  }
  return memo;
}

export function trendOf(slug) {
  const all = rows().get(slug) || [];
  if (!all.length) return null;
  const seen = (r) => r.first || HISTORY_FROM;
  let start = all.reduce((a, r) => (seen(r) < a ? seen(r) : a), '9999-99-99');

  // 확인 방식이 바뀌어 한꺼번에 들어온 날이 있으면 그날부터 다시 셉니다.
  const perDay = {};
  for (const r of all) if (!r.posted || gap(r.posted, seen(r)) > LATE_DAYS) perDay[seen(r)] = (perDay[seen(r)] || 0) + 1;
  for (const d of Object.keys(perDay).sort()) {
    const before = all.filter((r) => seen(r) < d).length;
    if (d > start && perDay[d] >= BULK && perDay[d] > before / 2) start = d;
  }
  const flood = {};
  for (const r of all) flood[seen(r)] = (flood[seen(r)] || 0) + 1;
  for (const d of Object.keys(flood)) if (d > start && flood[d] >= FLOOD) start = d;

  const sorted = all.slice().sort((a, b) => seen(a).localeCompare(seen(b)));
  const lastOpen = new Map();   // 제목 → 마지막으로 열려 있던 날 ('' = 지금도 열려 있음)
  const fresh = [];
  const rounds = new Map();     // 제목 → { title, n, last }
  for (const r of sorted) {
    const k = `${r.co}\u0001${key(r.title)}`;
    const prev = lastOpen.get(k);
    const same = prev !== undefined && (prev === '' || gap(prev, seen(r)) <= REOPEN_DAYS);
    if (prev === undefined || prev !== '') lastOpen.set(k, r.gone && prev && prev > r.gone ? prev : r.gone);
    if (!same) {
      const c = rounds.get(k) || { title: r.title, n: 0, last: '' };
      c.n += 1; c.last = seen(r); c.title = r.title;
      rounds.set(k, c);
    }
    if (same || seen(r) <= start) continue;
    const when = r.posted && gap(r.posted, seen(r)) > LATE_DAYS ? r.posted : seen(r);
    if (when > start) fresh.push({ ...r, when });
  }

  // 확인을 시작한 달은 빼고, 이번 달까지. 1~3일에 시작했으면 그 달도 셉니다.
  let m = start.slice(0, 7);
  if (Number(start.slice(8, 10)) > 3) m = nextMonth(m);
  const months = [];
  for (const now = COLLECTED_AT.slice(0, 7); m <= now; m = nextMonth(m)) {
    months.push({ m, n: fresh.filter((r) => r.when.slice(0, 7) === m).length });
  }

  const spans = all.filter((r) => r.gone && !r.approx && r.first && r.first > start && r.gone >= r.first)
    .map((r) => gap(r.first, r.gone)).sort((a, b) => a - b);
  return {
    start,
    months: months.slice(-MAX_MONTHS),
    ended: spans.length,
    mid: spans.length ? spans[Math.floor(spans.length / 2)] : 0,
    again: [...rounds.values()].filter((c) => c.n >= 2 && !/인재\s*(풀|pool|db)|상시/i.test(c.title)).sort((a, b) => b.n - a.n || b.last.localeCompare(a.last)),
  };
}
