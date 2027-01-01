# -*- coding: utf-8 -*-
"""
Greenhouse 수집기. 국내외 기술 기업이 널리 씁니다.

  목록·본문  GET https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true

Greenhouse 가 공식으로 제공하는 Job Board API 입니다. 공식 문서에
"Job Board 데이터는 공개이므로 GET 엔드포인트에 인증이 필요 없다"고
적혀 있습니다. 인증이 필요한 것은 지원서 제출(POST)뿐입니다.
  https://developers.greenhouse.io/job-board.html

Ashby 와 마찬가지로 한 번 요청하면 목록과 본문이 함께 옵니다.
공고 수와 무관하게 요청 1회라 상대 서버 부담이 가장 적습니다.

code 는 무엇인가
----------------
Greenhouse 채용 사이트 주소의 회사 부분(board token)입니다.
주소 형태가 두 가지인데 토큰 위치는 같습니다.

  https://job-boards.greenhouse.io/seoulrobotics   →  code = "seoulrobotics"
  https://boards.greenhouse.io/seoulrobotics       →  code = "seoulrobotics"

한국 공고만 담습니다
--------------------
Greenhouse 를 쓰는 회사는 해외 공고를 함께 올리는 경우가 많습니다.
국내 구직자용 사이트이므로 한국 근무지만 남깁니다.
해외까지 원하면 companies.json 에 "overseas": true 를 넣으세요.

주의
----
- Greenhouse 는 마감일을 주지 않습니다. 전부 상시채용으로 표시됩니다.
- 신입/경력 구분도 없습니다. "무관" 으로 둡니다. 지어내지 않습니다.
"""
import json
import re
import html
import time
import urllib.parse
import urllib.request

import abroad
import net

API = "https://boards-api.greenhouse.io/v1/boards/{}/jobs?content=true"

# 회사가 Greenhouse 를 자기 서버로 감싸 두는 경우가 있습니다.
#
# 토스가 그렇습니다. boards-api.greenhouse.io 로는 열리지 않고
# api-public.toss.im 을 거쳐야 합니다. 그때는 code 를 이렇게 적습니다.
#
#   "code": "url:https://api-public.toss.im/api/v3/ipd-eggnog/career"
#
# 감싼 주소는 응답 모양도 조금 다릅니다.
#   {"jobs": [...]}      공개 주소
#   {"success": [...]}   토스
#
# 그리고 /jobs 는 같은 공고가 근무지별로 갈려 있습니다(토스 467건).
# /job-groups 가 그것을 묶어 화면과 같은 수(275건)로 줍니다.
URL_PREFIX = "url:"

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 "
      "(+https://searchjob.co.kr job aggregator)")

# 근무지에 나라 이름이 안 붙는 경우가 많아 도시명까지 봅니다.
KOREA = re.compile(
    r"korea|대한민국|한국"
    r"|서울|seoul|부산|busan|대구|daegu|인천|incheon|광주|gwangju"
    r"|대전|daejeon|울산|ulsan|세종|sejong"
    r"|경기|gyeonggi|판교|pangyo|성남|seongnam|수원|suwon|용인|화성|평택|안산"
    r"|천안|cheonan|아산|청주|cheongju|전주|jeonju|포항|pohang|구미|gumi"
    r"|창원|changwon|김해|제주|jeju", re.I)


def _get(url):
    req = urllib.request.Request(url, headers={
        "Accept": "application/json", "User-Agent": UA})
    with net.urlopen(req, timeout=25, conn=True) as r:
        return json.load(r)


# ─────────────────────────────────────────────────────────────────────
# 토스: Greenhouse 의 content 칸이 비어 있습니다 (2026-11-01 확인)
#
# 토스 공고 56건이 본문 없이 나가고 있었습니다. 원인을 찾아보니
# api-public.toss.im 의 /jobs/{id} 응답에서 content 가 이렇게 옵니다.
#
#     "content": "&lt;p&gt;#LI-DNI&lt;/p&gt;"
#
# #LI-DNI 는 링크드인에 올리지 말라는 표시입니다. 본문이 아닙니다.
# 응답의 칸 이름을 전부 확인했지만 description 같은 본문 칸은 없습니다.
# (브라우저로 직접 호출해 확인: content 26자, description 칸 자체가 없음)
#
# 진짜 본문은 토스 채용 페이지 쪽에만 있습니다. Next.js 로 만든 페이지라
# 서버가 완성해서 보내고, 그 데이터가 HTML 안에 그대로 들어 있습니다.
#
#   https://toss.im/career/job-detail?job_id={id}
#   <script id="__NEXT_DATA__"> ... </script>
#     props.pageProps.prefetchResult.dehydratedState.queries[]
#       .state.data            ← 문자열로 들어 있어 한 번 더 JSON 으로 풀어야 합니다
#         .job.description     ← 본문 (1,476자 확인)
#
# 공개 페이지이고 토큰도 로그인도 필요 없습니다. 브라우저로 확인했습니다.
#
# 본문은 HTML 이 아니라 **마크다운**입니다. "# 제목", "- 항목" 꼴입니다.
# 사이트는 본문을 HTML 로 다루므로 아래 _md_to_html 로 최소한만 바꿉니다.
# 마크다운 전체를 지원하려는 것이 아니라, 제목과 목록만 살립니다.
TOSS_PAGE = "https://toss.im/career/job-detail?job_id={}"
TOSS_NEXT = re.compile(
    r'<script[^>]+id="__NEXT_DATA__"[^>]*>(.*?)</script>', re.S | re.I)


