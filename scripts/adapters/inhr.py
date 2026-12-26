# -*- coding: utf-8 -*-
"""
inhr(careerlink) 채용 사이트 수집기.

목록  POST https://api.inhr.co.kr/v1/recruit/jd/list
원문  https://{회사}.careerlink.kr/jobs/{rcrtNo}

동진쎄미켐이 이걸 씁니다. 회사마다 {회사}.careerlink.kr 주소를 받고,
데이터는 모두 api.inhr.co.kr 한 곳에서 옵니다.

code 는 두 값을 쉼표로 붙여 적습니다
--------------------------------------
    "code": "CO202504082484,dongjin"
             ↑ 회사번호(coNo)      ↑ 사이트 이름

앞은 API 에 보낼 회사번호, 뒤는 원문 주소를 만들 하위도메인입니다.
둘 다 필요합니다. 회사번호만으로는 공고 주소를 만들 수 없습니다.

회사번호 찾는 법
    1. {회사}.careerlink.kr 을 엽니다
    2. 개발자도구 Network 에서 jd/list 요청을 찾습니다
    3. 요청 본문의 coNo 값이 그것입니다

careerlink.kr 주소로 api.inhr.co.kr 을 부르지 마세요
-----------------------------------------------------
dongjin.careerlink.kr/v1/recruit/jd/list 로 부르면 404 입니다.
화면은 careerlink 주소를 쓰지만 실제 데이터는 api.inhr.co.kr 에서
옵니다. 처음에 이걸 몰라 헤맸습니다.

빈 본문을 보내면 400 입니다
---------------------------
coNo 가 없으면 400 이 떨어집니다. 어느 회사인지 알려주지 않으면
서버가 답할 수 없습니다. 인증 토큰은 필요 없습니다.

본문에 대하여
------------
2026-09-10 동진쎄미켐 확인 기준 rcrtCntn 이 이미지 한 장뿐이었습니다.

    <p><img src="https://img.inhr.co.kr/.../CONTENT_IMAGE/....png"></p>

태그를 걷어내면 글자가 0자입니다. 글자를 읽을 수 없으므로 원문으로
보냅니다. 나중에 텍스트 본문을 쓰는 회사가 생기면 아래 판정이
자동으로 처리합니다.

상시채용에 대하여
-----------------
"생산직 인재 POOL" 처럼 마감일(rcrtAcptEndDtm)이 없는 공고가 있습니다.
비워 두면 사이트가 상시채용으로 표시합니다.

응답 구조 (2026-09-10 실제 확인)
--------------------------------
{ "code": "0000", "message": "성공",
  "data": { "rcrtList": [ ... ] } }

    rcrtNo           RC20260831033832   공고 번호. 원문 주소에 들어갑니다
    coNm             동진쎄미켐          회사명
    rcrtNm                              공고 제목
    carrTypeGbcdNm   무관               경력 구분
    hireTypeGbcdNm   정규직             고용형태
    rcrtAcptStrtDtm  2026-09-01 00:00:00  접수 시작
    rcrtAcptEndDtm   2026-09-10 23:59:59  접수 마감. 없으면 상시
    rcrtCntn                            본문 HTML
"""
import html
import json
import re
import time
import urllib.error
import urllib.request

import net
from loc_normalize import normalize_location

API = "https://api.inhr.co.kr/v1/recruit/jd/list"

# 그룹 통합 채용. 계열사 공고를 한 번에 줍니다.
#
# 현대그룹이 이걸 씁니다. hyundaimovex.careerlink.kr 처럼 계열사마다
# 주소가 따로 있지만, 어느 주소로 들어가도 그룹 전체 공고가 보입니다.
# 그 목록은 회사 번호(coNo)가 아니라 그룹 번호(grpCoNo)로 부릅니다.
#
#   coNo      CO202308020183   현대무벡스 자체 번호. 이걸로 부르면 0건
#   grpCoNo   CO202308020182   현대그룹 번호. 이걸로 불러야 전체가 옴
#
# 두 번호가 끝자리 하나 차이라 헷갈리기 쉽습니다. 그룹 번호는 페이지
# __NEXT_DATA__ 안의 "grpCoNo" 값입니다. 2026-09-21 에 회사 번호로
# 불렀다가 빈 목록을 받은 적이 있습니다.
#
# 요청 본문에 grpCoNo 가 없으면 400 (code E001) 입니다.
API_GROUP = "https://api.inhr.co.kr/v1/recruit/afco/jd/list"
SITE = "https://{}.careerlink.kr/jobs/{}"

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 "
      "(+https://searchjob.co.kr job aggregator)")

