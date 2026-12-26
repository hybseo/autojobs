"""근무지 칸 조사용 1회성 스크립트 (loc-work 브랜치 전용, main 에 넣지 않습니다)."""
import collections, json, re, sys, os
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import net, adapters
C = {c["slug"]: c for c in json.loads(Path("src/data/companies.json").read_text())["companies"]}
KEY = re.compile(r"loc(?!al(e|D))|place|area|region|addr|wkp|workp|지역|근무", re.I)
VAL = re.compile(r"서울|경기|부산|인천|대전|충[북남청]|경[북남상]|전[북남라]|강원|제주|대구|광주|울산|세종|성남|판교|수원|화성")
got = []
_l, _ls = json.load, json.loads
def load(f, *a, **k):
    d = _l(f, *a, **k); got.append(d); return d
def loads(s, *a, **k):
    d = _ls(s, *a, **k); got.append(d); return d
def walk(o, p, out):
    if isinstance(o, dict):
        for k, v in o.items(): walk(v, p + "." + str(k), out)
    elif isinstance(o, list):
        for v in o[:200]: walk(v, p + "[]", out)
    elif o not in (None, "", False, [], {}):
        s = str(o); last = p.rsplit(".", 1)[-1]
        if KEY.search(p) and len(s) < 200 or (VAL.search(s) and len(s) < 90): out[p][s[:80]] += 1
for slug in sys.argv[1].split(","):
    c = C[slug]; got.clear(); net.reset(); json.load, json.loads = load, loads
    try: jobs = adapters.load(c["ats"]).fetch(c)
    except Exception as e: jobs = []; print("실패", type(e).__name__, str(e)[:200])
    json.load, json.loads = _l, _ls
    out = collections.defaultdict(collections.Counter)
    for d in got: walk(d, "", out)
    print(f"=== {slug} {c['ats']} 공고 {len(jobs)} · 근무지 있음 {sum(1 for j in jobs if j.get('location'))} · 응답 {len(got)}")
    for p, v in list(out.items())[:45]:
        print("   ", p[-90:], sum(v.values()), "|", " / ".join(f"{a}×{b}" for a, b in v.most_common(6))[:330])
