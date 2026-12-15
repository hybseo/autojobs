# -*- coding: utf-8 -*-
"""
Workday 수집기. 외국계 기업 한국법인이 많이 씁니다.

  목록  POST https://{회사}.{서버}.myworkdayjobs.com/wday/cxs/{회사}/{사이트}/jobs
  상세  GET  https://{회사}.{서버}.myworkdayjobs.com/wday/cxs/{회사}/{사이트}{externalPath}

상세 주소를 조심하세요. 목록이 돌려주는 externalPath 가 이미 "/job/" 으로
시작합니다. 여기에 "/job" 을 또 붙이면 job 이 두 번 들어가고 워크데이가
406 을 돌려줍니다. 실제로 그렇게 되어 있었고 2026-10-19 에 고쳤습니다.

  목록 응답   externalPath = "/job/SingaporeSGP/FEP-Engineer_R2611165"
  맞는 주소   .../wday/cxs/amat/External/job/SingaporeSGP/FEP-Engineer_R2611165

채용 사이트가 화면을 그릴 때 쓰는 것과 같은 경로입니다. 인증은 필요 없습니다.

code 는 무엇인가
----------------
채용 사이트 주소에서 도메인과 사이트 이름을 그대로 적습니다.

  https://valeo.wd3.myworkdayjobs.com/Valeo_Careers
  → "code": "valeo.wd3.myworkdayjobs.com/Valeo_Careers"

앞의 valeo 가 회사, wd3 이 서버, 뒤가 사이트 이름입니다. 셋 다 있어야
API 주소를 만들 수 있어 통째로 받습니다.

한국 공고만 담습니다
--------------------
Workday 는 전 세계 공고를 한 사이트에 올립니다. 그대로 받으면 수백 건이
쏟아지고 대부분 해외입니다. 국내 구직자용 사이트이므로 한국 근무지만
남깁니다. 해외까지 원하면 companies.json 에 "overseas": true 를 넣으세요.

한국 회사가 자기 테넌트를 쓰는 경우에는 companies.json 에
"koreaOnly": true 를 넣으세요. 근무지를 거르지 않고 전부 담습니다.
자세한 이유는 list_open() 안의 설명을 보세요.

한국을 거르는 방법을 바꿨습니다 (2026-10-06)
--------------------------------------------
예전에는 공고를 전부 받아 근무지 글자에서 지명을 찾아 걸렀습니다.
두 가지가 문제였습니다.

1. 지명으로는 못 걸러냅니다
   어플라이드 머티어리얼즈의 한국 근무지 표기는 'Hwaseong-Lucestar(KOR)',
   'Pyeongtaek-Mokok(KOR)' 입니다. 'korea' 도 '화성' 도 들어 있지 않아
   한국 공고 87건이 전부 해외로 걸러집니다. 공장 이름을 지명 자리에 쓰는
   회사는 지명 목록을 아무리 늘려도 따라갈 수 없습니다.

2. 전부 받는 것이 너무 비쌉니다
   어플라이드는 전 세계 공고가 2,000건, KLA 는 1,072건입니다. 20건씩
   받으면 회사 하나에 요청이 100번입니다. 갱신이 끝나지 않습니다.

그래서 서버에 "한국만 주세요" 라고 요청합니다. 목록 API 는 응답에
facets(검색 조건) 목록을 함께 주고, 그 안에 나라별 항목과 id 가 있습니다.

    "facets": [{"facetParameter": "Country",
                "values": [{"id": "7a5a...28da",
                            "descriptor": "Korea, Republic of",
                            "count": 87}, ...]}]

이 id 를 appliedFacets 에 넣어 다시 부르면 한국 공고만 옵니다.
어플라이드는 요청이 100번에서 5번으로 줄고, 근무지 표기와 무관하게
정확합니다.

id 를 코드에 적어두지 않습니다
    나라 id 는 테넌트마다 같아 보이지만 확인한 바가 없습니다. 그래서 첫
    응답의 facets 에서 그 테넌트가 알려준 값을 그대로 꺼내 씁니다.
    추측한 값을 넣지 않습니다.

facets 에 한국이 없으면
    그 회사는 지금 한국 공고가 없다는 뜻입니다(2026-10-06 KLA 가 그랬습니다).
    조건 없이 전부 받아 예전 방식으로 거르는 쪽으로 넘어가되, 전 세계
    공고가 SAFE_TOTAL 보다 많으면 요청을 쏟지 않고 멈추고 로그에 남깁니다.
    일진·야놀자·동화기업처럼 한국 기업 테넌트는 공고가 적어 이 길로 갑니다.
"""
import gzip
import json
import re
import html
import time
import urllib.parse
import urllib.request
import zlib

