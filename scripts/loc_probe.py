"""근무지 고침 확인용 1회성 스크립트 (loc-work 브랜치 전용, main 에 넣지 않습니다)."""
import collections, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import net, adapters, fetch_jobs as F
from concurrent.futures import ThreadPoolExecutor
C = {c["slug"]: c for c in json.loads(Path("src/data/companies.json").read_text())["companies"]}
OLD = {j["id"]: j for j in json.loads(Path("src/data/jobs.json").read_text())["jobs"] if not j.get("goneAt")}
def one(slug):
    c = C[slug]
    try: return slug, adapters.load(c["ats"]).fetch(c), ""
    except Exception as e: return slug, [], f"{type(e).__name__}: {str(e)[:150]}"
with ThreadPoolExecutor(6) as ex: res = list(ex.map(one, sys.argv[1].split(",")))
print("=== RESULT"); tot = collections.Counter()
for slug, jobs, err in res:
    n = collections.Counter(); regs = collections.Counter(); diff = collections.Counter()
    for j in jobs:
        raw = j.get("location"); new = F.clean_location(raw, j.get("company") or C[slug]["name"]); o = OLD.get(j["id"])
        old = (o or {}).get("location") or ""
        n["채움" if new and not old else "그대로" if new == old else "빔" if not new else "바뀜"] += 1
        if new and not old: regs[new] += 1
        if new and old and new.split()[0] != old.split()[0]: diff[f"{old}→{new} [{raw}] {j['title'][:24]}"] += 1
        if not new and not old: n["없음"] += 1
        if not new and old: diff[f"{old}→빈칸 [{raw}]"] += 1
        if j.get("sourceUrl") and slug == "shiftup": n["공고별주소"] += "/ko/o/" in j["sourceUrl"]
    tot.update(n); print(slug, C[slug]["ats"], len(jobs), dict(n), dict(regs.most_common(5)), err)
    for k, v in diff.most_common(4): print("      !", v, k)
print("합계", dict(tot))
