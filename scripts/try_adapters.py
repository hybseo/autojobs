# -*- coding: utf-8 -*-
"""
새로 붙일 기업을 공고갱신 전에 미리 돌려 보는 시험 도구입니다 (2026-11-26).
공고 데이터를 건드리지 않고 저장소에 아무것도 커밋하지 않습니다. 로그만 봅니다.

  python scripts/try_adapters.py                       후보 파일 전체
  python scripts/try_adapters.py --only hana-bank,kb-sec
  python scripts/try_adapters.py --dump "GET https://..." --dump "POST https://... {json}"
  python scripts/try_adapters.py --dump "PLACES robotis,boryung"   나인하이어 근무지 칸만 확인
  python scripts/try_adapters.py --dump "..." --relay   위 dump 를 중계로 보냄 (브라우저 머리글 없이, 최소 머리글만)

--relay 는 2026-12-15 추가: "머리글 없이 국내 서버만 거쳐도 되는지" 를
따로 확인하기 위한 것입니다. Sec-Fetch·Origin 같은 머리글을 빼고
User-Agent·Accept(·Content-Type) 만 채워 COLLECT_RELAY_URL 로 보냅니다.

왜 필요한가
-----------
공고갱신은 한 시간 반이 걸립니다. 회사를 넣고 갱신을 돌린 뒤에야 0건인 걸
알면 또 한 번 돌려야 합니다. 개발 컨테이너는 외부 사이트에 접속할 수 없어
여기서 미리 확인할 방법이 없었습니다.

★ 수집처에 막히면 서비스가 멈춥니다 (2026-12-26 대표님 지시)
-----------------------------------------------------------
그날 임시 스크립트로 여섯 회사를 동시에 열었다가 채용 시스템(그리팅)이 시험
서버를 막았습니다. 정규 수집은 무사했지만 다시 있어서는 안 됩니다.
  · 시험은 이 도구로만, 한 곳씩 차례로. 동시에 여는 스크립트를 만들지 않습니다.
  · 같은 채용 시스템은 한 번에 SAME_ATS_MAX 곳까지. 넘으면 시작하지 않습니다.
  · 403·429 가 한 번이라도 나오면 그 채용 시스템의 나머지는 열지 않습니다.
  · 공고 갱신이 도는 중에는 시험하지 않습니다 (.github/workflows/try.yml).

후보는 scripts/candidates.json 에 companies.json 과 같은 모양으로 적습니다.
여기서 공고가 실제로 잡히는 것을 본 뒤에 companies.json 으로 옮깁니다.
"""
import collections
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import adapters  # noqa: E402
import net  # noqa: E402

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")


SAME_ATS_MAX = 10      # 한 번 시험에 같은 채용 시스템을 여는 회사 수


def _why(url, e):
    """실패했을 때 원인을 가릴 단서를 더 찍습니다 (2026-12-22).

    HTTP 오류면 응답 머리글·본문 앞부분(차단 안내인지, 서버 고장인지),
    인증서 오류면 상대가 보낸 인증서의 발급자와 중간 인증서 주소를 봅니다.
    """
    if isinstance(e, urllib.error.HTTPError) and e.fp is not None:
        head = {k: v for k, v in e.headers.items() if k.lower() in ("server", "content-type", "via", "cf-ray", "location", "retry-after")}
        print(f"  머리글 {head}")
        print("  본문 " + " ".join(e.read(3000).decode("utf-8", "replace").split())[:1500])
    elif "CERTIFICATE" in str(e):
        import subprocess
        host = urllib.parse.urlsplit(url).netloc
        cmd = (f"echo | openssl s_client -connect {host}:443 -servername {host} -showcerts 2>/dev/null | "
               "tee /tmp/chain.txt | grep -E ' s:| i:|Verify return|Protocol'; "
               "openssl x509 -in /tmp/chain.txt -noout -subject -issuer -dates -ext authorityInfoAccess")
        print(subprocess.run(["bash", "-c", cmd], capture_output=True, text=True, timeout=40).stdout)