def _get_html(url):
    req = urllib.request.Request(url, headers={
        "Accept": "text/html", "User-Agent": UA,
        "Accept-Language": "ko-KR,ko;q=0.9"})
    with net.urlopen(req, timeout=25, conn=True) as r:
        return r.read().decode("utf-8", "replace")


def _md_to_html(md):
    """마크다운 제목·목록만 HTML 로 바꿉니다. 나머지는 문단으로 둡니다."""
    out, bullets = [], []

    def flush():
        if bullets:
            out.append("<ul>" + "".join(f"<li>{b}</li>" for b in bullets)
                       + "</ul>")
            bullets.clear()

    for raw in str(md or "").replace("\r\n", "\n").split("\n"):
        ln = raw.strip()
        if not ln:
            flush()
            continue
        m = re.match(r"^(#{1,6})\s+(.*)$", ln)
        if m:
            flush()
            out.append(f"<h3>{m.group(2).strip()}</h3>")
            continue
        m = re.match(r"^[-*>]\s+(.*)$", ln)
        if m:
            bullets.append(m.group(1).strip())
            continue
        flush()
        out.append(f"<p>{ln}</p>")
    flush()
    return "\n".join(out)


def _toss_job_desc(o, jid, depth=0):
    """JSON 어디에 있든 {"job": {"id": jid, "description": ...}} 을 찾습니다."""
    if depth > 12:
        return None
    if isinstance(o, dict):
        j = o.get("job")
        if isinstance(j, dict) and isinstance(j.get("description"), str):
            if str(j.get("id") or jid) == str(jid):
                return j["description"]
        for v in o.values():
            r = _toss_job_desc(v, jid, depth + 1)
            if r is not None:
                return r
    elif isinstance(o, list):
        for v in o:
            r = _toss_job_desc(v, jid, depth + 1)
            if r is not None:
                return r
    elif isinstance(o, str) and depth < 8 and o[:1] in "{[" and '"job"' in o:
        try:
            return _toss_job_desc(json.loads(o), jid, depth + 1)
        except Exception:
            return None
    return None


def _toss_body(jid):
    """토스 채용 페이지에서 본문을 꺼냅니다. 실패하면 빈 문자열.

    2026-12-17: 12월 중순 새 공고 5건이 본문 없이 나갔습니다. 페이지가
    공고 정보를 예전 자리(prefetchResult.dehydratedState) 대신
    "initialJob": {"job": {..., "description": "# ..."}} 로 주도록
    바뀌었습니다(6028289003 확인). 자리에 기대지 않고 JSON 전체에서
    해당 공고의 job.description 을 찾습니다. __NEXT_DATA__ 가 없으면
    페이지 안의 "initialJob": 덩어리를 직접 읽습니다.
    """
    try:
        page = _get_html(TOSS_PAGE.format(jid))
    except Exception:
        return ""
    desc = None
    m = TOSS_NEXT.search(page)
    if m:
        try:
            desc = _toss_job_desc(json.loads(m.group(1)), jid)
        except Exception:
            desc = None
    if desc is None:
        i = page.find('"initialJob":')
        if i >= 0:
            try:
                obj, _ = json.JSONDecoder().raw_decode(page, i + len('"initialJob":'))
                desc = _toss_job_desc({"x": obj}, jid)
            except Exception:
                desc = None
    desc = str(desc or "").strip()
    return _md_to_html(desc) if desc else ""
# ─────────────────────────────────────────────────────────────────────


