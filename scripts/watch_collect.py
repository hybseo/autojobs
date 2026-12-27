# -*- coding: utf-8 -*-
"""
공고 갱신이 끝날 때마다 회사별 수집 결과를 지난 회차와 비교해,
채용 페이지 구조가 바뀌어 수집이 끊긴 것으로 보이는 회사를 골라냅니다.
(2026-12-17 대표님 요청으로 추가)

  python scripts/watch_collect.py --log /tmp/fetch.log

결과는 src/data/collect-watch.json 에 남습니다. 「공고 갱신」이 이 파일을
jobs.json 과 함께 커밋합니다. 화면(사이트)은 이 파일을 읽지 않습니다.

왜 만들었나
-----------
회사가 채용 페이지를 바꾸면 수집기는 대개 조용히 망가집니다.

  2026-12-05  토스 새 화면 구조 → 공고 47건 본문이 한꺼번에 빈칸. 12일 동안 모름
  2026-12-02  워크데이 17곳 접속 실패 → 7일간 지난 공고만 들고 가다 사라짐
  2026-11-30  현대약품 13건 → 0건. 마감일이 남은 공고가 한꺼번에 사라짐

check.py(자가진단)는 전체 건수와 오류 수만 봅니다. 회사 하나가 0이 되거나
본문이 비어도 전체 숫자에는 거의 티가 나지 않습니다. 그래서 회사별로 봅니다.

무엇을 잡는가 (네 가지)
-----------------------
  오류 지속   수집 오류(또는 차단)가 2회차 연속
  0건         공고가 3건 이상이던 회사가 2회차 연속 0건이고,
              사라진 공고 절반 이상이 마감일이 안 지난 것
  급감        공고가 10건 이상이던 회사가 30% 이하로 줄어 2회차 연속 그대로이고,
              사라진 공고 절반 이상이 마감일이 안 지난 것
  본문 빔     본문이 빈 공고(글자 50자 미만)가 평소보다 3건 이상 많고, 그 비율이
              평소보다 30%p 넘게 높거나 빈 공고가 평소보다 10건 넘게 많은 상태가
              2회차 연속

「2회차 연속」인 이유: 지난 3주(40회차) 기록으로 시험해 보니 한 회차만
이상했다가 다음 회차에 저절로 돌아오는 일이 많았습니다(쿠쿠 하루걸러 오류,
올리브영 본문 일부 비었다 돌아옴, 메가스터디 24→3→23). 한 번만 보고 알리면
매일 헛경보가 납니다. 하루 두 번 수집하므로 반나절 늦게 알게 될 뿐입니다.

「마감일이 안 지난 공고」를 보는 이유: 마감일이 지나서 내려간 것은 정상입니다.
상시채용이나 마감일이 남은 공고가 한꺼번에 사라졌다면 회사가 공고를 내린
것보다 우리가 못 읽게 된 쪽일 가능성이 큽니다.

한꺼번에 많은 회사가 실패한 회차(전체의 10% 이상)는 우리 쪽 네트워크 문제로
보고 회사별 오류로 세지 않습니다. 2026-11-30 에 155곳이 한 번에 실패했다가
다음 회차에 모두 돌아온 적이 있습니다.

꺼진 회사(enabled: false)는 보지 않습니다.

한 번 걸린 회사는 원래대로 돌아와 2회차 연속 그대로일 때까지 목록에 남습니다. 다만 「0건」은
채용을 쉬는 회사일 수 있어 14일이 지나면 목록에서 뺍니다.

이 단계는 수집 결과를 바꾸지 않습니다. 실패해도 공고 갱신은 계속됩니다.
"""
import argparse
import html
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JOBS = ROOT / "src" / "data" / "jobs.json"
COMPANIES = ROOT / "src" / "data" / "companies.json"
OUT = ROOT / "src" / "data" / "collect-watch.json"

KST = timezone(timedelta(hours=9))

EMPTY_CHARS = 50        # 태그를 빼고 이 글자 수 미만이면 「본문 빔」
ZERO_MIN = 3            # 「0건」은 전에 이만큼 이상 있던 회사만
DROP_MIN = 10           # 「급감」은 전에 이만큼 이상 있던 회사만
DROP_RATIO = 0.3        # 이 비율 이하로 줄면 「급감」
UNEXPECTED_SHARE = 0.5  # 사라진 공고 중 마감일이 안 지난 것의 비율
EMPTY_MIN = 3           # 「본문 빔」은 빈 공고가 이만큼 이상일 때만
EMPTY_RISE = 0.3        # 평소 대비 빈 본문 비율이 이만큼 넘게 오르면
EMPTY_EXTRA = 10        # 또는 빈 공고가 평소보다 이만큼 넘게 늘면
EMPTY_CLEAR = 0.15      # 평소 + 이 값 이하로 내려오면 해결로 봄
MASS_FAIL = 0.10        # 한 회차에 이 비율 이상 실패하면 네트워크 문제로 봄
ZERO_KEEP_DAYS = 14     # 「0건」을 목록에 두는 최대 일수
HISTORY_RUNS = 14       # 회사별로 기억하는 회차 수 (하루 두 번 → 7일)