def dump(spec, via_relay=False):
    # 「GET 주소 ~~ 정규식」 이면 응답 전체 대신 맞는 곳 앞뒤 200자만 보여 줍니다.
    # 깃허브 로그는 아주 긴 한 줄을 잘라 버려서, 압축된 자바스크립트는 통째로 못 봅니다.
    pat = None
    if " ~~ " in spec:
        spec, pat = spec.split(" ~~ ", 1)
    parts = spec.strip().split(" ", 2)
    method, url = parts[0].upper(), parts[1]
    body = parts[2].encode("utf-8") if len(parts) > 2 else None
    head = {"User-Agent": UA, "Accept": "application/json, text/html, */*"}
    if body is not None:
        head["Content-Type"] = "application/json" if body[:1] in (b"{", b"[") else "application/x-www-form-urlencoded"
    print(f"=== DUMP {method} {url}" + (" (중계, 최소 머리글)" if via_relay else ""))
    if via_relay:
        # 2026-12-15: 헤더를 Sec-Fetch·Origin 없이 최소한만 채운 채로
        # 서울 중계를 거쳐 보냅니다. "머리글 없이 국내 서버만으로도
        # 되는지"를 직접 확인하기 위한 것으로, 평소 어댑터 코드와는
        # 무관한 1회성 진단입니다.
        import relay_client
        if not relay_client.relay_enabled():
            print("  ! COLLECT_RELAY_URL/COLLECT_RELAY_KEY 가 설정되지 않았습니다.")
            return
        try:
            if method == "POST":
                status, raw = relay_client.relay_post(url, head, body or b"", timeout=30)
            else:
                status, raw = relay_client.relay_get(url, head, timeout=30)
            txt = raw.decode("utf-8", "replace")
            print(f"status {status} · {len(raw)} bytes")
            if pat:
                import re
                for k, m in enumerate(re.finditer(pat, txt)):
                    if k >= 60:
                        break
                    print("  ~ " + txt[max(0, m.start() - 200):m.end() + 200].replace("\n", " "))
            else:
                for i in range(0, min(len(txt), 3000000), 3000):
                    print(txt[i:i + 3000])
        except Exception as e:
            print(f"오류 {type(e).__name__}: {str(e)[:300]}")
        return
    try:
        import http.cookiejar, ssl
        # 오래된 은행 서버는 예전 방식 TLS 재협상을 요구합니다(우리금융그룹 등).
        # 쿠키를 받아야 넘어가는 곳도 있습니다(IBK 채용 페이지의 302 반복).
        ctx = ssl.create_default_context()
        ctx.options |= getattr(ssl, "OP_LEGACY_SERVER_CONNECT", 0x4)
        opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()),
            urllib.request.HTTPSHandler(context=ctx))
        req = urllib.request.Request(url, data=body, headers=head, method=method)
        with opener.open(req, timeout=30) as r:
            raw = r.read()
            enc = r.headers.get_content_charset() or "utf-8"
            txt = raw.decode(enc, "replace")
            print(f"status {r.status} · {len(raw)} bytes · {r.headers.get('content-type')}")
            if pat:
                import re
                for k, m in enumerate(re.finditer(pat, txt)):
                    if k >= 60:
                        break
                    print("  ~ " + txt[max(0, m.start() - 200):m.end() + 200].replace("\n", " "))
            else:
                for i in range(0, min(len(txt), 3000000), 3000):
                    print(txt[i:i + 3000])
    except Exception as e:
        print(f"오류 {type(e).__name__}: {str(e)[:300]}")
        _why(url, e)


def places(slugs):
    """「PLACES robotis,boryung」 — 나인하이어 회사의 공고 목록만 받아 근무지 칸을 봅니다 (2027-01-01).

    공고 화면은 열지 않아 회사당 요청이 한두 번뿐입니다. 한 곳씩 차례로, 막히면 거기서 멈춥니다.
    """
    want = [s.strip() for s in slugs.split(",") if s.strip()]
    if len(want) > SAME_ATS_MAX:
        sys.exit(f"시험하지 않습니다: 한 번에 {SAME_ATS_MAX}곳까지입니다.")
    reg = Path(__file__).resolve().parent.parent / "src" / "data" / "companies.json"
    cos = {c["slug"]: c for c in json.loads(reg.read_text(encoding="utf-8"))["companies"]}
    nh = adapters.load("ninehire")
    for s in want:
        c = cos.get(s)
        if not c or c["ats"] != "ninehire":
            print(f"=== 건너뜀 {s} — 나인하이어 회사가 아닙니다")
            continue
        try:
            rows = nh.list_open(c, include_pool=bool(c.get("includePool")))
        except Exception as e:
            print(f"=== 멈춤 {s} — {type(e).__name__}: {str(e)[:300]}")
            return
        many = 0
        for x in rows:
            title = str(x.get("externalTitle") or x.get("title") or "").strip()
            raw = [[v.get("placeName"), v.get("addressName")] for v in x.get("jobLocations") or [] if isinstance(v, dict)]
            if len(raw) < 2:
                continue
            many += 1
            print("PLACEJSON " + json.dumps({"id": f"ninehire-{str(x.get('recruitmentId'))[:16]}", "title": title, "raw": raw,
                                             "location": nh._location(x.get("jobLocations"), c["name"], title)}, ensure_ascii=False))
        print(f"=== {s} 진행중 {len(rows)}건 · 근무지 두 곳 이상 {many}건")


