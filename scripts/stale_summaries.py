#!/usr/bin/env python3
"""회사가 고친 공고의 요약을 다시 만들게 합니다 (2027-01-01 대표님 「모두 고쳐서 반영」).

왜 필요한가
-----------
요약은 공고가 처음 들어왔을 때 한 번 만들고 그대로 두었습니다. 회사가 그 뒤에 「7년 이상」을
「4년 이상」으로 고쳐도 사이트는 옛 내용을 보여 주었습니다. 2027-01-01 에 진행중 공고의 요약
5,909건을 확인했더니 126건은 요구 연차가 지금 공고와 달랐습니다.

어떻게 하는가
-------------
공고마다 「이 요약을 만든 본문」의 지문을 src/data/summary-base.json 에 적어 둡니다.
수집이 끝날 때마다(daily.yml) 지금 본문의 지문과 견줘, 내용이 달라졌으면 그 요약을
summaries.json 에서 summaries-old.json 으로 옮깁니다. 그러면

  · 「서치잡 새 공고 요약」 작업은 요약이 없는 공고를 찾아 요약하므로 다음 회차에 새로 만듭니다.
  · 그동안 화면은 옮겨 둔 옛 요약을 계속 보여 줍니다 (src/lib.js). 상세 페이지가 사라지지 않습니다.
  · 새 요약이 들어오면 옛 것은 다음 수집 때 지웁니다.

무엇을 「달라졌다」고 보는가
---------------------------
2027-01-01 에 조금만 바뀐 공고 60건을 직접 읽어 정한 기준입니다. 낱말이 98% 같은데도 우대가 필수로
바뀌거나 업무 하나가 빠진 공고가 있어, 「얼마나 많이 바뀌었나」로는 가릴 수 없었습니다.
  1. 연차 숫자(「3년 이상」·「5+ years」)가 달라졌다.
  2. 요약에 적은 말이 지금 본문에서는 사라졌다 (GONE 개 이상).
  3. 본문에 없던 새 말이 들어왔다 (NEW 개 이상). 같은 회사 공고 여러 건에 똑같이 있는 줄(회사 소개·복지)은
     빼고 셉니다. 회사가 복지 문구를 바꾸면 그 회사 공고 수십 건이 한꺼번에 걸리기 때문입니다.
조사·기호·띄어쓰기를 고쳤거나 요약에 안 쓴 문장을 지운 정도는 그대로 둡니다.
한 번에 MAX 건까지만 옮깁니다. 연차가 바뀐 것이 먼저이고, 넘치면 다음 회차로 미룹니다.

읽고 적어 둔 값(src/data/reviewed.json)도 같이 봅니다. 공고를 한 건씩 읽고 적은 직무·태그·경력은 그때의
본문에만 맞습니다. 본문이 위 기준만큼 달라졌거나 제목이 바뀌면 그 줄을 지워, 다시 규칙이 정하게 합니다.
회사 이름(co)은 본문을 고쳐도 그대로이므로 남깁니다. 내린 공고의 줄은 모두 지웁니다.

실행
  python scripts/stale_summaries.py            수집 뒤에 돕니다
  python scripts/stale_summaries.py --dry-run  무엇을 옮길지 보기만 합니다
"""
import base64
import hashlib
import html
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "src" / "data"
GONE = 1        # 요약에 적은 말이 이만큼 사라지면
NEW = 3         # 새 말이 이만큼 들어오면 다시 만듭니다
MAX = 150       # 한 회차에 다시 만들게 할 요약 수
BOILER = 4      # 같은 회사 공고 이만큼에 똑같이 있는 줄은 회사 공통 문구입니다

YEAR = re.compile(r"(?<!\d)(\d{1,2})\s*(?:\+|＋)?\s*(?:~|-|–|to|∼)?\s*(?:\d{1,2}\s*)?(?:\+|＋)?\s*(?:개?년|years?|yrs?)(?!\s*제|\s*도|월|\s*\d{1,2}\s*월)", re.I)
ASK = re.compile(r"경력|경험|연차|년\s*차|실무|이상|이하|experience", re.I)   # 요구 연차를 적은 줄


