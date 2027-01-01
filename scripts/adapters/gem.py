# -*- coding: utf-8 -*-
"""
Gem(jobs.gem.com) 채용 사이트 수집기.

2026-12-22 대표님 지시: "마크비전은 https://jobs.gem.com/marqvision 여기야.
근데 글로벌 채용 사이트야. 여기서 서울을 골라내야해"

마크비전은 Greenhouse 게시판을 2026-12-08 무렵 닫고(모든 주소 404),
회사 홈페이지 채용 링크를 jobs.gem.com/marqvision 으로 바꿨습니다.

  목록·본문  POST https://jobs.gem.com/api/public/graphql/batch
             (Content-Type: application/json, 로그인·토큰 없음)
  채용 페이지 자신이 쓰는 공개 주소입니다. 2026-12-22 시험 수집(GitHub 서버)
  으로 아래 두 질의가 200 으로 오는 것을 확인했습니다.

    목록  oatsExternalJobPostings(boardId) → jobPostings
            { id extId title locations { name city isoCountry isRemote } }
    본문  oatsExternalJobPosting(boardId, extId) → { id title descriptionHtml }

code 는 채용 사이트 주소의 회사 부분입니다.
  https://jobs.gem.com/marqvision  →  code = "marqvision"

한국 공고만 담습니다
--------------------
글로벌 게시판이라 도쿄·샌프란시스코·런던 공고가 섞여 있습니다. 공고의
근무지(locations) 가운데 하나라도 isoCountry 가 "KOR" 이면 담습니다.
2026-12-22 확인한 한국 공고는 모두
  {"name": "Seoul, South Korea", "city": "Seoul", "isoCountry": "KOR"}
였습니다. 해외까지 원하면 companies.json 에 "overseas": true 를 넣으세요.

id 에 대하여
------------
Gem 의 extId 는 숫자인 경우 예전 Greenhouse 공고 번호와 같습니다
(4520609008 Senior Account Executive, 5475129008 Manager, Accounting APAC
가 양쪽에서 같은 번호로 확인됨). 같은 공고가 새 공고로 잡혀 요약·첫 등록일이
초기화되지 않도록 숫자면 예전 id(greenhouse-{code}-{번호}) 를 그대로 씁니다.
숫자가 아닌 extId 는 gem-{code}-{extId} 로 둡니다.

주의
----
- 게시일·마감일 칸은 확인하지 못했습니다(추측한 칸 이름은 400 오류).
  지어내지 않고 비워 둡니다. 상시채용으로 표시됩니다.
- 신입/경력 칸이 없어 "무관" 으로 둡니다.
"""
import json
import re
import time
import urllib.request

import abroad
import net

API = "https://jobs.gem.com/api/public/graphql/batch"
PAGE = "https://jobs.gem.com/{}/{}"

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 "
      "(+https://searchjob.co.kr job aggregator)")

Q_LIST = ("query JobBoardList($boardId: String!) { oatsExternalJobPostings"
          "(boardId: $boardId) { jobPostings { id extId title locations "
          "{ name city isoCountry isRemote } } } }")
Q_ONE = ("query ExternalJobPosting($boardId: String!, $extId: String!) { "
         "oatsExternalJobPosting(boardId: $boardId, extId: $extId) "
         "{ id title descriptionHtml } }")

CITY_KO = {"seoul": "서울", "busan": "부산", "incheon": "인천", "daejeon": "대전",
           "daegu": "대구", "gwangju": "광주", "ulsan": "울산", "sejong": "세종",
           "seongnam": "성남", "pangyo": "판교", "suwon": "수원"}


def _post(op, query, variables):
    body = json.dumps([{"operationName": op, "variables": variables,
                        "query": query}]).encode("utf-8")
    req = urllib.request.Request(API, data=body, method="POST", headers={
        "Content-Type": "application/json", "Accept": "application/json",
        "User-Agent": UA})
    with net.urlopen(req, timeout=25, conn=True) as r:
        data = json.load(r)
    one = data[0] if isinstance(data, list) and data else data
    if not isinstance(one, dict) or one.get("errors"):
        raise RuntimeError(f"Gem 응답 오류: {str(one)[:200]}")
    return one.get("data") or {}


def _korea_locs(p):
    return [l for l in (p.get("locations") or [])
            if isinstance(l, dict) and str(l.get("isoCountry") or "").upper() == "KOR"]


def _loc_text(locs):
    names = []
    for l in locs:
        city = str(l.get("city") or "").strip()
        t = CITY_KO.get(city.lower(), city) or str(l.get("name") or "").strip()
        if t and t not in names:
            names.append(t)
    return ", ".join(names)


def fetch(company):
    code = company["code"]
    overseas = bool(company.get("overseas"))
    data = _post("JobBoardList", Q_LIST, {"boardId": code})
    rows = ((data.get("oatsExternalJobPostings") or {}).get("jobPostings")) or []
    jobs = []
    for p in rows:
        if not isinstance(p, dict) or not p.get("extId"):
            continue
        ko = _korea_locs(p)
        if not ko and not overseas:
            continue
        ext = str(p["extId"])
        try:
            one = _post("ExternalJobPosting", Q_ONE,
                        {"boardId": code, "extId": ext})
            desc = str((one.get("oatsExternalJobPosting") or {})
                       .get("descriptionHtml") or "").strip()
        except Exception:
            desc = ""
        time.sleep(0.3)
        jid = (f"greenhouse-{code}-{ext}" if ext.isdigit()
               else f"gem-{code}-{re.sub(r'[^A-Za-z0-9_-]', '', ext)}")
        locs = ko or [l for l in (p.get("locations") or []) if isinstance(l, dict)]
        loc = _loc_text(locs)
        if not ko:
            raw = "; ".join(str(l.get("name") or l.get("city") or "").strip() for l in locs)
            desc, loc = abroad.body(raw, desc), abroad.place(raw)
        jobs.append({
            "id": jid,
            "unit": "공고",
            "company": company["name"],
            "companySlug": company["slug"],
            "title": str(p.get("title") or "").strip(),
            "location": loc,
            "career": "무관",
            "postedAt": "",
            "closesAt": "",
            "dday": None,
            "multiRole": False,
            "sourceTitle": "",
            "sourceUrl": PAGE.format(code, ext),
            "description": desc,
        })
    return jobs