def _toss_meta_body(one):
    """공고 응답의 metadata 에 적힌 본문을 꺼냅니다. 없으면 빈 문자열.

    2026-12-17: 토스 IDC Infrastructure Engineer (Network) 8231415003 이
    본문 없이 나갔습니다. 한 묶음에 포지션이 여럿이면 채용 페이지가
    공고 화면 대신 포지션 목록 화면("view":{"kind":"basket"})을 보내서,
    페이지에서 job.description 을 찾을 수 없었습니다.

    같은 공고의 /jobs/{id} 응답 metadata 에는 토스가 채용 홈페이지에
    쓰는 본문이 그대로 있습니다(시험 수집에서 확인).
      {"name": "(채용홈페이지) Job Description을 작성해 주세요. ...",
       "value": "# 합류하게 될 팀에 대해 알려드려요\n- ...",
       "value_type": "long_text"}
    이름에 "Job Description" 이 들어간 long_text 칸만 씁니다.
    """
    meta = one.get("metadata") if isinstance(one, dict) else None
    for m in meta or []:
        if not isinstance(m, dict):
            continue
        if "Job Description" not in str(m.get("name") or ""):
            continue
        v = m.get("value")
        if m.get("value_type") == "long_text" and isinstance(v, str) \
                and len(v.strip()) >= 30:
            return _md_to_html(v.strip())
    return ""