def lines(desc):
    t = re.sub(r"(?is)<(script|style)\b[^>]*>.*?</\1>", " ", desc or "")
    t = re.sub(r"(?i)<br\s*/?>|</(p|li|div|h\d|tr|ul|ol|td|section)>", "\n", html.unescape(t))
    t = html.unescape(re.sub(r"<[^>]+>", " ", t))
    out = []
    for x in re.split(r"[\n\r]+|(?<=[.。!?])\s+(?=[가-힣A-Z•·▪■\-])", t):
        x = re.sub(r"\s+", " ", x).strip()
        if x:
            out.append(x)
    return out


def norm(x):
    return re.sub(r"\W+", "", x).lower()


def common_lines(jobs):
    """회사마다 공고 여러 건에 똑같이 있는 줄."""
    seen = defaultdict(Counter)
    for j in jobs:
        for k in {norm(x) for x in lines(j.get("description"))}:
            if k:
                seen[j.get("companySlug")][k] += 1
    return {c: {k for k, n in v.items() if n >= BOILER} for c, v in seen.items()}


JOSA = re.compile(r"(으로|에서|에게|까지|부터|이며|하며|하고|하는|하여|한|할|된|되는|합니다|입니다|있는|있으신|을|를|은|는|이|가|의|에|와|과|도|로|및)$")


def stem(w):
    w = w.lower()
    x = JOSA.sub("", w)
    return x if len(x) >= 2 else w


def mark(w):
    """낱말 → 세 글자. 본문을 통째로 저장하지 않으려고 줄입니다."""
    return base64.b64encode(hashlib.md5(w.encode()).digest()[:3]).decode()[:3]


def words(rows):
    return {mark(stem(w)) for x in rows for w in re.findall(r"[가-힣]{2,}|[A-Za-z][\w+#.]+|\d+|[぀-ヿ一-鿿]{2,}", x)}


def years(rows):
    return sorted({int(m.group(1)) for x in rows if ASK.search(x) for m in YEAR.finditer(x) if 0 < int(m.group(1)) <= 20})


def sign(job):
    """본문의 지문. 「연차|낱말들」"""
    rows = lines(job.get("description"))
    return ",".join(map(str, years(rows))) + "|" + "".join(sorted(words(rows)))


def parse(s):
    y, w = s.split("|")
    return y, {w[i:i + 3] for i in range(0, len(w), 3)}


def read_summaries():
    """지금 쓸 요약. 새 요약을 기다리는 공고는 옛 요약으로 채웁니다 (src/lib.js 와 같은 규칙)."""
    return {**(load("summaries-old.json", {}).get("old") or {}), **(load("summaries.json", {}).get("summaries") or {})}


def own_words(job, common):
    """회사 공통 문구를 뺀 낱말."""
    skip = common.get(job.get("companySlug")) or set()
    return words([x for x in lines(job.get("description")) if norm(x) not in skip])


def sum_words(s):
    return words([s.get("gist") or ""] + [x for f in ("duties", "quals", "prefs") for x in (s.get(f) or [])])


def verdict(base, job, summary, common):
    """다시 만들 까닭. 없으면 ''."""
    now = sign(job)
    if base == now:
        return ""
    (y0, w0), (y1, w1) = parse(base), parse(now)
    if len(w1) < 25 or len(w1) * 4 < len(w0):   # 본문을 제대로 못 받은 날은 판단하지 않습니다
        return ""
    if y0 != y1:
        return "연차"
    if len((w0 - w1) & sum_words(summary)) >= GONE:
        return "지워진 말"
    if len(own_words(job, common) - w0) >= NEW:
        return "새로 들어온 말"
    return ""


