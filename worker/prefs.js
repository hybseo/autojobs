/*
 * 「내 키워드」 알림 조건 — 지역·경력 (2026-12-26 대표님 결정)
 * =====================================================================
 * 회원 한 명에 한 줄. 고르지 않은 조건은 빈칸이고, 빈칸은 「모두 받기」입니다.
 *
 *   지역  고른 시·도의 공고와 「전국」 공고를 보냅니다. 여러 시·도에서 뽑는 공고는 그중 한 곳만 맞아도 보냅니다.
 *         지역을 알 수 없는 공고는 기본으로 함께 보내고 「지역 미표기」라고 적습니다.
 *         빼면 진행 중 공고의 상당수가 회원 모르게 사라지기 때문입니다. 원하는 회원만 뺍니다.
 *   경력  「신입」이면 경력만 뽑는 공고를, 「경력」이면 신입만 뽑는 공고를 뺍니다.
 *         「무관」이나 분야별로 다른 공고는 어느 쪽에도 보냅니다.
 *
 * 팔로우한 기업과 저장 검색 알림에는 쓰지 않습니다. 직접 고른 회사·검색어이기 때문입니다.
 */
import { REGIONS, regionsOf } from '../src/place.js';

export const PREF_REGIONS = [...REGIONS, '해외'];
const CAREERS = ['', '신입', '경력'];
const ONLY_EXP = new Set(['경력', '기간제(경력)']);
const ONLY_NEW = new Set(['신입', '인턴', '산학장학생']);

/* 화면에서 온 값을 다듬습니다. 모르는 값은 버립니다. */
export function cleanPrefs(b) {
  const asked = Array.isArray(b && b.regions) ? b.regions.map(String) : [];
  const regions = PREF_REGIONS.filter((r) => asked.includes(r));
  const career = CAREERS.includes(String((b && b.career) || '')) ? String(b.career || '') : '';
  return { regions, career, skipUnset: Boolean(b && b.skipUnset) && regions.length > 0 };
}

export const fromRow = (r) => (r
  ? { regions: String(r.regions || '').split(',').filter(Boolean), career: r.career || '', skipUnset: Boolean(r.skip_unset) }
  : { regions: [], career: '', skipUnset: false });

/* 이 공고를 이 회원에게 보낼지. { ok, unset } — unset 이면 알림 글에 「지역 미표기」를 붙입니다. */
export function passes(p, job) {
  if (!p) return { ok: true, unset: false };
  if (p.career === '신입' && ONLY_EXP.has(job.car)) return { ok: false };
  if (p.career === '경력' && ONLY_NEW.has(job.car)) return { ok: false };
  if (!p.regions.length) return { ok: true, unset: false };
  const regs = regionsOf(job.place);
  if (!regs.length) return { ok: !p.skipUnset, unset: true };
  return { ok: regs.some((r) => p.regions.includes(r)), unset: false };
}
