# -*- coding: utf-8 -*-
"""
레인보우로보틱스(rainbow-robotics.com) 채용 수집기.

목록  GET https://rainbow-robotics.com/채용/채용공고/
상세  https://rainbow-robotics.com/채용/채용공고/?mod=document&uid={번호}

협동로봇·휴머노이드. 코스닥. 삼성전자가 최대주주입니다.

요청 한 번이면 끝납니다
-----------------------
워드프레스에 KBoard 게시판을 얹은 구조라 서버가 HTML 을 완성해서 보냅니다.
공고 제목·부서·요약·근무지·경력·고용형태가 모두 그 안에 들어 있어
상세 페이지를 따로 읽지 않습니다.

주소에 한글이 들어갑니다
------------------------
경로가 /채용/채용공고/ 입니다. 퍼센트 인코딩해서 보내야 합니다.
아래 LIST_URL 에 인코딩된 형태로 적어 두었습니다. 브라우저 주소창에서
복사하면 이미 인코딩된 상태로 나옵니다.

화면 텍스트만 보고 판단하지 마세요
----------------------------------
이 페이지는 get_page_text 같은 도구로 읽으면 맨 아래 FAQ("채용 관련 문의는
어디로 하면 되나요?")만 잡힙니다. 공고 표가 <article> 밖에 있기 때문입니다.

2026-09-11 에 그것만 보고 "공고 없음" 으로 잘못 판단했습니다. 실제로는
10건이 멀쩡히 있었습니다. 서버 HTML 을 직접 받아서 확인하세요.

목록 구조 (2026-09-11 확인)
---------------------------
    <tr>
      <td class="kboard-list-title rb-job-title-cell" data-label="직무명">
        <a class="rb-job-link" href="...?mod=document&uid=146">
          <span class="rb-job-title-text">로봇 AI 플랫폼 SW 개발</span>
          <span class="rb-job-department">SW개발</span>
          <span class="rb-job-summary">로봇 백엔드 개발</span>
        </a>
      </td>
      <td class="rb-job-meta-cell rb-job-location-cell">판교</td>
      <td class="... rb-job-type-cell">경력</td>
      <td class="... rb-job-employment-cell">정규직</td>
      <td class="... rb-job-deadline-cell">채용 시까지</td>
    </tr>

첫 번째 rb-job-deadline-cell 은 표 머리글("마감일")입니다. 공고가 아닙니다.
아래에서는 제목이 있는 행만 담으므로 자연히 걸러집니다.

마감일에 대하여
--------------
2026-09-11 기준 10건 모두 "채용 시까지" 였습니다. 날짜가 아니므로
closesAt 을 비웁니다. 비우면 사이트가 상시채용으로 표시합니다.

나중에 날짜가 적힌 공고가 생기면 _date() 가 알아서 읽습니다.

페이지 나눔이 없습니다
----------------------
?pageid=2 를 붙여도 1쪽과 똑같은 내용이 옵니다. 한 화면에 전부 나옵니다.
공고가 늘어 나뉘기 시작하면 그때 페이지 처리를 넣으세요.
"""
import html
import re
import time
import urllib.error
import urllib.parse
import urllib.parse
import urllib.request

import net

BASE = "https://rainbow-robotics.com"
# /채용/채용공고/ 를 퍼센트 인코딩한 것입니다.
LIST_PATH = "/%EC%B1%84%EC%9A%A9/%EC%B1%84%EC%9A%A9%EA%B3%B5%EA%B3%A0/"
LIST_URL = BASE + LIST_PATH

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 "
      "(+https://searchjob.co.kr job aggregator)")