KIND_TEXT = {
    "error": "수집 오류",
    "zero": "0건",
    "drop": "급감",
    "empty": "본문 빔",
}

_TAG = re.compile(r"<[^>]+>")
_WS = re.compile(r"\s+")


def text_len(desc):
    t = html.unescape(_TAG.sub(" ", desc or ""))
    return len(_WS.sub("", t))


def metrics(jobs):
    """회사별로 진행 중 공고(보관 공고 제외)를 셉니다.

    fresh   이번 회차에 실제로 받은 공고 (실패해서 들고 온 것 제외)
    stale   수집에 실패해 지난 회차 것을 들고 온 공고
    empty   fresh 중 본문이 빈 것
    jobs    fresh 공고 id → 마감일
    """
    per = {}
    for j in jobs:
        if (j.get("goneAt") or "").strip():
            continue
        p = per.setdefault(j.get("companySlug"),
                           {"fresh": 0, "stale": 0, "empty": 0, "jobs": {}})
        if (j.get("staleSince") or "").strip():
            p["stale"] += 1
            continue
        p["fresh"] += 1
        p["jobs"][j.get("id")] = (j.get("closesAt") or "").strip()
        # bodyStale 은 이번에 본문을 못 받아 지난 본문을 둔 공고입니다. 화면에는
        # 본문이 있어도 수집은 실패한 것이라 「본문 빔」으로 셉니다. 그래야
        # 회사가 화면 구조를 바꿔 본문이 끊긴 것을 계속 잡을 수 있습니다.
        if j.get("bodyStale") or text_len(j.get("description")) < EMPTY_CHARS:
            p["empty"] += 1
    return per


def failures_from_log(path, names):
    """갱신 로그에서 오류·차단이 난 회사를 뽑습니다.

    fetch_jobs.py 는 회사마다 두 칸 들여 쓴 한 줄을 남깁니다.
      「  ! 회사명: 사유」  오류
      「  · 회사명: [차단] 사유」  상대가 막음
    「  · 」로 시작하는 줄은 [차단] 이 붙은 것만 셉니다. 어댑터가 「  · 쿠쿠:
    접수중 3건 (마감 17건 제외)」 같은 안내를 같은 모양으로 찍는데, 전에는
    그것까지 차단으로 읽어 멀쩡한 쿠쿠·대주전자재료·시프트업·빅텍이 닷새 동안
    오류로 걸려 있었습니다 (2026-12-22 코드 점검). 공고 하나하나의 상세 오류는 더 깊이 들여 써서
    여기에 걸리지 않습니다.
    """
    out = {}
    if not path:
        return out
    try:
        text = Path(path).read_text(encoding="utf-8", errors="replace")
    except Exception as e:
        print(f"  · 로그를 읽지 못했습니다({e}). 오류는 들고 온 공고로만 판단합니다")
        return out
    for m in re.finditer(r"^  ([!·]) (.+?): (.*)$", text, re.M):
        name = m.group(2).strip()
        if m.group(1) == "·" and not m.group(3).startswith("[차단]"):
            continue
        if name in names:
            kind = "오류" if m.group(1) == "!" else "차단"
            why = m.group(3).removeprefix("[차단]").strip()
            out[names[name]] = f"{kind}: {why[:80]}"
    return out


def previous_jobs():
    """이번 수집 전의 jobs.json 을 깃에서 꺼냅니다.

    워크플로는 수집 전에 저장소를 받아 오므로, 커밋하기 전에는 HEAD 의
    jobs.json 이 지난 회차 결과입니다.
    """
    try:
        raw = subprocess.check_output(
            ["git", "-C", str(ROOT), "show", "HEAD:src/data/jobs.json"],
            stderr=subprocess.DEVNULL)
        return json.loads(raw).get("jobs") or []
    except Exception as e:
        print(f"  · 지난 회차 jobs.json 을 깃에서 꺼내지 못했습니다({e})")
        return None


