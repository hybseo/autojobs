# -*- coding: utf-8 -*-
"""
바카티오 자체 채용 페이지 수집기.

2026-12-22 대표님 지시: "비카티오 채용 페이지는
https://vacatio.us/team#open-positions 이거야. 이거에 맞춰서 수정해서 수집해."

왜 바뀌었나
-----------
바카티오는 그리팅(vacatio.career.greetinghr.com)을 쓰다가 2026-12-19 부터
그 주소가 404 를 냅니다. 회사 홈페이지 안에 채용 페이지를 새로 만들었습니다.

  목록  GET https://vacatio.us/team
        id="open-positions" 영역에 줄마다 이런 모양이 있습니다 (서버가 완성해서 보냄).
          <a class="pos-main" href="/team/{slug}">
            <span class="pos-title">제목</span>
            <span class="pos-meta">직군 · 서울 · 정규직</span>
          </a>
  본문  GET https://vacatio.us/team/{slug}
        <script type="application/ld+json"> 안에 JobPosting 이 있습니다.
          title, description(HTML), datePosted, validThrough,
          employmentType, jobLocation.address(addressRegion "Seoul" 등)
        2026-12-22 시험 수집(GitHub 서버)으로 확인했습니다.

빼는 줄
-------
"바카티오 인재풀 등록"(slug talent-pool, 직군 "인재풀") 은 채용 공고가 아니라
인재풀 등록 창구라 뺍니다.

신입/경력
---------
pos-meta 의 마지막 칸이 "인턴" 이면 "신입" 으로 둡니다(그리팅 시절과 같은 값).
나머지는 회사가 경력 조건을 칸으로 주지 않아 "무관" 으로 둡니다. 지어내지 않습니다.
"""
import html
import json
import re
import time
import urllib.request

import net
from datetime import datetime, timedelta, timezone

BASE = "https://vacatio.us"
LIST = BASE + "/team"

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 "
      "(+https://searchjob.co.kr job aggregator)")

ROW = re.compile(
    r'<a[^>]+class="pos-main"[^>]+href="(?P<href>/team/[^"#?]+)"[^>]*>\s*'
    r'<span[^>]+class="pos-title"[^>]*>(?P<title>.*?)</span>\s*'
    r'<span[^>]+class="pos-meta"[^>]*>(?P<meta>.*?)</span>', re.S | re.I)
LDJSON = re.compile(
    r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', re.S | re.I)
SKIP_SLUG = {"talent-pool"}
SKIP_GROUP = {"인재풀"}
KST = timezone(timedelta(hours=9))


def _get(url):
    req = urllib.request.Request(url, headers={
        "Accept": "text/html", "User-Agent": UA,
        "Accept-Language": "ko-KR,ko;q=0.9"})
    with net.urlopen(req, timeout=25, conn=True) as r:
        return r.read().decode("utf-8", "replace")


def _text(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", s or ""))).strip()


def _rows(page):
    i = page.find('id="open-positions"')
    part = page[i:] if i >= 0 else page
    out, seen = [], set()
    for m in ROW.finditer(part):
        slug = m.group("href").rstrip("/").split("/")[-1]
        meta = [x.strip() for x in _text(m.group("meta")).split("·")]
        meta = [x for x in meta if x]
        if slug in seen or slug in SKIP_SLUG or (meta and meta[0] in SKIP_GROUP):
            continue
        seen.add(slug)
        out.append({"slug": slug, "title": _text(m.group("title")), "meta": meta})
    return out


def _posting(page):
    """상세 페이지의 JSON-LD 에서 JobPosting 하나를 꺼냅니다. 없으면 {}."""
    for raw in LDJSON.findall(page):
        try:
            data = json.loads(raw.strip())
        except Exception:
            continue
        items = data if isinstance(data, list) else [data]
        more = []
        for it in items:
            if isinstance(it, dict) and isinstance(it.get("@graph"), list):
                more += it["@graph"]
        for it in items + more:
            if isinstance(it, dict) and it.get("@type") == "JobPosting":
                return it
    return {}


def _date(v):
    m = re.match(r"(\d{4}-\d{2}-\d{2})", str(v or ""))
    return m.group(1) if m else ""


def _location(meta):
    # meta 는 [직군, 근무지, 고용형태] 순입니다. "서울" 이 든 칸을 근무지로 씁니다.
    for x in meta[1:]:
        if "서울" in x or "Seoul" in x:
            return x
    return ""


def fetch(company):
    name = company["name"]
    slug_co = company["slug"]
    rows = _rows(_get(LIST))
    if not rows:
        raise RuntimeError("채용 페이지(open-positions)에서 공고 줄을 찾지 못했습니다.")
    today = datetime.now(KST).date()
    jobs = []
    for r in rows:
        url = f"{BASE}/team/{r['slug']}"
        try:
            jp = _posting(_get(url))
        except Exception:
            jp = {}
        time.sleep(0.3)
        closes = _date(jp.get("validThrough"))
        dday = None
        if closes:
            dday = (datetime.strptime(closes, "%Y-%m-%d").date() - today).days
        meta = r["meta"]
        kind = meta[-1] if len(meta) >= 3 else ""
        desc = str(jp.get("description") or "").strip()
        jobs.append({
            "id": f"vacatio-{r['slug']}",
            "unit": "공고",
            "company": name,
            "companySlug": slug_co,
            "title": r["title"] or _text(jp.get("title")),
            "location": _location(meta),
            "career": "신입" if kind == "인턴" else "무관",
            "postedAt": _date(jp.get("datePosted")),
            "closesAt": closes,
            "dday": dday,
            "multiRole": False,
            "sourceTitle": "",
            "sourceUrl": url,
            "description": desc,
        })
    return jobs
