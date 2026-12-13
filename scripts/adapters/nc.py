# -*- coding: utf-8 -*-
"""
NC Careers(careers.ncsoft.com) 수집기. 엔씨소프트 그룹 통합 채용입니다.

목록  POST https://careers.ncsoft.com/interface/apply/list
상세  https://careers.ncsoft.com/apply/view/{jopenId}?companyId={regOpId}
본문  POST https://careers.ncsoft.com/template/html//apply/view?companyId={regOpId}

robots.txt 는 404 입니다. 규칙이 없으면 제한 없음이 표준 해석입니다.

함정 1 — CSRF 토큰이 없으면 403
-------------------------------
그냥 API 를 부르면 403 입니다. 목록 페이지(/apply/list)를 먼저 GET 하면
HTML 머리에 이런 게 들어 있습니다.

    <meta name="_csrf" content="138bac2c-...">
    <meta name="_csrf_header" content="X-CSRF-TOKEN">

이 값을 X-CSRF-TOKEN 헤더에 넣어야 200 이 옵니다. 토큰은 요청마다 새로
발급되므로 캐시하지 말고 매 실행마다 페이지를 읽어 꺼냅니다.
세션 쿠키도 함께 유지해야 합니다. 토큰만 있고 쿠키가 없으면 다시 403 입니다.

함정 2 — 접속이 느리거나 끊깁니다
---------------------------------
2026-09-09 깃허브 Actions 실행에서 이렇게 실패했습니다.

    ! NC: <urlopen error _ssl.c:993: The handshake operation timed out>

같은 시각 로컬에서는 TLS 핸드셰이크가 0.08초에 끝났고 인증서도 정상
(TLSv1.3, verify 0)이었습니다. 서버 설정 문제가 아니라, 클라우드에서
오는 접속에 응답을 늦추는 것으로 보입니다.

그래서 이 어댑터는 다른 곳보다 끈질기게 붙습니다.

  - 시간 제한을 60초로 넉넉히 둡니다(다른 어댑터는 25초).
  - 최대 4번 시도하고 간격을 3초씩 늘립니다(3, 6, 9초).
  - 마지막 시도에서는 인증서 검증과 TLS 버전을 완화합니다.
    그리팅 어댑터가 카카오게임즈·니어스랩에서 쓰는 것과 같은 방법입니다.
  - Connection: close 로 연결을 재사용하지 않습니다. 오래 붙들고 있는
    연결이 끊기는 쪽이 더 잘 실패했습니다.

그래도 실패하면 잡히지 않는 것이 맞습니다. 억지로 끌어오지 않습니다.

함정 3 — 화면의 4분할은 필터일 뿐입니다
--------------------------------------
첫 화면이 Development / Business / System & Information /
Management Supporting 로 나뉘고 각각 건수가 적혀 있습니다. 구직자가
골라 보는 필터이고, 공고가 그 수만큼 따로 있는 게 아닙니다.

job_group_cd 를 빈 문자열로 두면 네 영역이 한 번에 옵니다.
2026-09-09 확인 기준 76 + 14 + 3 + 0 = 93건이 그대로 나왔습니다.
직군별로 네 번 부르지 마세요.

본문에 대하여 — 상세를 한 번 더 받습니다 (2026-12-14 고침)
----------------------------------------------------------
목록에는 본문이 없습니다. 상세 페이지는 자바스크립트로 그려집니다.
예전에는 본문을 불러오는 내부 경로(POST /template/html//apply/view)를
재현하지 못해(404) description 을 비우고 원문 링크로만 보냈습니다.
무엇이 빠져서 404 였는지는 기록이 없습니다.

2026-12-14 「채용 페이지 조사」(inspect.yml)로 상세 화면을 진짜 브라우저로
열어, 화면이 실제로 보내는 요청을 봤습니다.

    POST /template/html//apply/view?companyId=NCH
    본문  jopenId=101547&regOpId=NCH      (form-urlencoded)
    헤더  X-CSRF-TOKEN, X-Requested-With: XMLHttpRequest

주소의 슬래시 두 개(html//apply)는 오타가 아닙니다. 화면이 그대로 부릅니다.
목록을 받을 때 쓴 토큰과 세션 쿠키를 그대로 쓰면 브라우저 없이 200 이
옵니다(같은 날 try.yml 로 확인). 응답은 화면 조각 HTML 이고 본문이
서버에서 채워져 옵니다.

    <article class="contents">
      <section class="display">
        <h3 class="title">[ 업무내용 ]</h3>
        <div><p class="text">- …<BR />- …</p></div>
      </section>
      <section class="display">
        <h3 class="title-find-required">이런 역량을 … (필수)</h3> <div>…</div>
        <h3 class="title-find-optional">이런 역량도 … (우대)</h3> <div>…</div>
      </section>
      …
    </article>

h3 가 절 제목이고 다음 h3 전까지가 그 절의 내용입니다. 절은
팀/프로젝트 소개 · 업무내용 · 지원자격 · 필수 · 우대 · 제출서류 ·
전형단계 · 도움말 순으로 옵니다. 뒤의 셋은 모든 공고에 똑같이 붙는
안내라 버립니다(SK 어댑터의 DROP_LABEL 과 같은 생각입니다).

지키는 것
  - 응답에 data-jopenid="<공고번호>" 가 없으면 버립니다. 다른 공고의
    본문을 붙이느니 비워 두는 편이 낫습니다.
  - 공고당 0.4초 쉽니다. 접속이 느린 곳이라 상세는 25초·2번만 시도하고,
    세 건이 잇달아 실패하면 나머지는 받지 않습니다. 목록은 그대로 나갑니다.
  - 403 이면 토큰을 한 번 다시 받아 봅니다.
  - 본문을 못 받은 공고는 예전처럼 빈 값으로 두고 원문 링크로 보냅니다.
    본문이 없으면 자체 상세 페이지와 JobPosting 스키마도 만들어지지
    않습니다. 그게 구글 정책에 맞습니다.

근무지는 상세에도 없습니다. 지어내지 않습니다.

계열사에 대하여
--------------
한 사이트에 여러 법인이 섞여 옵니다. 2026-09-09 확인 기준
NC / NC AI / 퍼스트스파크게임즈 / 77ST. Games 네 곳입니다.
companyNm 이 계열사를 정확히 주므로 그대로 회사명으로 씁니다.

응답 구조 (2026-09-09 실제 확인)
--------------------------------
result.State == "0" 이면 성공, result.data.record 가 공고 배열입니다.

    jopenId      101263        공고 번호. 상세 주소에 들어갑니다
    regOpId      NCH           법인 코드. 상세 주소의 companyId 입니다
    jopenNm                    공고 제목
    companyNm    NC AI         계열사명
    channelNm    경력          경력 구분(경력/신입/단기)
    startDt      2026.09.09    접수 시작. 점으로 구분됩니다
    endDt        2026.09.25    접수 마감
    dday         16            남은 일수. 숫자로 옵니다
"""
import html
import http.cookiejar
import json
import re
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request

