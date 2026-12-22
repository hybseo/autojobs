# -*- coding: utf-8 -*-
"""
씨앤씨인터내셔널 자체 채용 사이트(career.cnccosmetic.com) 수집기.

왜 바뀌었나
-----------
그리팅(cnccosmetic.career.greetinghr.com)을 쓰다가 2026-12-17 무렵 그 주소가
404 가 됐습니다. 회사 홈페이지(www.cnccosmetic.com)가 가리키는 채용 주소가
careersUrl = https://career.cnccosmetic.com/careers 로 바뀐 것을 2026-12-22 에
확인했습니다.

  목록  GET https://career.cnccosmetic.com/careers/jobs
          <a class="job" href="/careers/jobs/T26-0085" data-group="영업"
             data-career="신입" data-site="R&I센터(수원)" ...>
            <p class="t">제목</p> ... </a>
        서버가 완성해서 보내고 쪽 나눔이 없습니다. 2026-12-22 확인 16줄.
  본문  GET https://career.cnccosmetic.com/careers/jobs/{번호}
          <div class="jd">본문(줄바꿈 문자로 줄을 나눔)</div>
          <div class="r"><span>마감기한</span><div>채용 시 마감</div></div>
          <div class="r"><span>근무지</span><div>이름<small>주소</small></div></div>

robots.txt (2026-12-22 확인)
----------------------------
  Disallow: /a/ , /p/ , /careers/jobs/*/apply
목록과 상세는 허용입니다. 지원 주소(/apply)는 요청하지 않습니다.

본문이 그림 한 장(<div class="jdi"><img ...>)인 공고가 섞여 있습니다(2026-12-22
15건 중 5건). 글자가 없으니 본문은 비우고 multiRole 로 표시해 원문으로 보냅니다.

빼는 줄
-------
직군(data-group)이 "인재풀" 인 줄(P26-01 "[상시] 생산 현장직 인재풀 등록")은
지금 난 자리가 아니라 이력서 등록 창구라 뺍니다. 그리팅 어댑터와 같은 기준입니다.

신입/경력
---------
data-career 가 "신입"·"경력"·"경력 무관" 이거나 비어 있습니다. 비어 있으면
지어내지 않고 "무관" 으로 둡니다.
"""
import html
import re
import time
import urllib.request
from datetime import datetime, timedelta, timezone

import net

BASE = "https://career.cnccosmetic.com"
LIST = BASE + "/careers/jobs"
KST = timezone(timedelta(hours=9))

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 "
      "(+https://searchjob.co.kr job aggregator)")

ROW = re.compile(r'<a class="job"([^>]*)>(.*?)</a>', re.S)
ATTR = re.compile(r'([\w-]+)="([^"]*)"')
TITLE = re.compile(r'<p class="t">(.*?)</p>', re.S)
BODY = re.compile(r'<div class="jd">(.*?)</div>\s*</article>', re.S)
IMAGE = re.compile(r'<div class="jdi">\s*<img ', re.S)
INFO = re.compile(r'<div class="r"><span>([^<]+)</span><div>(.*?)</div></div>', re.S)
SMALL = re.compile(r"<small>(.*?)</small>", re.S)
SIDO = {"서울특별시": "서울", "경기도": "경기", "인천광역시": "인천"}


def _get(url):
    req = urllib.request.Request(url, headers={
        "User-Agent": UA, "Accept": "text/html",
        "Accept-Language": "ko-KR,ko;q=0.9"})
    with net.urlopen(req, timeout=25, conn=True) as r:
        return r.read().decode("utf-8", "replace")


def _text(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def _rows(page):
    out = []
    for attrs, inner in ROW.findall(page):
        a = {k: html.unescape(v).strip() for k, v in ATTR.findall(attrs)}
        m = TITLE.search(inner)
        no = a.get("href", "").rstrip("/").split("/")[-1]
        if not m or not re.fullmatch(r"[A-Za-z0-9-]+", no):
            continue
        out.append({"no": no, "title": _text(m.group(1)),
                    "group": a.get("data-group", ""), "career": a.get("data-career", "")})
    return out


def _location(info):
    """'경기도 수원시 영통구 …' → '경기 수원'. 주소가 없으면 비웁니다."""
    raw = info.get("근무지", "")
    m = SMALL.search(raw)
    if not m:       # "서울(위워크)" 처럼 주소 없이 이름만 있는 곳
        return "서울" if _text(raw).startswith("서울") else ""
    words = _text(m.group(1)).split()
    if not words or words[0] not in SIDO:
        return ""
    sido = SIDO[words[0]]
    if len(words) > 1 and re.search(r"[시군구]$", words[1]):
        return f"{sido} {re.sub(r'시$', '', words[1])}"
    return sido


def _date(v):
    m = re.search(r"(\d{4})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})", _text(v))
    return f"{m[1]}-{int(m[2]):02d}-{int(m[3]):02d}" if m else ""


def _body(page):
    m = BODY.search(page)
    # 본문은 줄바꿈 문자로만 줄을 나눕니다(화면은 pre-wrap). 그대로 두면 한 줄로 붙습니다.
    return re.sub(r"\r?\n", "<br>\n", m.group(1).strip()) if m else ""


def fetch(company):
    rows = _rows(_get(LIST))
    if not rows:
        raise RuntimeError("채용 목록에서 공고 줄(a.job)을 찾지 못했습니다. 화면 구조가 바뀐 것 같습니다.")
    today = datetime.now(KST).date()
    jobs = []
    for r in rows:
        if r["group"] == "인재풀":
            continue
        url = f"{LIST}/{r['no']}"
        try:
            page = _get(url)
        except Exception as e:
            print(f"      · {company['name']} {r['no']} 본문 실패: {str(e)[:80]}")
            page = ""
        time.sleep(0.3)
        info = {_text(k): v for k, v in INFO.findall(page)}
        closes = _date(info.get("마감기한"))
        jobs.append({
            "id": f"cnccosmetic-{r['no']}",
            "unit": "공고",
            "company": company["name"],
            "companySlug": company["slug"],
            "title": r["title"],
            "location": _location(info),
            "career": r["career"] if r["career"] in ("신입", "경력") else "무관",
            "postedAt": "",
            "closesAt": closes,
            "dday": (datetime.strptime(closes, "%Y-%m-%d").date() - today).days if closes else None,
            "multiRole": bool(IMAGE.search(page)),
            "sourceTitle": "",
            "sourceUrl": url,
            "description": _body(page),
        })
    return jobs
