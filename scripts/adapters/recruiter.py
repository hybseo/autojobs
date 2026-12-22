# -*- coding: utf-8 -*-
"""
인크루트 '리크루터' ATS 수집기.
국내 자동차부품 대기업 다수가 이걸 씁니다.

  목록  POST https://api-recruiter.recruiter.co.kr/position/v1/jobflex
  상세  GET  https://api-recruiter.recruiter.co.kr/position/v2/jobflex/{positionSn}

인증 토큰은 필요 없습니다. 대신 함정이 두 개 있으니 반드시 지킬 것.

함정 1 — prefix 헤더
  없으면 무조건 500 입니다. 기업 식별자 역할을 합니다.

함정 2 — 접수중 판별
  submissionStatus == "IN_SUBMISSION" 인 것만 접수중입니다.
  openStatus 는 접수중을 뜻하지 않습니다. 마감된 지 수백 일 지난 공고도 OPEN 입니다.
  이걸 잘못 쓰면 33건이어야 할 목록이 365건으로 부풀어 오릅니다.
  아래에서 서버 필터와 파이썬 필터를 이중으로 거는 이유입니다.

구버전(appsite) 사이트에 대하여
-------------------------------
리크루터에는 두 가지 화면이 있습니다.

  새 버전  {code}.recruiter.co.kr/career/home       → 이 어댑터가 쓰는 API 가 통함
  구버전   {code}.recruiter.co.kr/appsite/company/  → 같은 API 가 HTTP 400

구버전은 서버가 HTML 을 완성해 보냅니다. 별도 API 호출이 없습니다.
2026-09-04 가온전선에서 확인한 구조는 이렇습니다.

  <li>
    <a href="/app/jobnotice/view?systemKindCode=...&jobnoticeSn=...">
      <span class="state state-3">마감</span>
      <span class="date">2026/07/23 ~ 2026/08/03</span>
      <span class="title">'26년 3분기 인턴사원 수시채용</span>
    </a>
  </li>

  state-3 이 마감입니다. 접수중은 다른 번호를 쓸 텐데 확인하지 못했습니다.
  가온전선의 공고가 그 시점에 전부 마감이었기 때문입니다.

지금 이 구조를 지원하지 않는 이유
  대상이 가온전선 하나뿐이고 접수중 공고가 0건이라, 만들어도 검증할
  실제 데이터가 없습니다. 접수중 공고가 있는 구버전 사이트를 만나면
  그때 만드세요. 위 구조 그대로면 30분이면 됩니다.

구버전이 아닌데도 400 이 나는 경우
  효성·고려아연은 appsite 경로에도 목록이 없습니다. 회사가 자체 화면을
  붙인 경우로, 구버전 어댑터로도 해결되지 않습니다.
  고려아연은 "게시된 디자인을 찾을 수 없습니다" 라는 응답을 줍니다.
"""
import json
import time
import html
import re
import urllib.error
import urllib.request

import net

API = "https://api-recruiter.recruiter.co.kr"

# API 가 주는 careerType → 화면 표기.
# 표에 없는 값이 그대로 새어 나가면 구직자 화면에 "NONE" 같은 영문이 필터로 뜹니다.
# 실제로 그런 일이 있었습니다. 모르는 값은 아래 _career() 에서 "무관" 으로 접습니다.
CAREER = {"CAREER": "경력", "NEW": "신입", "NEW_CAREER": "신입/경력",
          "ANY": "무관", "FIELD_DIFFERENCE": "분야별상이",
          "NONE": "무관"}


def _affiliate(title, fallback):
    """공고 제목 앞 대괄호에서 계열사명을 꺼냅니다.

    그룹 통합 채용을 리크루터로 하는 곳이 있습니다. HL그룹이 그런데,
    항목 하나에 HL만도·HL클레무브·HL로보틱스가 함께 들어옵니다.
    그대로 두면 화면에 전부 "HL그룹" 으로 나와 어느 회사인지 알 수 없습니다.

      [HL로보틱스] 자율주행로봇 SW/HW 개발 …  →  HL로보틱스

    companies.json 에 "splitByTitle": true 를 넣은 항목에만 적용합니다.
    일반 기업은 제목에 대괄호로 사업부를 적기도 해서, 그것까지 회사명으로
    바꾸면 엉뚱해집니다.
    """
    m = re.match(r"\s*\[([^\]]{2,20})\]", title or "")
    if not m:
        return fallback
    v = m.group(1).strip()
    # 직무·전형 표기는 계열사가 아닙니다.
    if re.search(r"채용|모집|공고|신입|경력|인턴|R&D|영업|생산|구매|품질", v):
        return fallback
    return v


def _career(v):
    """모르는 값이나 빈 값은 '무관' 으로 봅니다. 조건을 안 정한 공고입니다."""
    return CAREER.get(v, "무관")


def _host(prefix):
    """prefix 헤더에 넣을 호스트.

    리크루터는 자체 도메인을 붙일 수 있습니다. 그 경우 헤더에도 그 도메인을
    그대로 넣어야 합니다. 회사 코드만 넣으면 HTTP 400 이 옵니다.
    실제로 파두(careers.fadu.io)·고려아연(careers.koreazinc.co.kr) 등
    네 곳이 그래서 실패했습니다.

    companies.json 에 "domain" 을 적으면 그 값을 씁니다.
      "code": "fadu", "domain": "careers.fadu.io"
    """
    p = (prefix or "").strip()
    if "." in p:                      # 이미 도메인 형태면 그대로
        return p.replace("https://", "").replace("http://", "").rstrip("/")
    return f"{p}.recruiter.co.kr"