def main():
    args = sys.argv[1:]
    dumps = [args[i + 1] for i, a in enumerate(args) if a == "--dump"]
    via_relay = "--relay" in args
    for d in dumps:
        if d == "HDAREAS":              # HD현대 목록의 근무지 칸 (목록 한 번만 받습니다)
            hd = adapters.load("hd")
            for x in hd.list_open():
                print("AREAJSON " + json.dumps({"id": str(x.get("recruitNoticeSn") or x.get("recruitNoticeId")), "title": x.get("recruitNoticeName"),
                      "sectors": [[s.get("companyName"), s.get("area")] for s in hd._sectors(x)]}, ensure_ascii=False))
        elif d.startswith("PLACES "):
            places(d[7:])
        else:
            dump(d, via_relay=via_relay)
    if dumps and "--cands" not in args and "--only" not in args:
        return
    only = None
    if "--only" in args:
        only = {s.strip() for s in args[args.index("--only") + 1].split(",") if s.strip()}
    src = Path(__file__).resolve().parent / "candidates.json"
    cands = json.loads(src.read_text(encoding="utf-8"))["companies"]
    # --only 에 적은 slug 가 후보에 없으면 이미 등록된 기업(companies.json)에서
    # 찾습니다 (2026-12-15). 등록 기업의 어댑터를 고친 뒤 공고갱신 전에
    # 시험해 보려고 넣었습니다. 후보 쪽이 먼저입니다.
    if only:
        have = {c["slug"] for c in cands}
        reg = Path(__file__).resolve().parent.parent / "src" / "data" / "companies.json"
        cands = cands + [c for c in json.loads(reg.read_text(encoding="utf-8"))["companies"]
                         if c["slug"] in only and c["slug"] not in have]
    todo = [c for c in cands if not only or c["slug"] in only]
    over = {a: n for a, n in collections.Counter(c["ats"] for c in todo).items() if n > SAME_ATS_MAX}
    if over:
        sys.exit(f"시험하지 않습니다: 같은 채용 시스템은 한 번에 {SAME_ATS_MAX}곳까지입니다 {over}. 나눠서 돌리세요.")
    total = 0
    refused = set()
    for c in todo:
        if c["ats"] in refused:
            print(f"=== 건너뜀 {c['name']} — 이 채용 시스템({c['ats']})이 접속을 거절해 더 열지 않습니다")
            continue
        print(f"=== TRY {c['name']} ({c['ats']} · {c['code']})")
        net.reset()
        try:
            got = adapters.load(c["ats"]).fetch(c)
        except Exception as e:
            print(f"  ! 실패 {type(e).__name__}: {str(e)[:400]}")
            if getattr(e, "code", None) in (403, 429) or "HTTP Error 403" in str(e) or "HTTP Error 429" in str(e):
                refused.add(c["ats"])
            continue
        total += len(got)
        cnt = collections.Counter(str(j.get("company")) for j in got)
        print(f"  → {len(got)}건 · 회사 {dict(cnt.most_common(12))}")
        img = sum(1 for j in got if j.get("multiRole"))
        body = sum(1 for j in got if j.get("description"))
        print(f"  본문 있음 {body} · 그림 공고 {img} · 둘 다 없음 {len(got) - body - img}")
        for j in got[:4]:
            print(f"    - {str(j.get('title'))[:60]} | {j.get('closesAt')} | {j.get('career')} | {str(j.get('sourceUrl'))[:110]} | 본문 {len(str(j.get('description') or ''))}자")
        if "--full" in args or only:
            # 요약용: --only 로 몇 곳만 돌릴 때는 공고 하나를 한 줄 JSON 으로 모두 찍습니다.
            # 본문은 글자만 남기고 8천 자에서 자릅니다. 깃허브 로그가 너무 길면 뒤가 잘려 나갑니다.
            import html as _h, re as _re
            for j in got:
                t = _re.sub(r"(?is)<(style|script)[^>]*>.*?</\1>", "", str(j.get("description") or ""))
                t = _re.sub(r"(?i)<br\s*/?>|</p>|</li>|</h\d>|</div>|</tr>", "\n", t)
                t = _re.sub(r"[ \t\xa0]+", " ", _h.unescape(_re.sub(r"<[^>]+>", " ", t)))
                t = _re.sub(r"\n\s*\n+", "\n", t).strip()[:8000]
                print("JOBJSON " + json.dumps({"id": j.get("id"), "company": j.get("company"), "title": j.get("title"),
                                               "closesAt": j.get("closesAt"), "multiRole": j.get("multiRole"),
                                               "location": j.get("location"), "text": t}, ensure_ascii=False))
    print(f"=== 합계 {total}건")


if __name__ == "__main__":
    main()
