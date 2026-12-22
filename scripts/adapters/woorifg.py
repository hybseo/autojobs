# -*- coding: utf-8 -*-
"""
우리금융그룹 통합 채용공고 목록 수집기 (2026-11-26 대표님 지시로 추가).

  목록  GET https://www.woorifg.com/kor/recruit/recruit-announcement/list.do?pageIndex=N

우리은행·우리카드·우리금융에프앤아이 등 그룹사가 이 목록 한 곳에 공고를 올립니다.
「진행중인 채용 공고 N개」만 보여 주는 목록이라 여기 있으면 접수중입니다.

2026-11-26 깃허브 러너에서 확인한 것
------------------------------------
- 한 쪽에 10건씩. 쪽 번호는 pageIndex 입니다(화면의 commonCtrl.pagination(2)).
- 한 줄이 <div class="list"> 하나입니다. 칸은 구분(경력·신입·무관)·그룹사명·제목·등록일자.
  마감일 칸이 없습니다. 지어내지 않고 비워 둡니다(사이트에서 상시로 보임).
- 제목 링크가 두 가지입니다.
    ./view.do?seq=120        우리금융그룹 사이트 안의 공고 본문
    window.open('https:////recruit.incruit.com/wooribank/job/2610210004')
                             우리은행은 인크루트 채용 페이지로 엽니다. 슬래시가 네 개라 고칩니다.
- 서버가 예전 방식 TLS 재협상을 요구해서 그냥 접속하면 SSL 오류가 납니다
  (UNSAFE_LEGACY_RENEGOTIATION_DISABLED). 이 사이트에만 OP_LEGACY_SERVER_CONNECT 를 켭니다.

본문 (2026-11-26 추가, 대표님 「2번해」)
----------------------------------------
목록에는 본문이 없어서 공고마다 원문을 한 번 더 엽니다.
- view.do?seq=N    <div class="cont"> 부터 첨부파일 칸 <div class="file-box"> 앞까지가 본문(HTML).
                   마감일 칸은 없고 본문의 「제출기간 : 2026.11.13(금) ~ 2026.11.30(월)」 같은
                   줄에 있습니다. 그 줄이 있을 때만 끝 날짜를 마감일로 씁니다.
- 인크루트 우리은행 recruit.incruit.com/wooribank/job/{id}
                   euc-kr 페이지입니다. 본문은 숨은 <textarea id="jobnoticeContents"> 안의 HTML
                   (화면의 iframe 이 같은 내용을 보여 줍니다).
                   「접수시간 2026. 11. 02. 09:00 ~ 2026. 11. 30. 23:59」에서 시작일·마감일을 씁니다.
원문을 못 열면 예전처럼 본문 없이 원문 링크만 둡니다.
"""
import html
import re
import ssl
import time
import urllib.request

BASE = "https://www.woorifg.com/kor/recruit/recruit-announcement/"
LIST = BASE + "list.do?pageIndex={}"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 "
      "(+https://searchjob.co.kr job aggregator)")
PAGE_MAX = 10

ROW = re.compile(r'<div class="list">\s*(.*?)<div class="filings font-mont"[^>]*>\s*([\d.]+)\s*</div>', re.S)
CELL = re.compile(r'<div class="filings"[^>]*>\s*(.*?)\s*</div>', re.S)
LINK = re.compile(r'<a\b([^>]*)>(.*?)</a>', re.S)

CAREER = {"경력": "경력", "신입": "신입", "무관": "무관", "신입/경력": "신입/경력"}


def _ctx():
    c = ssl.create_default_context()
    c.options |= getattr(ssl, "OP_LEGACY_SERVER_CONNECT", 0x4)
    return c


def _get(url, enc="utf-8", legacy=True):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    last = None
    for i in range(3):
        try:
            kw = {"context": _ctx()} if legacy else {}
            with urllib.request.urlopen(req, timeout=25, **kw) as r:
                return r.read().decode(enc, "replace")
        except Exception as e:
            last = e
            time.sleep(2 + i * 2)
    raise last