import relay_client

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 "
      "(+https://searchjob.co.kr job aggregator)")

PAGE = 20          # Workday 는 한 번에 20건씩 줍니다
MAX_PAGES = 25     # 안전장치. 500건이면 충분합니다

# 한국 조건을 못 찾았을 때, 전부 받아도 되는 전 세계 공고 수의 한도.
#
# 400건이면 요청 20번입니다. 그 이상이면 받지 않고 멈춥니다. 외국계
# 대형 테넌트(어플라이드 2,000건·KLA 1,072건)를 조건 없이 받으면 요청이
# 100번씩 들어가 갱신 전체가 제한 시간에 걸립니다. 한국 공고가 없어서
# 조건이 안 나온 것이므로, 멈춰도 잃는 것이 없습니다.
SAFE_TOTAL = 400

# facets 의 나라 항목에서 한국을 찾는 말.
# 'Korea, Republic of', 'South Korea', '대한민국' 모두 걸립니다.
KOREA_NAME = re.compile(r"korea|대한민국|한국", re.I)

# en-EN, ko-KR, de-DE 같은 언어 코드. 사이트 이름이 아닙니다.
LANG = re.compile(r"[a-z]{2}-[A-Za-z]{2}")

# 한국 근무지 판별.
#
# Workday 는 근무지를 자유 문자열로 줍니다. 회사마다 표기가 제각각이라
# 목록에 없는 지명이 나오면 해외로 잘못 걸러집니다.
# 그래서 아래 목록을 넉넉히 두고, 그래도 전부 걸러지면 실제로 어떤 문자열이
# 왔는지 로그에 남깁니다. 추측으로 늘리지 말고 그 로그를 보고 추가하세요.
KOREA = re.compile(
    r"korea|대한민국|한국"
    r"|서울|seoul|부산|busan|대구|daegu|인천|incheon|광주|gwangju"
    r"|대전|daejeon|울산|ulsan|세종|sejong"
    r"|경기|gyeonggi|강원|충북|충남|전북|전남|경북|경남|제주|jeju"
    r"|수원|suwon|성남|판교|pangyo|용인|안양|부천|안산|시흥|화성|평택|김포|파주|이천|광명"
    r"|천안|cheonan|아산|asan|당진|서산|충주|청주|cheongju"
    r"|전주|jeonju|완주|익산|군산|여수|순천|목포"
    r"|포항|pohang|구미|gumi|경주|안동|김천|창원|changwon|김해|양산|거제|진주"
    r"|원주|춘천|강릉", re.I)