TITLE = re.compile(r'class="rb-job-title-text"[^>]*>(.*?)</span>', re.S | re.I)
DEPT = re.compile(r'class="rb-job-department"[^>]*>(.*?)</span>', re.S | re.I)
SUMMARY = re.compile(r'class="rb-job-summary"[^>]*>(.*?)</span>', re.S | re.I)
# 공고 번호. 2026-12-30 무렵 홈페이지가 새로 바뀌면서 주소가 ?mod=document&uid=181 에서
# /ko/careers/jobs/job-181 로 바뀌었습니다. 번호는 그대로라 id 도 그대로 이어집니다.
LINK = re.compile(r'href="([^"]*(?:uid=|/jobs/job-)(\d+)[^"]*)"', re.I)
# 새 화면은 칸마다 이름표가 함께 들어 있습니다: <span class="cell-k">근무지</span><span class="cell-v">판교</span>
CELL_K = re.compile(r'<span[^>]*class="[^"]*\bcell-k\b[^"]*"[^>]*>.*?</span>', re.S | re.I)
LOC = re.compile(r'class="[^"]*rb-job-location-cell[^"]*"[^>]*>(.*?)</td>', re.S | re.I)
TYPE = re.compile(r'class="[^"]*rb-job-type-cell[^"]*"[^>]*>(.*?)</td>', re.S | re.I)
EMP = re.compile(r'class="[^"]*rb-job-employment-cell[^"]*"[^>]*>(.*?)</td>', re.S | re.I)
DEADLINE = re.compile(r'class="[^"]*rb-job-deadline-cell[^"]*"[^>]*>(.*?)</td>', re.S | re.I)

# rb-job-type-cell 값 → 사이트 career 표기.
CAREER = {"경력": "경력", "신입": "신입", "신입/경력": "신입/경력",
          "무관": "무관", "경력무관": "무관", "인턴": "무관"}


def _get(url):
    """일시적 실패만 몇 초 쉬었다 다시 시도합니다."""
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "ko-KR,ko;q=0.9",
    })
    last = None
    for i in range(3):
        try:
            with net.urlopen(req, timeout=25) as r:
                return r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError:
            raise
        except Exception as e:
            last = e
            if i < 2:
                time.sleep(2 + i * 2)
    raise last


def _text(s):
    s = re.sub(r"<[^>]+>", " ", s or "")
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def _cell(m):
    """표의 한 칸에서 이름표를 뺀 값."""
    return _text(CELL_K.sub(" ", m.group(1))) if m else ""


def _date(v):
    """'2026.09.20' 또는 '2026-09-20' → '2026-09-20'.

    "채용 시까지" 처럼 날짜가 아니면 빈 문자열(상시채용)입니다.
    """
    m = re.search(r"(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})", str(v or ""))
    if not m:
        return ""
    return f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"


# ── 상세 본문 (2026-12-17 추가) ───────────────────────────────────────
# 목록에는 한 줄 요약뿐이라 본문이 비어 요약이 만들어지지 않았습니다.
# 상세 화면(?mod=document&uid=)의 "채용 내용" 칸은 이렇게 생겼습니다
# (2026-12-17 uid=181 확인).
#   <div class="rb-recruit-detail-row">
#     <div class="rb-recruit-detail-row-label">담당업무</div>
#     <div class="rb-recruit-detail-row-value">...</div>
#   </div>
# 지원서류·제출기한 같은 접수 안내는 빼고 직무 내용만 엮습니다.
# 못 찾으면 예전처럼 빈 본문입니다.
ROW_LABEL = re.compile(
    r'<div\b[^>]*class="[^"]*rb-recruit-detail-row-label[^"]*"[^>]*>(.*?)</div>',
    re.S | re.I)
ROW_VALUE = re.compile(
    r'<div\b[^>]*class="[^"]*rb-recruit-detail-row-value[^"]*"[^>]*>', re.I)
DIV_TAG = re.compile(r"<(/?)div\b[^>]*>", re.I)
KEEP = ("모집분야", "담당업무", "자격요건", "우대사항", "근무조건", "근무지")


def _inner_div(page, m):
    """m 이 가리키는 <div> 의 안쪽 HTML. 짝이 맞지 않으면 빈 문자열."""
    start = page.find(">", m.start()) + 1
    depth = 1
    for t in DIV_TAG.finditer(page, start):
        depth += -1 if t.group(1) else 1
        if depth == 0:
            return page[start:t.start()]
    return ""