BASE = "https://careers.ncsoft.com"
LIST_PAGE = BASE + "/apply/list"
LIST_API = BASE + "/interface/apply/list"
# 슬래시 두 개가 맞습니다. 상세 화면이 이대로 부릅니다.
DETAIL_API = BASE + "/template/html//apply/view"

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 "
      "(+https://searchjob.co.kr job aggregator)")

# 접속이 느린 곳이라 다른 어댑터보다 넉넉히 둡니다.
TIMEOUT = 60
TRIES = 4

# 상세(본문)는 공고 수만큼 부르므로 목록처럼 오래 붙들지 않습니다.
DETAIL_TIMEOUT = 25
DETAIL_TRIES = 2
DETAIL_PAUSE = 0.4     # 공고 사이 간격
DETAIL_GIVEUP = 3      # 잇달아 이만큼 실패하면 나머지 본문은 받지 않습니다

# 본문 조각에서 쓰는 식.
ARTICLE = re.compile(
    r'(?is)<article[^>]*class\s*=\s*["\'][^"\']*\bcontents\b[^"\']*["\'][^>]*>(.*)</article>')
H3 = re.compile(r"(?is)<h3\b[^>]*>(.*?)</h3\s*>")
# 모든 공고에 똑같이 붙는 안내 절. 본문에 넣지 않습니다.
DROP_HEAD = re.compile(r"제출\s*서류|전형|도움말")

# channelNm 이 한글로 그대로 옵니다.
# "단기" 는 단기계약직이라 신입/경력 구분이 아닙니다. "무관" 으로 접습니다.
CAREER = {"경력": "경력", "신입": "신입", "신입/경력": "신입/경력",
          "무관": "무관", "단기": "무관", "인턴": "무관"}