def _parts(code):
    """code 를 (호스트, 테넌트, 사이트) 로 나눕니다."""
    c = (code or "").strip().replace("https://", "").replace("http://", "").strip("/")
    if "/" not in c:
        raise ValueError(
            f"code 형식이 잘못됐습니다: {code!r}\n"
            "  '회사.wd3.myworkdayjobs.com/사이트이름' 형태여야 합니다.")
    host, rest = c.split("/", 1)
    tenant = host.split(".")[0]
    parts = [x for x in rest.split("/") if x]
    # 주소에 언어 코드가 끼는 경우가 있습니다. en-EN, ko-KR, de-DE 같은 것들입니다.
    # 이걸 사이트 이름으로 쓰면 API 주소가 틀립니다.
    parts = [x for x in parts if not LANG.fullmatch(x)]
    if not parts:
        raise ValueError(
            f"code 에 사이트 이름이 없습니다: {code!r}\n"
            "  언어 코드만 있습니다. 채용 사이트 주소에서 언어 코드 뒤에 오는\n"
            "  이름까지 넣어주세요. 예: valeo.wd3.myworkdayjobs.com/en-EN/Valeo_Careers")
    return host, tenant, parts[0]


# 브라우저가 이 API 를 부를 때 보내는 머리글 (2026-12-15 추가)
# ------------------------------------------------------------------
# 2026-12-02 무렵부터 wd1·wd3·wd5 테넌트가 0건이 됐습니다. 12-15 접속 진단
# (block.yml, 깃허브 러너)에서 3M·화이자는 User-Agent 만 보내면 Cloudflare
# 보안 확인(429)에 걸리고, 브라우저가 보내는 머리글을 다 채우면 꼬리표를
# 단 채로 200 이 나왔습니다(GSK 는 둘 다 200). 나라 차단이 아니라 머리글이
# 모자랐던 것입니다. 그래서 채용 화면이 이 API 를 부를 때 크롬이 보내는
# 머리글을 채웁니다. User-Agent 의 집계기 꼬리표는 그대로 둡니다.
# 검색봇 흉내는 하지 않습니다.
#
# Accept-Encoding 을 적으면 압축된 본문이 옵니다. urllib 은 풀어 주지
# 않으므로 _read() 에서 직접 풉니다. br(brotli)은 기본 파이썬에 해제기가
# 없어 적지 않습니다.
def _headers(url, post=False):
    p = urllib.parse.urlsplit(url)
    origin = f"{p.scheme}://{p.netloc}"
    h = {
        "User-Agent": UA,
        "Accept": "application/json",
        "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
        "Accept-Encoding": "gzip, deflate",
        "Referer": origin + "/",
        "Sec-Fetch-Dest": "empty",
        "Sec-Fetch-Mode": "cors",
        "Sec-Fetch-Site": "same-origin",
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
    }
    if post:
        h["Content-Type"] = "application/json"
        h["Origin"] = origin
    return h


def _read(r):
    raw = r.read()
    enc = (r.headers.get("Content-Encoding") or "").lower()
    if "gzip" in enc:
        raw = gzip.decompress(raw)
    elif "deflate" in enc:
        try:
            raw = zlib.decompress(raw)
        except zlib.error:
            raw = zlib.decompress(raw, -zlib.MAX_WBITS)
    return json.loads(raw.decode("utf-8"))


def _post(url, body):
    headers = _headers(url, post=True)
    if relay_client.relay_enabled():
        # 2026-12-15: 일부 워크데이 서버(wd1·wd3·wd5)가 해외(깃허브 액션)
        # 접속만 막는 것을 대표님이 국내 접속으로 확인했습니다. 헤더는
        # 그대로 두고 보내는 위치만 서울로 옮깁니다 (relay_client.py 참고).
        _, raw = relay_client.relay_post(url, headers, json.dumps(body).encode())
        return json.loads(raw)
    req = urllib.request.Request(
        url, method="POST", data=json.dumps(body).encode(), headers=headers)
    with urllib.request.urlopen(req, timeout=25) as r:
        return _read(r)


def _get(url):
    headers = _headers(url)
    if relay_client.relay_enabled():
        _, raw = relay_client.relay_get(url, headers)
        return json.loads(raw)
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=25) as r:
        return _read(r)