# carrTypeGbcdNm 이 한글로 그대로 옵니다. 표에 없으면 "무관" 으로 접습니다.
CAREER = {"경력": "경력", "신입": "신입", "무관": "무관",
          "신입/경력": "신입/경력", "경력무관": "무관", "인턴": "무관"}


# 접속 대기표 (2026-11-26, KB국민은행 kbstar.careerlink.kr 에서 확인)
#
# 일부 회사는 목록을 부르면 {"code":"V001","message":"티켓을 발급해주세요"} 가 옵니다.
# 브라우저도 처음엔 똑같이 V001 을 받고, 바로 아래 순서를 밟습니다.
#   1) POST /v1/vwr/enter        헤더 x-vwr-target: 회사번호
#      → {"data":{"status":"enter","ticket":"...","waitingCnt":0}}
#   2) 목록을 다시 부름          헤더 x-vwr-ticket: 받은 표, x-vwr-target: 회사번호
# 방문자가 거치는 정상 순서 그대로입니다. 대기열을 건너뛰지 않습니다.
# 대기 중(status 가 enter 가 아님)이면 서버가 알려준 시간만큼 기다렸다 다시 묻고,
# 세 번 안에 차례가 안 오면 이번 회차는 넘깁니다.
VWR_ENTER = "https://api.inhr.co.kr/v1/vwr/enter"


def _ticket(co):
    for _ in range(3):
        req = urllib.request.Request(
            VWR_ENTER, method="POST", data=b"",
            headers={"Content-Type": "application/x-www-form-urlencoded",
                     "Accept": "application/json", "User-Agent": UA,
                     "x-vwr-target": co})
        with net.urlopen(req, timeout=25, conn=True) as r:
            d = (json.load(r) or {}).get("data") or {}
        if d.get("status") == "enter" and d.get("ticket"):
            return d["ticket"]
        wait = min(max(int(d.get("nextPollMs") or 3000), 1000), 15000) / 1000
        print(f"      · inhr({co}): 접속 대기 {d.get('waitingCnt')}명, {wait:.0f}초 뒤 다시 확인")
        time.sleep(wait)
    raise RuntimeError(f"inhr({co}): 접속 대기표를 받지 못했습니다(대기 중). 다음 회차에 다시 시도합니다.")


def _post(body, url=None, extra=None):
    """일시적 실패만 몇 초 쉬었다 다시 시도합니다."""
    head = {"Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": UA}
    head.update(extra or {})
    req = urllib.request.Request(
        url or API, method="POST", data=json.dumps(body).encode(),
        headers=head)
    last = None
    for i in range(3):
        try:
            with net.urlopen(req, timeout=25) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 400:
                raise RuntimeError(
                    "inhr: 400 입니다. code 앞자리에 회사번호(coNo)가 "
                    "제대로 들어갔는지 확인하세요.") from None
            raise
        except Exception as e:
            last = e
            if i < 2:
                time.sleep(2 + i * 2)
    raise last


def _split_code(code):
    """'CO202504082484,dongjin' → ('CO202504082484', 'dongjin')."""
    parts = [p.strip() for p in str(code or "").split(",")]
    co = parts[0] if parts else ""
    site = parts[1] if len(parts) > 1 else ""
    if not co:
        raise RuntimeError(
            "inhr: code 가 비어 있습니다. "
            "'회사번호,사이트이름' 형식으로 적으세요. "
            "예: CO202504082484,dongjin")
    return co, site


def _date(v):
    """'2026-09-10 23:59:59' → '2026-09-10'. 없으면 빈 문자열(상시채용)."""
    m = re.search(r"(\d{4})-(\d{2})-(\d{2})", str(v or ""))
    if not m:
        return ""
    # 먼 미래 날짜는 상시채용을 뜻하는 가짜 값입니다.
    if int(m.group(1)) >= 2100:
        return ""
    return m.group(0)