def strip_html(s):
    s = re.sub(r"<br\s*/?>", "\n", s or "", flags=re.I)
    s = re.sub(r"</(p|div|li|tr|h\d)>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    return re.sub(r"\n{2,}", "\n", html.unescape(s)).strip()


def _location(job):
    return ((job.get("location") or {}).get("name") or "").strip()


# 쿠팡 보드에는 회사가 시험용으로 만든 공고가 섞여 있습니다. 근무지 칸이
# 「z-Test & Templates Only」 입니다 (2027-01-01 확인, 13건). 진짜 공고가 아닙니다.
TEST_ONLY = re.compile(r"^z-?test\b|templates? only", re.I)


def _is_korea(job):
    return bool(KOREA.search(_location(job)))


def _rows(data):
    """응답에서 공고 목록만 꺼냅니다. 감싼 주소는 키 이름이 다릅니다."""
    if isinstance(data, list):
        return data
    if isinstance(data, dict):
        for key in ("jobs", "success", "data", "results"):
            v = data.get(key)
            if isinstance(v, list):
                return v
    return []


def _wrapped(base):
    """감싼 주소에서 목록을 받습니다. 묶음 주소를 먼저 씁니다."""
    base = base.rstrip("/")
    try:
        groups = _rows(_get(base + "/job-groups"))
    except Exception:
        groups = []
    out = []
    for g in groups:
        if not isinstance(g, dict):
            continue
        p = g.get("primary_job")
        if isinstance(p, dict):
            p = dict(p)
            if not p.get("title"):
                p["title"] = g.get("title")
            out.append(p)
    if out:
        return out
    # 묶음 주소가 없으면 그냥 목록을 씁니다.
    return _rows(_get(base + "/jobs"))


def _fill_content(base, rows):
    """감싼 주소의 본문을 공고별로 한 번 더 받아 채웁니다.

    왜 따로 받아야 하는가
    ---------------------
    공개 주소(boards-api)는 ?content=true 를 붙이면 목록과 본문이 함께
    옵니다. 요청 한 번으로 끝납니다.

    감싼 주소는 다릅니다. 목록(/job-groups·/jobs)에 본문 필드가 아예
    없고, 공고별 주소(/jobs/{id})에만 content 가 들어 있습니다.
    그래서 목록을 받은 뒤 공고마다 한 번씩 더 걸어야 합니다.

    2026-10-28 토스에서 확인한 값입니다.
      /job-groups   283건, content 필드 없음
      /jobs         488건, content 필드 없음   (근무지별로 갈려 있음)
      /jobs/{id}    content 있음
    표본 57건을 받아보니 49건에 쓸 만한 본문이 있었고(중간값 1,426자),
    8건은 회사가 본문을 비워 둔 공고였습니다.

    content 는 공개 주소와 같이 HTML 이 엔티티로 인코딩돼 옵니다.
    푸는 것은 부르는 쪽(fetch)에서 이미 하므로 여기서는 그대로 담습니다.

    요청이 늘어나는 것에 대하여
    ---------------------------
    토스 283건이면 갱신 한 번에 283번입니다. 0.3초씩 쉬어 1분 반쯤
    걸립니다. 그리팅 어댑터가 이미 3천 건에 같은 방식을 쓰고 있어
    새로운 부담은 아닙니다.

    한 건이 실패하면 그 공고만 본문 없이 둡니다. 예전처럼 원문 링크로
    보내면 되고, 한 건 때문에 회사가 통째로 빠지는 것보다 낫습니다.
    """
    base = base.rstrip("/")
    got = fail = tossed = 0
    for x in rows:
        if not isinstance(x, dict) or x.get("content"):
            continue
        jid = x.get("id")
        if not jid:
            continue
        try:
            d = _get(f"{base}/jobs/{jid}")
        except Exception:
            fail += 1
            continue
        # 감싼 주소는 {"success": {...}} 로 한 건을 돌려줍니다.
        one = d.get("success") if isinstance(d, dict) else None
        if not isinstance(one, dict):
            one = d if isinstance(d, dict) else {}
        c = one.get("content")
        # 본문처럼 생겼지만 알맹이가 없는 경우가 있습니다. 토스는
        # "<p>#LI-DNI</p>" 한 줄이 들어옵니다. 위 설명을 보세요.
        if c and len(strip_html(html.unescape(c))) < 30:
            c = ""
        if not c and "toss.im" in base:
            c = _toss_meta_body(one) or _toss_body(jid)
            if c:
                tossed += 1
        if c:
            x["content"] = c
            got += 1
        time.sleep(0.3)
    if got or fail:
        msg = f"      · 본문 {got}건 추가 수집"
        if tossed:
            msg += f" (그중 {tossed}건은 채용 페이지에서 받았습니다)"
        if fail:
            msg += f" (실패 {fail}건은 원문 링크로 둡니다)"
        print(msg)


def list_open(code, overseas=False):
    """공개된 공고 목록. probe 용으로 밖에서도 씁니다."""
    code = str(code or "").strip()
    if code.lower().startswith(URL_PREFIX):
        rows = _wrapped(code[len(URL_PREFIX):].strip())
    else:
        rows = _rows(_get(API.format(urllib.parse.quote(code))))
    if overseas:
        return [x for x in rows if not TEST_ONLY.search(_location(x))]
    kept = [x for x in rows if _is_korea(x)]
    # 받아온 건 있는데 전부 걸러졌다면 지명 목록이 부족한 것입니다.
    # 무엇이 왔는지 남겨야 다음에 고칠 수 있습니다.
    if rows and not kept:
        seen = sorted({_location(x) or "?" for x in rows})[:8]
        print(f"      ! greenhouse({code}): 한국 근무지로 인식된 공고가 없습니다. "
              f"받은 근무지: {seen}")
    return kept


def fetch(company):
    """companies.json 항목 하나를 받아 공고 리스트를 돌려줍니다."""
    name = company["name"]
    slug = company["slug"]
    code = company["code"]

    rows = list_open(code, overseas=bool(company.get("overseas")))

    # id 에 code 를 쓰는데 url: 형태는 주소가 통째로 들어가 버립니다.
    # 그때는 회사 slug 를 씁니다.
    wrapped = str(code).lower().startswith(URL_PREFIX)
    tag = slug if wrapped else code

    # 감싼 주소는 목록에 본문이 없습니다. 공고별로 받아 채웁니다.
    if wrapped:
        _fill_content(str(code)[len(URL_PREFIX):].strip(), rows)

    # 계열사가 한 보드를 같이 쓰는 경우 공고마다 소속을 적어 두기도 합니다.
    # 토스는 metadata 에 "포지션의 소속 자회사를 선택해 주세요." 칸이 있고
    # 값이 토스·토스뱅크·토스증권·토스플레이스 등입니다 (2026-11-27 확인).
    # companies.json 에 "affiliateMeta": "소속 자회사" 처럼 칸 이름의 일부를
    # 적으면 그 값을 회사명으로 씁니다. 값이 없으면 등록한 이름을 씁니다.
    # 산업은 affiliateIndustry 로 나눕니다 (토스뱅크·토스증권 → 금융).
    meta_key = str(company.get("affiliateMeta") or "").strip()

    def _company(x):
        if not meta_key:
            return name
        for m in (x.get("metadata") or []):
            if isinstance(m, dict) and meta_key in str(m.get("name") or ""):
                v = m.get("value")
                if isinstance(v, str) and v.strip():
                    return v.strip()
        return name

    jobs = []
    for x in rows:
        if not isinstance(x, dict):
            continue
        jid = x.get("id")
        if not jid:
            continue
        # content 는 HTML 이 엔티티로 인코딩돼 옵니다. 한 번 풀어줍니다.
        body = html.unescape(x.get("content") or "")
        text = strip_html(body)
        image_only = len(text) < 50 and "<img" in body.lower()
        loc = _location(x)
        if not _is_korea(x):
            body, loc = abroad.body(loc, body), abroad.place(loc)

        jobs.append({
            "id": f"greenhouse-{tag}-{jid}",
            "unit": "공고",
            "company": _company(x), "companySlug": slug,
            "title": x.get("title") or "",
            "location": loc,
            # Greenhouse 는 신입/경력을 구분해 주지 않습니다.
            "career": "무관",
            "postedAt": (x.get("updated_at") or "")[:10],
            # 마감일이 없습니다. 상시채용으로 표시됩니다.
            "closesAt": "",
            "dday": None,
            "multiRole": image_only,
            "sourceTitle": "",
            "sourceUrl": x.get("absolute_url") or "",
            "description": body if not image_only else "",
        })
    return jobs