def strip_html(s):
    s = re.sub(r"<br\s*/?>", "\n", s or "", flags=re.I)
    s = re.sub(r"</(p|div|li|tr|h\d)>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    return re.sub(r"\n{2,}", "\n", html.unescape(s)).strip()


def _date(s):
    """'2026-08-31T...' 또는 'Posted Today' 등이 옵니다. 날짜만 뽑습니다."""
    m = re.search(r"(\d{4})-(\d{2})-(\d{2})", str(s or ""))
    return f"{m.group(1)}-{m.group(2)}-{m.group(3)}" if m else ""


def _korea_facet(j):
    """첫 응답의 facets 에서 한국을 고르는 조건을 찾습니다.

    (조건이름, id, 표기, 건수) 를 돌려주고, 없으면 None 입니다.

    조건 이름을 하나로 못 박습니다
    -----------------------------
    회사마다 다릅니다. 2026-10-07 확인: 어플라이드·KLA 는 'Country',
    3M·GSK·화이자는 'Location_Country', 다나허는 'locationCountry' 입니다.
    그래서 이름이 아니라 '한국' 이라고 적힌 값을 찾습니다.

    한 단계 더 안쪽까지 봅니다 (2026-10-07 수정)
    --------------------------------------------
    처음에는 겉 단계만 봤습니다. 그래서 인테그리스·발레오·GM·에어리퀴드·
    보잉·다나허·필립스·MSD 여덟 곳이 "한국 조건이 없다" 로 0건이 됐습니다.
    실제로는 나라 목록이 한 단계 안쪽에 들어 있었습니다.

        facets
          └ locationMainGroup
              └ values[0]  descriptor="Country"  facetParameter="locationCountry"
                  └ values[]  ← 여기에 45개 나라가 있고 '대한민국' 이 들어 있음

    다나허는 이 안쪽에 대한민국 22건이 있는데도 0건으로 처리됐습니다.
    그래서 values 안의 values 까지 재귀로 내려갑니다. 안쪽 값을 쓸 때는
    바깥 이름이 아니라 그 항목이 들고 있는 facetParameter 를 씁니다.

    표기가 한글로 올 수도 있습니다
    ------------------------------
    같은 테넌트가 'Korea, Republic of' 로도, '대한민국' 으로도 줍니다.
    KOREA_NAME 이 둘 다 받습니다.
    """

    def walk(facets, prefer_country, depth=0):
        if depth > 3:
            return None
        for f in (facets or []):
            param = str(f.get("facetParameter") or "")
            if prefer_country and depth == 0 and not re.search(r"country|location", param, re.I):
                continue
            for v in (f.get("values") or []):
                desc = str(v.get("descriptor") or "")
                if v.get("id") and KOREA_NAME.search(desc):
                    return param, v["id"], desc, v.get("count")
                # 안쪽에 또 목록이 있으면 내려갑니다.
                sub = v.get("values")
                if sub:
                    got = walk([{"facetParameter": v.get("facetParameter") or param,
                                 "values": sub}], prefer_country, depth + 1)
                    if got:
                        return got
        return None

    facets = j.get("facets") or []
    return walk(facets, True) or walk(facets, False)


def _page_through(base, facets, label):
    """조건을 걸어 공고를 끝까지 받습니다.

    전체 건수는 첫 응답만 믿습니다 (2026-10-07 수정)
    -----------------------------------------------
    Workday 는 첫 쪽에만 total 을 제대로 주고 2쪽부터 total: 0 을 줍니다.
    어플라이드에서 직접 확인한 응답입니다.

        offset 0   → total 82, 20건
        offset 20  → total 0,  20건   ← 여기서 "40 >= 0" 이 참이 되어 중단
        offset 80  → total 0,  2건    (82건의 마지막)
        offset 100 → total 82, 20건   ← 끝을 넘겨도 또 줍니다(중복)

    그래서 매 쪽의 total 로 끝을 판단하면 40건에서 멈춥니다. 실제로
    어플라이드 87건이 40건으로, KLA 54건이 40건으로 잘렸습니다.
    첫 응답의 total 을 기억해 그 수에 닿을 때까지만 받고, 끝을 넘겨
    받아온 중복은 잘라냅니다.
    """
    out, offset, total = [], 0, None
    for _ in range(MAX_PAGES):
        j = _post(f"{base}/jobs", {
            "appliedFacets": facets, "limit": PAGE,
            "offset": offset, "searchText": ""})
        if total is None:
            total = j.get("total") or 0
        posts = j.get("jobPostings") or []
        if not posts:
            break
        out += posts
        offset += PAGE
        if total and offset >= total:
            break
        time.sleep(0.4)
    else:
        if total and total > MAX_PAGES * PAGE:
            print(f"      ! {label}: {MAX_PAGES * PAGE}건에서 멈췄습니다"
                  f"(전체 {total}건). MAX_PAGES 를 확인하세요.")
    # 끝을 넘겨 다시 받아온 중복을 잘라냅니다.
    return out[:total] if total else out


def list_open(code, overseas=False, korea_only=False):
    """접수중 공고 목록. probe 용으로 밖에서도 씁니다."""
    host, tenant, site = _parts(code)
    base = f"https://{host}/wday/cxs/{tenant}/{site}"
    label = f"workday({tenant}/{site})"

    # 첫 한 번은 조건 없이 불러 전체 건수와 검색 조건 목록을 받습니다.
    first = _post(f"{base}/jobs", {
        "appliedFacets": {}, "limit": PAGE, "offset": 0, "searchText": ""})
    total = first.get("total") or 0

    if overseas:
        return _page_through(base, {}, label)

    # 한국 회사 전용 테넌트는 근무지를 거르지 않습니다 (2026-10-07).
    #
    # 일진·야놀자·동화·삼양처럼 한국 회사가 자기 테넌트를 쓰는 경우입니다.
    # 근무지 표기가 지명이 아니라 사내 명칭이라 지명으로는 못 걸러냅니다.
    #   일진홀딩스_본사 · 디앤코_본사 · 일진다이아몬드_음성공장
    #   (SanhaIT) Headquarters · (Yanolja) Headquarters (MDM Tower)
    # 그리고 이 테넌트들은 나라 조건 자체가 없어 조건을 걸 수도 없습니다.
    # 그래서 2026-10-06 갱신에서 일진홀딩스 12건·산하정보기술 5건·
    # 동화일렉트로라이트 3건이 전부 걸러져 0건이 됐고, 일진다이아몬드는
    # 11건 중 '서울사무소' 가 들어간 5건만 남았습니다.
    #
    # 한국 회사 테넌트라는 것은 사람이 확인해 companies.json 에
    # "koreaOnly": true 로 적습니다. 어댑터가 추측하지 않습니다.
    # 해외 공고가 섞여 올 수는 있지만, 전부 잃는 것보다 낫습니다.
    if korea_only:
        print(f"      · {label}: 한국 회사 테넌트라 근무지를 거르지 않습니다"
              f"(전체 {total}건)")
        return _page_through(base, {}, label)

    found = _korea_facet(first)

    def by_facet():
        param, fid, desc, cnt = found
        print(f"      · {label}: 전체 {total}건 중 한국 조건 적용"
              f"({param}={desc}, {cnt}건)")
        # 서버가 이미 한국만 걸러 주므로 근무지 글자로 다시 거르지 않습니다.
        # 'Hwaseong-Lucestar(KOR)' 처럼 지명이 없는 표기를 떨어뜨리지 않기
        # 위해서입니다.
        return _page_through(base, {param: [fid]}, label)

    # 공고가 많은 테넌트(외국계 대형)는 조건을 걸어야만 받을 수 있습니다.
    if total > SAFE_TOTAL:
        if found:
            return by_facet()
        print(f"      · {label}: 전체 {total}건인데 한국 조건이 없습니다. "
              f"지금 한국 공고가 없는 것으로 보고 넘어갑니다"
              f"(전부 받으면 요청이 {-(-total // PAGE)}번이라 받지 않습니다).")
        return []

    # 공고가 적은 테넌트는 예전 방식을 그대로 둡니다.
    #
    # 일진·야놀자·동화기업처럼 한국 기업 테넌트가 여기 해당합니다. 이들은
    # 이미 잘 수집되고 있고, 나라 정보가 비어 있는 공고가 조건 때문에
    # 빠지는 일을 피하려고 건드리지 않습니다. 요청도 어차피 몇 번뿐입니다.
    out = _page_through(base, {}, label)
    before = out
    out = [x for x in out if KOREA.search(
        f"{x.get('locationsText','')} {x.get('title','')}")]

    # 다 걸러졌는데 한국 조건은 있는 경우. 근무지 표기가 지명이 아니라
    # 공장 이름인 작은 테넌트입니다. 조건을 걸어 다시 받습니다.
    if before and not out and found:
        print(f"      · {label}: 근무지 글자로는 한국을 찾지 못해 "
              f"한국 조건으로 다시 받습니다.")
        return by_facet()

    if before and not out:
        seen = sorted({(x.get("locationsText") or "?") for x in before})[:6]
        print(f"      ! 한국 근무지로 인식된 공고가 없습니다. "
              f"받은 근무지 표기: {seen}")
    return out


def fetch(company):
    """companies.json 항목 하나를 받아 공고 리스트를 돌려줍니다."""
    name = company["name"]
    slug = company["slug"]
    code = company["code"]
    host, tenant, site = _parts(code)
    base = f"https://{host}/wday/cxs/{tenant}/{site}"

    rows = list_open(code, overseas=bool(company.get("overseas")),
                     korea_only=bool(company.get("koreaOnly")))

    # 구조가 다르면 조용히 0건이 됩니다. 그러면 원인을 알 수 없습니다.
    if not rows:
        # 공고가 없는 것과 구조가 바뀐 것을 구분해서 알립니다.
        # 앞 문구는 "구조가 바뀌었을 수 있습니다" 뿐이라, 단순히 채용을
        # 안 하는 회사인데도 오류로 읽혀 원인을 엉뚱한 데서 찾은 적이 있습니다.
        print(f"      · {name}: 접수중 공고 없음. "
              f"채용을 안 하는 중이면 정상입니다. "
              f"공고가 있는데도 0건이면 {base}/jobs 를 확인하세요.")
        return []

    jobs = []
    empty = 0            # 본문이 비어 담지 않은 공고 수. 아래에서 알려 줍니다.
    for x in rows:
        path = x.get("externalPath") or ""
        if not path:
            continue
        jid = path.rstrip("/").split("/")[-1]

        """상세를 받아 본문과 날짜를 채웁니다.

        주소에 job 을 두 번 넣고 있었습니다 (2026-10-19)
        --------------------------------------------------
        externalPath 는 이미 "/job/..." 으로 시작합니다. 거기에 "/job" 을
        한 번 더 붙여서 아래처럼 되어 있었습니다.

            .../External/job/job/SingaporeSGP/FEP-Engineer_R2611165
                         ^^^^^^^^

        워크데이는 이 주소에 406 을 돌려줍니다. 그리고 바로 아래
        except 가 그 오류를 삼켜 본문이 빈 문자열이 됐습니다. 로그도
        남지 않아서, 25개사 335건이 제목만 있는 채로 몇 주를 지났습니다.

        브라우저로 직접 확인한 결과입니다.

            어플라이드    지금 406 → 고친 뒤 200, 본문 4,164자
            일진전기      지금 406 → 고친 뒤 200, 본문 629자

        요청 횟수는 달라지지 않습니다. 406 이 200 으로 바뀔 뿐입니다.

        혹시 워크데이가 경로 형식을 바꾸더라도 job 이 두 번 들어가지
        않도록, 앞에 "/job/" 이 없을 때만 붙입니다.
        """
        body = ""
        info = {}
        try:
            sub = path if path.startswith("/job/") else "/job" + path
            d = _get(base + sub)
            info = d.get("jobPostingInfo") or {}
            body = info.get("jobDescription") or ""
        except Exception as e:
            # 전에는 여기서 아무 말 없이 넘어갔습니다. 그래서 전량 실패를
            # 몇 주 동안 아무도 몰랐습니다. 이제는 남깁니다.
            print(f"      · {name}: 상세를 못 받았습니다 ({jid}) — {e}")
            body = ""
        time.sleep(0.3)

        text = strip_html(body)
        image_only = len(text) < 50 and "<img" in body.lower()

        # 직무 내용이 없는 묵은 공고는 담지 않습니다 (2026-11-02 대표님 결정).
        #
        # 일진홀딩스가 Workday 에 공고를 올려 두고 마감 뒤에 내리지 않고
        # 본문만 지웁니다. 화면에는 「공고 후 30일 이상 경과」로 찍혀 있고
        # 회사소개·핵심가치·인재상·복리후생만 남습니다.
        #
        #   일진홀딩스 IT기획 차/부장급    본문 33자
        #   부동산 개발/관리              본문  0자
        #     ← 같은 자리를 다시 올린 「일진홀딩스 부동산개발/관리」(R-448)는
        #       본문 491자로 멀쩡합니다. 묵은 쪽만 비어 있습니다.
        #
        # 글도 그림도 없으면 구직자에게 보여줄 것이 없고, 원문으로 보내도
        # 회사소개만 나옵니다. 그래서 목록에서 뺍니다.
        #
        # 이미지 공고(image_only)는 그대로 담습니다. 그림이 본문이므로
        # 원문으로 보내면 구직자가 읽을 수 있습니다.
        #
        # 2026-11-02 확인: 워크데이로 받는 열린 공고 373건 중 이 조건에
        # 걸리는 것은 위 2건뿐입니다. 다른 회사 공고는 영향이 없습니다.
        if len(text) < 50 and not image_only:
            empty += 1
            continue

        jobs.append({
            "id": f"workday-{tenant}-{jid}",
            "unit": "공고",
            "company": name, "companySlug": slug,
            "title": x.get("title") or "",
            "location": x.get("locationsText") or "",
            # Workday 는 신입/경력을 구분해 주지 않습니다. 지어내지 않습니다.
            "career": "무관",
            # 게시일.
            #
            # 목록의 postedOn 은 "Posted Today" / "Posted 30+ Days Ago" 처럼
            # 글로 옵니다. _date 가 YYYY-MM-DD 만 찾으므로 늘 빈 값이었고,
            # 실제로 337건 전부 게시일이 없었습니다.
            #
            # 상세의 startDate 는 "2026-10-08" 형태로 옵니다. 그쪽을 먼저
            # 봅니다. 상세를 못 받으면 예전처럼 목록 값으로 넘어갑니다.
            "postedAt": _date(info.get("startDate")
                              or x.get("postedOn") or x.get("startDate")),
            # 마감일. 상세에 endDate 가 있으면 씁니다. 워크데이는 대개 주지
            # 않아서 지금까지 빈 값이었고, 없으면 상시채용으로 표시됩니다.
            # 2026-10-19 에 확인한 두 건은 모두 비어 있었습니다.
            "closesAt": _date(info.get("endDate")),
            "dday": None,
            "multiRole": image_only,
            "sourceTitle": "",
            "sourceUrl": f"https://{host}/{site}{path}",
            "description": body if not image_only else "",
        })

    if empty:
        print(f"      · {name}: 직무 내용이 없는 공고 {empty}건 제외 "
              f"(회사가 마감 뒤 본문만 지운 묵은 공고)")
    return jobs