def _detail(url):
    try:
        page = _get(url)
    except Exception:
        return ""
    parts = []
    for lm in ROW_LABEL.finditer(page):
        label = _text(lm.group(1))
        if not any(k in label for k in KEEP):
            continue
        vm = ROW_VALUE.search(page, lm.end())
        if not vm:
            continue
        value = _inner_div(page, vm).strip()
        if _text(value):
            parts.append(f"<h3>{html.escape(label)}</h3>\n{value}")
    body = "\n".join(parts)
    return body if len(_text(body)) >= 30 else ""


def list_open():
    """공고 목록. probe 용으로 밖에서도 씁니다."""
    page = _get(LIST_URL)
    # 공고 한 건이 rb-job-title-cell 로 시작합니다.
    blocks = page.split("rb-job-title-cell")[1:]

    rows, seen, lost = [], set(), 0
    for b in blocks:
        chunk = b[:2500]
        t = TITLE.search(chunk)
        if not t:
            # 표 머리글 등 제목 없는 조각은 공고가 아닙니다.
            continue
        title = _text(t.group(1))
        if not title:
            continue

        m = LINK.search(chunk)
        if not m:
            # 번호를 못 읽은 공고는 담지 않습니다. 2026-12-31 에 제목으로 번호를
            # 지어 붙였다가 회차마다 번호가 바뀌어 같은 10건이 매번 새 공고가 됐습니다.
            lost += 1
            continue
        uid = m.group(2)
        if uid in seen:
            continue
        seen.add(uid)

        d = DEPT.search(chunk)
        s = SUMMARY.search(chunk)
        lo = LOC.search(chunk)
        ty = TYPE.search(chunk)
        em = EMP.search(chunk)
        dl = DEADLINE.search(chunk)

        rows.append({
            "uid": uid,
            "url": urllib.parse.urljoin(LIST_URL, html.unescape(m.group(1))),
            "title": title,
            "dept": _text(d.group(1)) if d else "",
            "summary": _text(s.group(1)) if s else "",
            "location": _cell(lo),
            "type": _cell(ty),
            "employment": _cell(em),
            "deadline": _cell(dl),
        })

    if lost or not rows:
        raise RuntimeError(f"공고 표를 읽지 못했습니다(번호 없는 공고 {lost}건). 받은 HTML {len(page)}자. {LIST_URL}")
    return rows


def fetch(company):
    """companies.json 항목 하나를 받아 공고 리스트를 돌려줍니다."""
    name = company["name"]
    slug = company["slug"]

    rows = list_open()

    jobs = []
    got = 0
    for x in rows:
        # 부서를 제목 앞에 붙입니다. 어느 조직인지가 바로 보입니다.
        title = x["title"]
        if x["dept"] and x["dept"] not in title:
            title = f"[{x['dept']}] {title}"
        # 정규직이 아니면 표시합니다.
        emp = x["employment"]
        if emp and emp != "정규직" and emp not in title:
            title = f"{title} ({emp})"

        url = x["url"]

        jobs.append({
            "id": f"rainbow-{x['uid']}",
            "unit": "공고",
            "company": name,
            "companySlug": slug,
            "title": title,
            "location": x["location"],
            "career": CAREER.get(x["type"], "무관"),
            # 게시일을 주지 않습니다.
            "postedAt": "",
            # "채용 시까지" 면 날짜가 아니라 빈 문자열이 됩니다(상시채용).
            "closesAt": _date(x["deadline"]),
            "dday": None,
            "multiRole": False,
            "sourceTitle": "",
            "sourceUrl": url,
            # 목록에는 본문이 없어 상세 화면에서 읽습니다(위 _detail).
            "description": _detail(url),
        })
        if jobs[-1]["description"]:
            got += 1
        time.sleep(0.3)

    if rows:
        print(f"      · 레인보우로보틱스 상세 본문 {got}/{len(rows)}건")
    return jobs