def title_mark(t):
    """제목의 지문. 띄어쓰기만 고친 것은 같은 제목입니다."""
    return hashlib.md5(re.sub(r"\s+", "", t or "").encode()).hexdigest()[:6]


def body_changed(base, job, common):
    """요약이 없는 공고의 본문이 달라졌나."""
    now = sign(job)
    if not base or base == now:
        return False
    (y0, w0), (y1, w1) = parse(base), parse(now)
    if len(w1) < 25 or len(w1) * 4 < len(w0):
        return False
    return y0 != y1 or len(own_words(job, common) - w0) >= NEW


def drop_reviewed(R, jobs, changed, all_ids):
    """본문이나 제목이 바뀐 공고의 읽고 적은 값을 지웁니다. 지운 수를 돌려줍니다."""
    titles = {j["id"]: j.get("title") for j in jobs}
    n = 0
    for i in list(R):
        v = R[i]
        if i not in all_ids:
            del R[i]
        elif i in changed or (i in titles and v.get("h") and v["h"] != title_mark(titles[i])):
            if set(v) <= {"co"}:
                continue
            R.pop(i)
            if v.get("co"):
                R[i] = {"co": v["co"]}
        else:
            continue
        n += 1
    return n


def save_reviewed(doc):
    """한 공고를 한 줄로 적습니다. 무엇이 지워졌는지 저장소에서 바로 보이게 하려는 것입니다."""
    rows = [json.dumps(k, ensure_ascii=False) + ": " + json.dumps(v, ensure_ascii=False, separators=(",", ":"))
            for k, v in doc["jobs"].items()]
    head = ",\n".join(json.dumps(k, ensure_ascii=False) + ": " + json.dumps(v, ensure_ascii=False)
                      for k, v in doc.items() if k != "jobs")
    (DATA / "reviewed.json").write_text(
        "{\n" + head + ',\n"jobs": {\n' + ",\n".join(rows) + "\n}\n}\n", encoding="utf-8")


HEADS = ("지원", "우대", "자격", "담당", "전형")


def unglue(s, job):
    """「시스템 기획 지원」 → 「시스템 기획」. 본문 다음 줄의 머리글 「지원자격」의 앞 낱말이 업무 끝에 붙은 것을 뗍니다.

    2027-01-01 에 34건이 그랬습니다. 직접 하는 일이 거드는 일처럼 읽혔습니다.
    """
    rows = [(norm(x), x) for x in re.split(r"[\n\r]+", "\n".join(lines(job.get("description")))) if norm(x)]
    n = 0
    for f in ("duties", "quals", "prefs"):
        for k, x in enumerate(s.get(f) or []):
            head, _, last = x.rpartition(" ")
            if last not in HEADS or len(norm(head)) < 6:
                continue
            tail = norm(head)[-10:]
            if any(a.endswith(tail) and b.startswith(last) and len(b) < 24 for (a, _), (b, _) in zip(rows, rows[1:])) \
                    and not any(tail + last in a for a, _ in rows):
                s[f][k] = head
                n += 1
    return n


def plain_gist(gist, company=""):
    """「…할 디자이너를 찾는 자리.」·「…를 채용한다.」 → 「…할 디자이너」. 한 줄 요약의 끝맺음을 다른 공고와 같게 합니다.

    2027-01-01 에 300여 건이 이런 문장이었습니다. 뜻은 그대로 두고 끝만 뗍니다.
    """
    t, tail = gist.strip(), ""
    p = re.search(r"(니다|는다|한다|자리|공고|역할|업무)\.?\s*(\([^()]*\))\.?$", t)
    if p:
        t, tail = t[:p.start(2)].rstrip(), " " + p.group(2)
    t = t.rstrip(". ")
    at = r"((?: \S+| \S+ \S*\d\S*센터| \S+ 사업장)에서)?"
    place = lambda m: f" ({m.group(1).strip()[:-2]})" if m.group(1) else ""
    cut = re.sub(rf"[을를]{at} (?:대규모로 )?(?:(?:찾는|채용하는) (?:자리|공고)|채용(?:한다|합니다)|뽑는다)$", place, t)
    if cut != t:
        # 「쿠팡이 … 담당할 분석가」는 끝을 떼면 앞뒤가 맞지 않아 「쿠팡에서 …」로 바꿉니다
        m = re.match(r"(.{2,24}?)[이가] (?=\S)", cut)
        who = norm(m.group(1)) if m else ""
        name = m.group(0)[:-1] if m else ""      # 「쿠팡페이 결제」의 「이」는 조사가 아닙니다
        if who and company and (who in norm(company) or norm(company) in who) and not re.search(r"(?:페이|플레이|토이|바이|웨이|웹이)$", name):
            cut = f"{m.group(1)}에서 {cut[m.end():]}"
    cut = re.sub(r"(?<=[^는할한된될인 ]) (?:업무|역할)입니다$", "", cut)
    return re.sub(r"(업무|역할)입니다$", r"\1", cut) + tail