def unexpected_share(prev_jobs, cur_ids, today):
    """지난 회차에 있다가 이번에 빠진 공고 중 마감일이 안 지난 것의 비율.

    마감일 당일에 빠진 공고는 정상 마감으로 봅니다(2026-12-17 고침). 마감 시각이
    오후인 공고가 그날 아침 수집에서 이미 내려가 있어, 예전처럼 당일을 '안 지남'으로
    세면 현대모비스처럼 멀쩡한 회사가 걸렸습니다.
    """
    gone = [cl for i, cl in prev_jobs.items() if i not in cur_ids]
    if not gone:
        return 0.0, 0
    early = sum(1 for cl in gone if not cl or cl > today)
    return early / len(gone), len(gone)


def evaluate(state, prev, cur, companies, failed, today, now):
    """한 회차를 판정해 state 를 고칩니다. 바뀐 내용을 돌려줍니다.

    state     지난번 collect-watch.json (없으면 빈 것)
    prev/cur  metrics() 결과. prev 가 None 이면 깃에서 못 꺼낸 것
    companies 활성 회사 slug → 이름
    failed    이번 회차 오류·차단 회사 slug → 사유
    """
    hist = state.setdefault("history", {})
    pend = state.setdefault("pending", {})
    sus = state.setdefault("suspects", {})
    newly, fixed = [], []

    # 실패한 회사: 로그에서 본 것 + 지난 공고를 들고 온 것
    fails = dict(failed)
    for slug, m in cur.items():
        if m["stale"] and slug not in fails:
            fails[slug] = "수집 실패(지난 회차 공고를 들고 감)"
    fails = {k: v for k, v in fails.items() if k in companies}
    mass = len(fails) >= max(10, len(companies) * MASS_FAIL)

    empty_m = {"fresh": 0, "stale": 0, "empty": 0, "jobs": {}}
    for slug, name in companies.items():
        m = cur.get(slug, empty_m)
        p = (prev or {}).get(slug)
        h = hist.get(slug) or []
        failed_now = slug in fails

        # ── 이번 회차에 보이는 이상 ──────────────────────────
        seen = {}
        if failed_now:
            if not mass:
                seen["error"] = {"detail": fails[slug]}
        else:
            ok_runs = [x for x in h if not x[2]]
            base = max([x[0] for x in ok_runs[-6:]] or [0])
            if p and not p["stale"]:
                share, n_gone = unexpected_share(p["jobs"], m["jobs"], today)
            else:
                share, n_gone = 0.0, 0
            if m["fresh"] == 0 and base >= ZERO_MIN:
                seen["zero"] = {"base": base, "share": share, "gone": n_gone}
            elif m["fresh"] and base >= DROP_MIN and m["fresh"] <= base * DROP_RATIO:
                seen["drop"] = {"base": base, "share": share, "gone": n_gone}
            if m["fresh"] and m["empty"] >= EMPTY_MIN:
                rates = [x[1] / x[0] for x in ok_runs if x[0]]
                usual = min(rates) if rates else 0.0
                rate = m["empty"] / m["fresh"]
                extra = m["empty"] - usual * m["fresh"]
                # 공고가 많은 회사는 비율이 덜 움직입니다. 토스는 265건 중
                # 48건이 비어 18%p 에 그쳤습니다. 그래서 늘어난 건수도 봅니다.
                if extra >= EMPTY_MIN and (rate - usual > EMPTY_RISE or extra >= EMPTY_EXTRA):
                    seen["empty"] = {"usual": round(usual, 2), "rate": round(rate, 2)}

        # ── 이미 목록에 있는 회사가 돌아왔는지 ──────────────
        if slug in sus:
            s = sus[slug]
            k = s["kind"]
            back = False
            if k == "error":
                back = not failed_now
            elif k == "zero":
                back = (not failed_now and m["fresh"] > 0)
                if not back and s.get("since") and _days(s["since"], today) > ZERO_KEEP_DAYS:
                    back = True
                    s["why"] = f"{ZERO_KEEP_DAYS}일 넘게 0건이라 채용을 쉬는 것으로 보고 목록에서 뺍니다"
            elif k == "drop":
                back = not failed_now and m["fresh"] > s.get("base", 0) * 0.5
            elif k == "empty":
                if not failed_now and m["fresh"]:
                    back = m["empty"] / m["fresh"] <= s.get("usual", 0) + EMPTY_CLEAR
            # 돌아온 것도 2회차 연속이어야 해결로 봅니다. GSK 코리아처럼
            # 되다 말다 하는 회사가 걸렸다 풀렸다를 되풀이하지 않게 합니다.
            if back and not s.get("why"):
                s["okRuns"] = s.get("okRuns", 0) + 1
                back = s["okRuns"] >= 2
            elif not back:
                s["okRuns"] = 0
            if back:
                fixed.append({"slug": slug, "name": name, "kind": k,
                              "since": s.get("since"), "why": s.get("why", "")})
                del sus[slug]
            else:
                s["lastSeen"] = now
                s.update(_counts(m))
                if k == "empty" and m["fresh"]:
                    s["rate"] = round(m["empty"] / m["fresh"], 2)
                if failed_now and k == "error":
                    s["detail"] = fails[slug]

        # ── 2회차 연속이면 목록에 올립니다 ──────────────────
        for k, info in seen.items():
            if slug in sus:
                break
            pk = pend.get(slug, {})
            if k in pk:
                first = pk[k]
                # 사라진 공고의 성격은 처음 0이 되던 회차의 것을 씁니다.
                if k in ("zero", "drop") and first.get("share", 0) < UNEXPECTED_SHARE:
                    continue
                entry = {"name": name, "kind": k, "since": first["at"][:10],
                         "firstSeen": first["at"], "lastSeen": now}
                entry.update({x: y for x, y in first.items() if x != "at"})
                entry.update(_counts(m))
                if k == "error":
                    entry["detail"] = info["detail"]
                sus[slug] = entry
                newly.append({"slug": slug, **entry})
                break

        # 다음 회차 비교를 위해 이번에 보인 것을 기억합니다.
        old = pend.get(slug, {})
        keep = {}
        for k, info in seen.items():
            keep[k] = old.get(k) or {"at": now, **info}
        if keep:
            pend[slug] = keep
        else:
            pend.pop(slug, None)

        # 회사별 기록 [받은 공고, 빈 본문, 실패 여부]
        h = (h + [[m["fresh"], m["empty"], 1 if failed_now else 0]])[-HISTORY_RUNS:]
        hist[slug] = h

    # 꺼지거나 지워진 회사는 기록과 목록에서 뺍니다.
    for d in (hist, pend, sus):
        for slug in list(d):
            if slug not in companies:
                if d is sus:
                    fixed.append({"slug": slug, "name": d[slug].get("name"),
                                  "kind": d[slug].get("kind"), "since": d[slug].get("since"),
                                  "why": "회사가 꺼져서 목록에서 뺍니다"})
                del d[slug]

    return {"new": newly, "fixed": fixed, "mass": len(fails) if mass else 0,
            "refused": sum(1 for v in fails.values() if "접속 거절이 이어져" in str(v)),
            "failed": len(fails)}