# CSRF 토큰을 찾는 식.
#
# 주의: 서버가 내려주는 원본 HTML 은 이렇게 생겼습니다.
#
#     <meta name="_csrf" content= "138bac2c-fa6d-44ba-8e3d-4a50d33932ff" />
#                               ↑ 등호 뒤에 공백이 있습니다
#
# 브라우저 개발자도구로 보면 정규화되어 공백이 안 보입니다. 그래서
# content=" 로만 찾다가 토큰을 못 잡았습니다.
#
#     ! NC: CSRF 토큰을 찾지 못했습니다. 받은 HTML 146000자 · '_csrf' 2회
#
# 등호 앞뒤 공백과 홑/겹따옴표를 모두 허용합니다. name 과 content 의
# 순서가 바뀌는 경우도 대비해 두 벌을 둡니다.
CSRF = re.compile(
    r'name\s*=\s*["\']_csrf["\'][^>]*?content\s*=\s*["\']([^"\']+)["\']', re.I)
CSRF_ALT = re.compile(
    r'content\s*=\s*["\']([^"\']+)["\'][^>]*?name\s*=\s*["\']_csrf["\']', re.I)


def _loose_ctx():
    """마지막 시도용. 인증서 검증과 TLS 버전을 완화합니다.

    공개된 채용 공고를 읽을 뿐이고, 그러지 않으면 이 회사가 통째로
    빠지기 때문입니다. 그리팅 어댑터와 같은 판단입니다.
    """
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    ctx.minimum_version = ssl.TLSVersion.TLSv1
    try:
        ctx.set_ciphers("ALL:@SECLEVEL=0")
    except ssl.SSLError:
        ctx.set_ciphers("DEFAULT@SECLEVEL=1")
    return ctx


def _opener(loose=False):
    """쿠키를 유지하는 opener 를 만듭니다.

    세션 쿠키가 없으면 토큰이 있어도 403 입니다.

    loose=True 면 인증서 검증과 TLS 버전을 완화한 핸들러를 씁니다.
    주의: opener.open() 은 context 인자를 받지 않습니다. 그건
    urlopen() 에만 있습니다. TLS 설정은 이렇게 만들 때 넣어야 합니다.
    (그렇게 하지 않아 아래 오류가 났습니다.
     OpenerDirector.open() got an unexpected keyword argument 'context')
    """
    handlers = [urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())]
    if loose:
        handlers.append(urllib.request.HTTPSHandler(context=_loose_ctx()))
    return urllib.request.build_opener(*handlers)


def _open(op, req, tries=TRIES, timeout=TIMEOUT):
    """끈질기게 시도합니다.

    403 은 재시도해도 같으므로 바로 올립니다. 토큰이나 쿠키가 거부된
    것이라 기다린다고 달라지지 않습니다.
    """
    last = None
    for i in range(tries):
        try:
            return op.open(req, timeout=timeout)
        except urllib.error.HTTPError as e:
            if e.code == 403:
                raise
            last = e
        except Exception as e:
            last = e
        if i < tries - 1:
            time.sleep(3 * (i + 1))
    raise last


def _token(op):
    """목록 페이지에서 CSRF 토큰을 꺼냅니다."""
    req = urllib.request.Request(LIST_PAGE, headers={
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8",
        # 연결을 재사용하지 않습니다. 오래 붙들면 더 잘 끊깁니다.
        "Connection": "close",
        "Upgrade-Insecure-Requests": "1",
    })
    with _open(op, req) as r:
        page = r.read().decode("utf-8", "replace")

    m = CSRF.search(page) or CSRF_ALT.search(page)
    if not m:
        raise RuntimeError(
            "NC: CSRF 토큰을 찾지 못했습니다. "
            f"받은 HTML {len(page)}자 · '_csrf' {page.count('_csrf')}회. "
            "<meta name=\"_csrf\"> 가 사라졌는지 확인하세요.")
    return m.group(1)


def _date(v):
    """'2026.09.09' → '2026-09-09'. 값이 없으면 빈 문자열."""
    m = re.search(r"(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})", str(v or ""))
    if not m:
        return ""
    return f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"


def _dday(v):
    """남은 일수. 숫자로 오지만 'D-16' 형태에도 대비합니다."""
    t = str(v or "").strip()
    if not t:
        return None
    if re.search(r"오늘|D-?DAY", t, re.I):
        return 0
    m = re.search(r"\d+", t)
    return int(m.group(0)) if m else None