def load(name, default):
    p = DATA / name
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else default


def save(name, doc, **kw):
    (DATA / name).write_text(json.dumps(doc, ensure_ascii=False, **kw) + "\n", encoding="utf-8")


def main():
    dry = "--dry-run" in sys.argv
    raw = load("jobs.json", {"jobs": []})
    jobs = [j for j in raw["jobs"] if not j.get("goneAt")]
    doc = load("summaries.json", {"summaries": {}})
    S = doc["summaries"]
    base = load("summary-base.json", {"base": {}})
    B = base["base"]
    old = load("summaries-old.json", {"old": {}})
    O = old["old"]
    rev = load("reviewed.json", {"jobs": {}})
    R = rev["jobs"]

    glued = sum(unglue(S[j["id"]], j) for j in jobs if j["id"] in S and not S[j["id"]].get("skip"))
    for j in jobs:
        s = S.get(j["id"])
        if s and s.get("gist"):
            s["gist"] = plain_gist(s["gist"], j.get("company") or "")

    common = common_lines(jobs)
    all_ids = {j["id"] for j in raw["jobs"]}
    moves = []
    changed = set()
    for j in jobs:
        i = j["id"]
        now = sign(j)
        if i not in S:
            if i in R and body_changed(B.get(i), j, common):
                changed.add(i)
            B[i] = now          # 다음 요약은 이 본문으로 만듭니다
            continue
        if i not in B:
            B[i] = now          # 지문이 없던 공고는 지금을 기준으로 삼습니다
            continue
        why = verdict(B[i], j, S[i], common)
        if why:
            changed.add(i)
            moves.append((0 if why == "연차" else 1, i, why, now))
    moves.sort()
    for _, i, why, now in moves[:MAX]:
        O[i] = S.pop(i)
        B[i] = now
    done = [i for i in O if i in S or i not in all_ids]
    for i in done:
        del O[i]
    for i in [i for i in B if i not in all_ids]:
        del B[i]

    gone = drop_reviewed(R, jobs, changed, all_ids)

    n = min(len(moves), MAX)
    print(f"  · 회사가 고친 공고의 요약 {n}건을 다시 만들게 합니다"
          + (f" (다음 회차로 미룬 것 {len(moves) - n}건)" if len(moves) > n else "")
          + f" · 새 요약을 기다리는 공고 {len(O)}건")
    for _, i, why, _ in moves[:MAX][:10]:
        print(f"      {why}  {i}")
    if glued:
        print(f"  · 다음 머리글이 붙은 요약 {glued}곳을 바로잡습니다")
    if gone:
        print(f"  · 본문이나 제목이 바뀌었거나 내린 공고의 읽고 적은 값 {gone}건을 지웁니다")
    if dry:
        return
    if gone:
        save_reviewed(rev)
    save("summaries-old.json", old, indent=1)
    save("summary-base.json", base, indent=0)
    if n:
        save("summaries.json", doc, indent=1)


if __name__ == "__main__":
    main()