def _counts(m):
    return {"fresh": m["fresh"], "empty": m["empty"]}


def _days(a, b):
    try:
        return (datetime.strptime(b, "%Y-%m-%d") - datetime.strptime(a, "%Y-%m-%d")).days
    except ValueError:
        return 0


def describe(s):
    """사람이 읽을 한 줄."""
    k = s["kind"]
    if k == "error":
        return f"{s['name']} — 수집 오류가 {s['since']}부터 이어짐 ({s.get('detail', '')})"
    if k == "zero":
        return (f"{s['name']} — 공고 {s.get('base')}건 → 0건 ({s['since']}부터). "
                f"사라진 {s.get('gone', 0)}건 중 {round(s.get('share', 0) * 100)}%가 마감 전")
    if k == "drop":
        return (f"{s['name']} — 공고 {s.get('base')}건 → {s.get('fresh')}건 ({s['since']}부터). "
                f"사라진 {s.get('gone', 0)}건 중 {round(s.get('share', 0) * 100)}%가 마감 전")
    if k == "empty":
        return (f"{s['name']} — 본문 빈 공고 {s.get('empty')}/{s.get('fresh')}건 "
                f"(평소 {round(s.get('usual', 0) * 100)}% → {round(s.get('rate', 0) * 100)}%, {s['since']}부터)")
    return s.get("name", "")