def strip_html(s):
    s = re.sub(r"<br\s*/?>", "\n", s or "", flags=re.I)
    s = re.sub(r"</(p|div|li|tr|h\d)>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    return re.sub(r"\n{2,}", "\n", html.unescape(s)).strip()


def list_open(code):
    """공고 목록. probe 용으로 밖에서도 씁니다.

    code 가 "grp:" 로 시작하면 그룹 통합 채용으로 봅니다.
        grp:CO202308020182   현대그룹 전체
    """
    if str(code or "").strip().startswith("grp:"):
        grp = str(code).strip()[4:].split(",")[0].strip()
        j = _post({"grpCoNo": grp}, url=API_GROUP)
        if str(j.get("code")) != "0000":
            print(f"  ! inhr(grp {grp}): 응답이 성공이 아닙니다. {j.get('message')}")
            return []
        rows = ((j.get("data") or {}).get("rcrtList")) or []
        if not rows:
            print(f"  ! inhr(grp {grp}): 공고 목록이 비어 있습니다. "
                  f"회사 번호가 아니라 그룹 번호(grpCoNo)인지 확인하세요.")
        return rows

    co, _ = _split_code(code)
    j = _post({"coNo": co, "pageNo": 1, "pageSize": 200})
    if str(j.get("code")) == "V001":
        # 대기표가 필요한 회사입니다. 위 _ticket() 설명 참고.
        tk = _ticket(co)
        j = _post({"coNo": co, "pageNo": 1, "pageSize": 200},
                  extra={"x-vwr-ticket": tk, "x-vwr-target": co})

    if str(j.get("code")) != "0000":
        print(f"  ! inhr({co}): 응답이 성공이 아닙니다. {j.get('message')}")
        return []

    rows = ((j.get("data") or {}).get("rcrtList")) or []
    if not rows:
        print(f"  ! inhr({co}): 공고 목록이 비어 있습니다. "
              f"회사번호가 맞는지 확인하세요.")
    return rows


def _place(v):
    """덧붙인 한 줄이 지명일 때만 근무지로 씁니다."""
    s = re.sub(r"\s*근무(지)?\s*$", "", re.sub(r"\s+", " ", str(v or "")).strip())
    return normalize_location(s) if s and len(s) <= 30 else ""


def fetch(company):
    """companies.json 항목 하나를 받아 공고 리스트를 돌려줍니다."""
    name = company["name"]
    slug = company["slug"]
    group = str(company["code"]).strip().startswith("grp:")
    if group:
        co, site = "", ""
    else:
        co, site = _split_code(company["code"])

    rows = list_open(company["code"])

    # 그룹이면 affiliates 에 적은 계열사만 담습니다.
    #
    # 현대그룹은 엘리베이터·물류자동화뿐 아니라 건설(현대아산)·호텔·
    # 연구원 공고도 같이 옵니다. 사이트가 다루는 산업에 맞는 계열사만
    # 고릅니다. SK·대웅과 같은 방식입니다. affiliates 가 없으면 전부 담습니다.
    want = [a.strip() for a in (company.get("affiliates") or []) if a.strip()]
    if group and want:
        before = len(rows)
        rows = [x for x in rows if (x.get("coNm") or "").strip() in want]
        print(f"      · 계열사 {len(want)}곳만 담습니다 ({before}건 중 {len(rows)}건)")

    jobs = []
    for x in rows:
        no = (x.get("rcrtNo") or "").strip()
        if not no:
            continue
        # 그룹 공고는 계열사마다 careerlink 주소가 다릅니다. 응답에 들어 있습니다.
        if group:
            site = (x.get("subDmn") or "").strip()

        raw = x.get("rcrtCntn") or ""
        text = strip_html(raw)
        # 본문이 이미지뿐인 공고가 많습니다. 글자를 읽을 수 없어 원문으로 보냅니다.
        image_only = len(text) < 50 and "<img" in raw.lower()

        # 정규직이 아니면 제목에 표시합니다.
        title = (x.get("rcrtNm") or "").strip()
        emp = (x.get("hireTypeGbcdNm") or "").strip()
        if emp and emp != "정규직" and emp not in title:
            title = f"{title} ({emp})"

        jobs.append({
            "id": f"inhr-{no}",
            "unit": "공고",
            # 회사명을 응답에서 그대로 씁니다. 계열사가 섞여 오는 곳이 있습니다.
            "company": (x.get("coNm") or name).strip(),
            "companySlug": slug,
            "title": title,
            # 근무지 칸이 따로 없습니다. 회사가 목록에 덧붙이는 한 줄(etcInf1)에
            # 「경기도 안성시」·「전북 군산시 근무」처럼 적는 곳이 있어 그것만 씁니다
            # (2026-12-26). 지명이 아니면 비웁니다. 지어내지 않습니다.
            "location": _place(x.get("etcInf1")),
            "career": CAREER.get((x.get("carrTypeGbcdNm") or "").strip(), "무관"),
            "postedAt": _date(x.get("rcrtAcptStrtDtm")),
            # 마감일이 없으면 상시채용으로 표시됩니다.
            "closesAt": _date(x.get("rcrtAcptEndDtm")),
            "dday": None,
            "multiRole": image_only,
            "sourceTitle": "",
            # 사이트 이름이 없으면 주소를 만들 수 없습니다. 그때는 목록으로 보냅니다.
            "sourceUrl": (SITE.format(site, no) if site
                          else (f"https://{co}.careerlink.kr/jobs" if co
                                else "https://careers.hyundaigroup.com")),
            "description": raw if not image_only else "",
        })

    return jobs