def _collect(loose):
    """토큰을 받고 목록을 가져옵니다. loose 면 TLS 를 완화해 붙습니다.

    (응답, opener, 토큰)을 돌려줍니다. 본문을 받을 때 같은 세션을 씁니다.
    """
    op = _opener(loose=loose)
    token = _token(op)
    time.sleep(0.5)

    body = urllib.parse.urlencode({
        "order_type": "ORDER_ETC", "order_direction": "desc",
        "page": "1", "pagesize": "500",
        "channelCds": "", "keywords": "", "job_group_cd": "",
        "search_text": "", "job_type_cd": "", "companyIds": "",
    }).encode()

    req = urllib.request.Request(LIST_API, method="POST", data=body, headers={
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "Accept": "application/json, text/javascript, */*; q=0.01",
        "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8",
        "X-Requested-With": "XMLHttpRequest",
        "X-CSRF-TOKEN": token,
        "Origin": BASE,
        "Referer": LIST_PAGE,
        "Connection": "close",
        "User-Agent": UA,
    })

    with _open(op, req) as r:
        return json.load(r), op, token


def list_open():
    """접수중 공고 목록. probe 용으로 밖에서도 씁니다."""
    return _list_open()[0]


def _list_open():
    """(공고 목록, opener, 토큰). 목록이 비면 ([], opener, 토큰) 입니다.

    직군(job_group_cd)을 비워 네 영역을 한 번에 받습니다.

    보통 방식으로 먼저 붙고, 실패하면 TLS 를 완화해 한 번 더 붙습니다.
    2026-09-09 실행에서 핸드셰이크 시간초과가 났기 때문입니다.
    """
    try:
        j, op, token = _collect(loose=False)
    except urllib.error.HTTPError as e:
        if e.code == 403:
            raise RuntimeError(
                "NC: 403 입니다. CSRF 토큰이나 세션 쿠키가 거부됐습니다. "
                "목록 페이지의 <meta name=\"_csrf\"> 를 확인하세요.") from None
        raise
    except Exception as first:
        print(f"  · NC: 보통 방식 실패({type(first).__name__}). "
              f"TLS 를 완화해 다시 시도합니다.")
        time.sleep(3)
        try:
            j, op, token = _collect(loose=True)
        except Exception:
            # 원래 오류를 올립니다. 두 번째 오류보다 원인에 가깝습니다.
            raise first

    res = j.get("result") or {}
    if str(res.get("State")) != "0":
        print(f"  ! NC: 응답이 성공이 아닙니다. {res.get('StateMsg')}")
        return [], op, token

    rows = (res.get("data") or {}).get("record") or []
    if not rows:
        print(f"  ! NC: 공고 목록이 비어 있습니다. {LIST_API} 를 확인하세요.")
    return rows, op, token


def _text(fragment):
    """태그를 지우고 글자만. 본문이 비었는지 볼 때 씁니다."""
    t = re.sub(r"(?s)<[^>]+>", " ", fragment)
    return re.sub(r"\s+", " ", html.unescape(t)).strip()


def _body(page, jid):
    """본문 조각 HTML 에서 일과 자격에 해당하는 절만 골라 돌려줍니다.

    구조가 예상과 다르면 빈 값을 돌려줍니다. 지어내지 않습니다.
    """
    # 이 공고의 조각이 맞는지 먼저 봅니다. 「지원하기」 단추에 번호가 있습니다.
    if not re.search(r'data-jopenid\s*=\s*["\']%s["\']' % re.escape(str(jid)), page, re.I):
        return ""
    page = re.sub(r"(?is)<(script|style)\b.*?</\1\s*>", "", page)
    page = re.sub(r"(?s)<!--.*?-->", "", page)
    m = ARTICLE.search(page)
    if not m:
        return ""
    art = m.group(1)
    # 끝의 「채용공고 목록 가기」 단추부터는 본문이 아닙니다.
    cut = re.search(r'(?i)<a\b[^>]*class\s*=\s*["\'][^"\']*btn-apply-list', art)
    if cut:
        art = art[:cut.start()]

    heads = list(H3.finditer(art))
    out = []
    for i, h in enumerate(heads):
        label = _text(h.group(1)).strip("[] \t")
        if not label or DROP_HEAD.search(label):
            continue
        end = heads[i + 1].start() if i + 1 < len(heads) else len(art)
        piece = art[h.end():end]
        # 껍데기 태그는 지우고 문단·줄바꿈·목록만 남깁니다.
        piece = re.sub(r"(?is)</?(section|div|article|aside|span|a|img|iframe)\b[^>]*>", " ", piece)
        piece = re.sub(r"[ \t\r\n]+", " ", piece).strip()
        if not _text(piece):
            continue
        out.append(f"<h3>{html.escape(label)}</h3>{piece}")

    body = "".join(out)
    # 50자 미만이면 상세 페이지를 만들지 않는 것이 규약입니다. 아예 비웁니다.
    return body if len(_text(body)) >= 50 else ""