def _post(path, prefix, body):
    """목록을 받아옵니다. 일시적 실패는 몇 초 쉬었다 다시 시도합니다.

    HTTP 400 은 재시도하지 않습니다. 그건 그 회사가 리크루터를 쓰지만
    자체 화면을 붙인 경우라 몇 번을 걸어도 같습니다(효성중공업·탑코미디어·
    엠앤씨솔루션). 시간 초과나 연결 오류만 다시 걸어봅니다.
    """
    req = urllib.request.Request(
        API + path, method="POST",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "prefix": _host(prefix)})
    last = None
    for i in range(3):
        try:
            with net.urlopen(req, timeout=25) as r:
                return json.load(r)
        except urllib.error.HTTPError:
            raise                      # 400·404 는 다시 걸어도 같습니다.
        except Exception as e:
            last = e
            if i < 2:
                time.sleep(2 + i * 2)
    raise last


def _get(path, prefix):
    req = urllib.request.Request(
        API + path, headers={"prefix": _host(prefix)})
    with net.urlopen(req, timeout=20, conn=True) as r:
        return json.load(r)


def list_open(prefix):
    """접수중 공고 목록. probe 용으로 밖에서도 씁니다."""
    out, page = [], 1
    while page <= 10:
        j = _post("/position/v1/jobflex", prefix, {
            "pageableRq": {"page": page, "size": 100, "sort": ["END_DATE_TIME"]},
            "filter": {"keyword": "", "tagSnList": [], "jobGroupSnList": [],
                       "careerTypeList": [], "regionSnList": [],
                       # 요청 단계에서 상태로 거르지 않습니다.
                       #
                       # 컴투스에서 이상한 일이 있었습니다. 필터를 비우면 60건이
                       # 오고 그중 48건이 IN_SUBMISSION 인데, 같은 값으로 요청하면
                       # 1건만 왔습니다. 서버 쪽 필터가 응답의 상태값과 다르게
                       # 동작합니다. 사이트 화면에는 10건 이상이 보이는데 우리는
                       # "2026 인재 DB" 하나만 수집하고 있었습니다.
                       #
                       # 전부 받아서 아래 줄에서 우리가 거릅니다. 어차피 응답에서
                       # 한 번 더 확인하고 있었으므로 결과는 같고, 서버 필터가
                       # 회사마다 다르게 동작하는 위험만 사라집니다.
                       "submissionStatusList": [],
                       "openStatusList": [], "resumeLanguageTypeList": []}})
        out += [x for x in j.get("list", []) if x.get("submissionStatus") == "IN_SUBMISSION"]
        pg = j.get("pagination") or {}
        if page >= pg.get("totalPages", 1):
            break
        page += 1
        time.sleep(0.3)
    return out


def strip_html(s):
    s = re.sub(r"<br\s*/?>", "\n", s or "", flags=re.I)
    s = re.sub(r"</(p|div|li|tr|h\d)>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    return re.sub(r"\n{2,}", "\n", html.unescape(s)).strip()


def fetch(company):
    """companies.json 항목 하나를 받아 공고 리스트를 돌려줍니다."""
    name = company["name"]
    slug = company["slug"]
    # 자체 도메인이 있으면 그것을 씁니다. 없으면 code 로 조립합니다.
    prefix = (company.get("domain") or "").strip() or company["code"]

    rows = list_open(prefix)

    jobs, seen = [], {}
    for x in rows:
        sn = x["positionSn"]
        key = f"{prefix}-{sn}"
        seen[key] = seen.get(key, 0) + 1
        jid = key if seen[key] == 1 else f"{key}-{seen[key]}"

        try:
            d = _get(f"/position/v2/jobflex/{sn}", prefix)
            raw = d.get("jobDescription") or ""
        except Exception:
            raw = ""

        text = strip_html(raw)
        # 본문이 이미지 한 장뿐인 공고는 세부 직무를 읽을 수 없습니다.
        # 억지로 분해하지 않고 원문으로 보냅니다.
        image_only = len(text) < 50 and "<img" in raw.lower()

        jobs.append({
            "id": jid,
            "unit": "공고",
            "company": (_affiliate(x.get("title") or "", name)
                        if company.get("splitByTitle") else name),
            "companySlug": slug,
            "title": x["title"],
            "location": "",
            "career": _career(x.get("careerType")),
            "postedAt": (x.get("startDateTime") or "")[:10],
            "closesAt": (x.get("endDateTime") or "")[:10],
            "dday": x.get("dday"),
            "multiRole": image_only,
            "sourceTitle": "",
            "sourceUrl": f"https://{prefix}.recruiter.co.kr/career/jobs/{sn}",
            # 본문이 있으면 상세 페이지와 JobPosting 스키마가 생성됩니다.
            "description": raw if not image_only else "",
        })
        time.sleep(0.2)

    return jobs