def summary_lines(state, result, now):
    sus = state.get("suspects", {})
    lines = []
    if result.get("refused"):
        lines.append(f"채용 시스템이 접속을 거절해 {result['refused']}곳을 이번 회차에 열지 않았습니다. "
                     "지난 공고를 유지하고 다음 회차에 먼저 엽니다 (fetch_jobs.py REFUSE_LIMIT).")
    elif result["mass"]:
        lines.append(f"이번 회차에 {result['mass']}곳이 한꺼번에 실패했습니다. "
                     "회사 쪽보다 수집 서버 쪽 네트워크 문제로 보여 회사별로 세지 않았습니다.")
    new_slugs = {x["slug"] for x in result["new"]}
    if sus:
        lines.append(f"점검에 걸린 회사 {len(sus)}곳 (이번에 새로 {len(new_slugs)}곳)")
        order = {"error": 0, "zero": 1, "drop": 2, "empty": 3}
        for slug, s in sorted(sus.items(), key=lambda kv: (order.get(kv[1]["kind"], 9), kv[1]["since"], kv[0])):
            mark = "[새로] " if slug in new_slugs else ""
            lines.append(f"- {mark}{KIND_TEXT[s['kind']]}: {describe(s)}")
    else:
        lines.append("점검에 걸린 회사가 없습니다.")
    for f in result["fixed"]:
        why = f" — {f['why']}" if f.get("why") else ""
        lines.append(f"- 해결: {f['name']} ({KIND_TEXT.get(f['kind'], f['kind'])}, {f.get('since')}부터){why}")
    return lines


README = [
    "공고 갱신 뒤 회사별 수집 점검 결과. scripts/watch_collect.py 가 씁니다.",
    "",
    "  checkedAt  점검한 시각(한국시간)",
    "  lines      사람이 읽는 요약. 걸린 회사가 있는 날만 목록이 붙습니다",
    "  suspects   지금 걸려 있는 회사. 원래대로 돌아오면 저절로 빠집니다",
    "             kind: error 수집 오류 · zero 0건 · drop 급감 · empty 본문 빔",
    "  fixed      이번 회차에 목록에서 빠진 회사",
    "  pending    한 회차만 이상했던 회사(다음 회차에도 그러면 suspects 로)",
    "  history    회사별 최근 회차 [받은 공고 수, 빈 본문 수, 실패 1/0]",
    "",
    "사이트 화면은 이 파일을 읽지 않습니다.",
]


def dump(doc):
    """회사별 기록(history)은 회사당 한 줄로 씁니다. 숫자마다 줄을 바꾸면
    파일이 다섯 배로 커지고 매 회차 커밋의 변경 줄도 그만큼 늘어납니다."""
    hist = doc.get("history") or {}
    rest = {k: v for k, v in doc.items() if k != "history"}
    head = json.dumps(rest, ensure_ascii=False, indent=1)
    rows = [f" {json.dumps(k, ensure_ascii=False)}: {json.dumps(v, separators=(',', ':'))}"
            for k, v in sorted(hist.items())]
    return head[:-2] + ',\n "history": {\n' + ",\n".join(rows) + "\n }\n}\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--log", help="fetch_jobs.py 갱신 로그")
    args = ap.parse_args()

    now = datetime.now(KST)
    now_s = now.strftime("%Y-%m-%d %H:%M")
    today = now.strftime("%Y-%m-%d")

    cos = json.loads(COMPANIES.read_text(encoding="utf-8")).get("companies") or []
    active = {c["slug"]: c["name"] for c in cos if c.get("enabled", True) is not False}
    names = {c["name"]: c["slug"] for c in cos}

    cur_jobs = json.loads(JOBS.read_text(encoding="utf-8")).get("jobs") or []
    prev_jobs = previous_jobs()
    prev = metrics(prev_jobs) if prev_jobs is not None else None
    cur = metrics(cur_jobs)

    try:
        state = json.loads(OUT.read_text(encoding="utf-8"))
    except Exception:
        state = {}

    # 처음 돌 때는 회사별 기록이 없습니다. 지난 회차 jobs.json 으로 한 줄을
    # 채워 두면 첫 회차부터 비교할 수 있습니다.
    if not state.get("history") and prev is not None:
        state["history"] = {s: [[m["fresh"], m["empty"], 1 if m["stale"] else 0]]
                            for s, m in prev.items() if s in active}

    result = evaluate(state, prev, cur, active, failures_from_log(args.log, names), today, now_s)
    lines = summary_lines(state, result, now_s)

    doc = {
        "_readme": README,
        "checkedAt": now_s,
        "lines": lines,
        "suspects": state.get("suspects", {}),
        "fixed": result["fixed"],
        "pending": state.get("pending", {}),
        "history": state.get("history", {}),
    }
    OUT.write_text(dump(doc), encoding="utf-8")

    print("회사별 수집 점검")
    for line in lines:
        print("  " + line)

    # 깃허브 Actions 실행 화면의 요약 칸에도 남깁니다.
    summ = os.environ.get("GITHUB_STEP_SUMMARY")
    if summ:
        with open(summ, "a", encoding="utf-8") as f:
            f.write("## 회사별 수집 점검\n\n" + "\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