def _detail(op, token, jid, corp):
    """공고 하나의 본문 조각을 받습니다. 실패하면 예외를 올립니다."""
    body = urllib.parse.urlencode({"jopenId": jid, "regOpId": corp}).encode()
    req = urllib.request.Request(
        f"{DETAIL_API}?companyId={urllib.parse.quote(corp)}",
        method="POST", data=body, headers={
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "Accept": "text/html, */*; q=0.01",
            "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8",
            "X-Requested-With": "XMLHttpRequest",
            "X-CSRF-TOKEN": token,
            "Origin": BASE,
            "Referer": f"{BASE}/apply/view/{jid}?companyId={corp}",
            "Connection": "close",
            "User-Agent": UA,
        })
    with _open(op, req, tries=DETAIL_TRIES, timeout=DETAIL_TIMEOUT) as r:
        return r.read().decode("utf-8", "replace")


def _bodies(op, token, rows):
    """{공고번호: 본문 HTML}. 못 받은 공고는 들어가지 않습니다."""
    got, fails, renewed = {}, 0, False
    for x in rows:
        jid = x.get("jopenId")
        corp = (x.get("regOpId") or "").strip()
        if not jid or not corp:
            continue
        try:
            page = _detail(op, token, jid, corp)
        except urllib.error.HTTPError as e:
            page = ""
            if e.code == 403 and not renewed:
                # 토큰이 거부됐습니다. 한 번만 다시 받아 같은 공고를 다시 부릅니다.
                renewed = True
                try:
                    token = _token(op)
                    page = _detail(op, token, jid, corp)
                except Exception as e2:
                    print(f"      ! NC 본문: 토큰을 다시 받아도 실패했습니다 {jid}: {e2}")
            else:
                print(f"      ! NC 본문을 받지 못했습니다 {jid}: HTTP {e.code}")
        except Exception as e:
            page = ""
            print(f"      ! NC 본문을 받지 못했습니다 {jid}: {type(e).__name__}: {str(e)[:120]}")

        if page:
            fails = 0
            b = _body(page, jid)
            if b:
                got[jid] = b
        else:
            fails += 1
            if fails >= DETAIL_GIVEUP:
                print(f"      ! NC 본문: {fails}건이 잇달아 실패해 나머지는 받지 않습니다.")
                break
        time.sleep(DETAIL_PAUSE)
    return got


def fetch(company):
    """companies.json 항목 하나를 받아 공고 리스트를 돌려줍니다."""
    slug = company["slug"]
    rows, op, token = _list_open()
    bodies = _bodies(op, token, rows) if rows else {}

    jobs = []
    for x in rows:
        jid = x.get("jopenId")
        if not jid:
            continue
        # 상세 주소에 법인 코드가 필요합니다. 없으면 목록으로 보냅니다.
        corp = (x.get("regOpId") or "").strip()
        url = (f"{BASE}/apply/view/{jid}?companyId={corp}"
               if corp else LIST_PAGE)

        cls = (x.get("channelNm") or "").strip()
        jobs.append({
            "id": f"nc-{jid}",
            "unit": "공고",
            # 계열사명을 그대로 씁니다. "NC" 로 뭉치면 어느 회사인지 모릅니다.
            "company": (x.get("companyNm") or company["name"]).strip(),
            "companySlug": slug,
            "title": (x.get("jopenNm") or "").strip(),
            # 근무지를 주지 않습니다. 지어내지 않습니다.
            "location": "",
            "career": CAREER.get(cls, "무관"),
            "postedAt": _date(x.get("startDt")),
            "closesAt": _date(x.get("endDt")),
            "dday": _dday(x.get("dday")),
            "multiRole": False,
            "sourceTitle": "",
            "sourceUrl": url,
            # 상세 화면이 부르는 경로에서 받은 본문입니다. 못 받았으면 빈 값이고,
            # 그때는 예전처럼 원문 링크로만 보냅니다.
            "description": bodies.get(jid, ""),
        })

    got = sum(1 for j in jobs if j["description"])
    if jobs and not got:
        print(f"  ! NC: {len(jobs)}건 모두 본문이 비었습니다. "
              f"본문 조각의 구조나 경로가 바뀌었는지 확인하세요.")
    elif jobs:
        print(f"      · NC: {len(jobs)}건 중 본문 {got}건")
    return jobs