DAY = r"(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})"
INCRUIT_BODY = re.compile(r'<textarea id="jobnoticeContents"[^>]*>(.*?)</textarea>', re.S)
INCRUIT_DAYS = re.compile(r"접수시간\s*</strong>\s*<em>\s*" + DAY + r"[^~<]*~\s*" + DAY, re.S)
OWN_BODY = re.compile(r'<div class="cont">(.*?)(?:<div class="file-box">|<div class="section shift">)', re.S)
OWN_CLOSE = re.compile(r"(?:제출|접수|지원)\s*기간[^~\n<]{0,60}~\s*" + DAY)


def _ymd(y, m, d):
    return f"{y}-{int(m):02d}-{int(d):02d}"


def detail(url):
    """원문에서 (본문 HTML, 시작일, 마감일)을 꺼냅니다. 못 꺼내면 빈 값."""
    try:
        if "recruit.incruit.com" in url:
            raw = _get(url, enc="cp949", legacy=False)
            m = INCRUIT_BODY.search(raw)
            body = m.group(1).strip() if m else ""
            d = INCRUIT_DAYS.search(raw)
            if d:
                return body, _ymd(*d.groups()[:3]), _ymd(*d.groups()[3:])
            return body, "", ""
        if "view.do?seq=" in url:
            raw = _get(url)
            m = OWN_BODY.search(raw)
            body = m.group(1).strip() if m else ""
            c = OWN_CLOSE.search(_text(body))
            return body, "", (_ymd(*c.groups()) if c else "")
    except Exception as e:
        print(f"      ! 우리금융그룹 원문을 못 열었습니다 {type(e).__name__}: {str(e)[:120]} · {url}")
    return "", "", ""


def _text(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", s or ""))).strip()


def _url(attrs):
    m = re.search(r"window\.open\('([^']+)'", attrs.replace("\n", ""))
    if m:
        u = re.sub(r"^https?:/+", "https://", m.group(1).strip())
        return u
    m = re.search(r'href="\./(view\.do\?seq=\d+)', attrs)
    if m:
        return BASE + m.group(1)
    return ""


def list_open():
    rows, seen = [], set()
    for page in range(1, PAGE_MAX + 1):
        raw = _get(LIST.format(page))
        got = 0
        for body, date in ROW.findall(raw):
            cells = [_text(c) for c in CELL.findall(body)]
            a = LINK.search(body)
            if not a or len(cells) < 2:
                continue
            seq = re.search(r'data-seq="(\d+)"', a.group(1))
            key = seq.group(1) if seq else _text(a.group(2))
            if key in seen:
                continue
            seen.add(key)
            got += 1
            rows.append({"seq": key, "kind": cells[0], "company": cells[1],
                         "title": _text(a.group(2)), "url": _url(a.group(1)),
                         "posted": date.replace(".", "-")})
        if not got:
            break
        time.sleep(0.5)
    if not rows:
        print("      ! 우리금융그룹: 공고를 하나도 찾지 못했습니다. 화면 구조가 바뀌었는지 보세요. " + LIST.format(1))
    return rows


# ─── 인크루트 우리은행 목록 (2026-12-22 대표님 「시험해 봐」) ─────────
#
# www.woorifg.com 이 2026-12-17 무렵부터 해외 서버(GitHub)의 접속을 막습니다
# (403, 서울 중계로도 403, 실제 브라우저는 Cloudflare 자동 접속 확인 화면).
# 자동 접속 확인을 억지로 넘기지 않습니다.
#
# 우리은행 공고는 원래 인크루트가 만든 우리은행 전용 채용 사이트로 열립니다
# (대표님이 예외로 둔 곳). 그 사이트의 목록은 GitHub 서버에서도 열립니다.
#
#   목록  GET https://recruit.incruit.com/wooribank/job   (euc-kr)
#         <a href="//recruit.incruit.com/wooribank/job/{id}">
#           <strong class="title">제목</strong>
#           <span class="day"><strong>접수시간</strong> <em>2026.09.09 00:00 ~ 2027.09.15 23:59</em></span>
#   2026-12-22 확인: 27건, 쪽 나눔 없음.
#
# 이 사이트에는 우리은행 공고만 있습니다. 우리벤처파트너스·우리금융에프앤아이
# 같은 다른 그룹사 공고는 woorifg.com 에만 있어서, woorifg.com 이 열리지 않는
# 동안에는 빠집니다. (우리카드는 그리팅 항목 wooricard 로 따로 모읍니다.)
#
# 그래서 woorifg.com 을 먼저 열고, 열리지 않을 때만 이 목록을 씁니다.
# 인크루트 공고의 id 는 어느 쪽으로 받든 woorifg-ib-{인크루트 번호} 로 둡니다.
# 받는 길이 바뀌어도 같은 공고가 같은 id 를 갖게 하려는 것입니다.
IB_LIST = "https://recruit.incruit.com/wooribank/job"
IB_ROW = re.compile(
    r'<a href="(?:https?:)?//recruit\.incruit\.com/wooribank/job/(\d+)"[^>]*>\s*'
    r'<strong class="title">(.*?)</strong>\s*'
    r'<span class="day"><strong>접수시간</strong>\s*<em>(.*?)</em>', re.S)
IB_ID = re.compile(r"recruit\.incruit\.com/wooribank/job/(\d+)")


def list_incruit():
    raw = _get(IB_LIST, enc="cp949", legacy=False)
    rows, seen = [], set()
    for jid, title, days in IB_ROW.findall(raw):
        if jid in seen:
            continue
        seen.add(jid)
        d = re.findall(DAY, days)
        rows.append({"jid": jid, "title": _text(title),
                     "start": _ymd(*d[0]) if d else "",
                     "close": _ymd(*d[1]) if len(d) > 1 else ""})
    if not rows:
        raise RuntimeError("인크루트 우리은행 목록에서 공고를 찾지 못했습니다. " + IB_LIST)
    return rows


def _job_id(x):
    m = IB_ID.search(x.get("url") or "")
    return f"woorifg-ib-{m.group(1)}" if m else f"woorifg-{x['seq']}"


def _from_incruit(company):
    print("      · 우리금융그룹 사이트가 열리지 않아 인크루트 우리은행 목록으로 받습니다 (우리은행 공고만).")
    jobs = []
    for x in list_incruit():
        url = f"https://recruit.incruit.com/wooribank/job/{x['jid']}"
        body, start, close = detail(url)
        image_only = len(_text(body)) < 50 and "<img" in body.lower()
        jobs.append({
            "id": f"woorifg-ib-{x['jid']}",
            "unit": "공고",
            "company": "우리은행",
            "companySlug": company["slug"],
            "title": x["title"],
            "location": "",
            # 인크루트 목록에는 신입/경력 칸이 없습니다. 지어내지 않습니다.
            "career": "무관",
            "postedAt": start or x["start"],
            "closesAt": close or x["close"],
            "dday": None,
            "multiRole": image_only,
            "sourceTitle": "",
            "sourceUrl": url,
            "description": "" if image_only else body,
        })
        time.sleep(0.3)
    return jobs


def fetch(company):
    name, slug = company["name"], company["slug"]
    try:
        rows = list_open()
    except Exception as e:
        print(f"      ! 우리금융그룹 목록을 못 열었습니다 {type(e).__name__}: {str(e)[:120]}")
        return _from_incruit(company)
    jobs = []
    for x in rows:
        body, start, close = detail(x["url"]) if x["url"] else ("", "", "")
        # 본문이 이미지 한 장뿐이면 세부 내용을 읽을 수 없으니 원문으로 보냅니다.
        image_only = len(_text(body)) < 50 and "<img" in body.lower()
        jobs.append({
            "id": _job_id(x),
            "unit": "공고",
            "company": x["company"] or name,
            "companySlug": slug,
            "title": x["title"],
            "location": "",
            "career": CAREER.get(x["kind"], "무관"),
            "postedAt": start or x["posted"],
            # 원문에 적힌 마감일만 씁니다. 없으면 지어내지 않고 비워 둡니다.
            "closesAt": close,
            "dday": None,
            "multiRole": image_only,
            "sourceTitle": "",
            "sourceUrl": x["url"] or LIST.format(1),
            "description": "" if image_only else body,
        })
        time.sleep(0.3)
    return jobs
