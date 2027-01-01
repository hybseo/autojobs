# -*- coding: utf-8 -*-
"""근무지 표기를 시·도로 맞춥니다 (2026-11-02 대표님 지시).

왜 필요한가
-----------
근무지 칸에 값이 들어 있는데도 지역으로 묶이지 않는 공고가 2,582건
있었습니다. 서로 다른 표기가 346가지입니다.

  Seoul 356 · 본사 151 · 판교 108 · 성수 오피스 100 · Pangyo 97 ·
  역삼 59 · 분당 50 · SEOUL 48 · Rebellions | Korea 36 · 바텍 30 …

서울이 445건으로 나오던 것은 서울에 자리가 적어서가 아니라 영문 표기와
동네 이름을 못 묶어서였습니다.

대표님이 정하신 규칙
--------------------
  1) 영문 표기는 한글로 옮겨 그 지명으로 넣는다
     Seoul → 서울 · Pangyo → 경기 성남 · Hwaseong-si → 경기 화성
  2) 공장·연구소 이름은 제공정보 없음으로 둔다
     의왕연구소 · 전동화공장 · 샤시공장
  3) 지명이 아닌 것도 제공정보 없음으로 둔다
     Rebellions | Korea · PFCT · 바텍 · 본사 · 그룹

2)에 한 가지 단서를 답니다
--------------------------
「천안사업장」·「당진공장」·「구미사업장」처럼 시설 이름 앞에 시·군 이름이
붙은 것은 지명을 그대로 살립니다. 대표님이 2)로 묶으신 것은 「의왕연구소」
같이 회사 안에서만 통하는 이름인데, 천안사업장은 천안이라는 지명이
그대로 들어 있어 버릴 이유가 없습니다. 이 단서가 아니라고 하시면
PLACE_WORD 를 지우면 전부 제공정보 없음이 됩니다.

추측하지 않습니다
-----------------
  Gyeongsang   경북인지 경남인지 안 갈립니다 → 제공정보 없음
  Chungcheong  충북인지 충남인지 안 갈립니다 → 제공정보 없음
  수도권·영남사업본부·충호지점   시·도가 아닙니다 → 제공정보 없음
  봉무리·Bukseong              어디인지 확인하지 못했습니다 → 제공정보 없음

해외는 비우지 않습니다. 「해외」도 구직자에게는 정보입니다.
"""
import re

UNSET = ""          # 화면에서 「제공정보 없음」으로 나갑니다

# ── 1. 영문·로마자 → 한글 지명 ────────────────────────────────
# 키는 소문자로 비교합니다. 부분 일치가 아니라 "이 낱말이 들어 있으면" 입니다.
ROMAN = [
    # (찾을 낱말, 넣을 값) — 앞에 있는 것부터 봅니다. 좁은 것을 위에 둡니다.
    (r"seongnam", "경기 성남"),
    (r"pangyo", "경기 성남"),
    (r"bundang", "경기 성남"),
    (r"hwaseong", "경기 화성"),
    (r"dongtan", "경기 화성"),
    (r"\bjangan\b", "경기 화성"),
    (r"pyeongtaek", "경기 평택"),
    (r"suwon", "경기 수원"),
    (r"yongin", "경기 용인"),
    (r"icheon", "경기 이천"),
    (r"ansan", "경기 안산"),
    (r"anyang", "경기 안양"),
    (r"gimpo", "경기 김포"),
    (r"incheon", "인천"),
    (r"cheonan|chunan", "충남 천안"),
    (r"nonsan", "충남 논산"),
    (r"daesan", "충남 서산"),
    (r"cheongju|chungju-si", "충북 청주"),
    (r"daejeon", "대전"),
    (r"daegu", "대구"),
    (r"gumi", "경북 구미"),
    (r"gyeongsan\b", "경북 경산"),
    (r"pohang", "경북 포항"),
    (r"busan", "부산"),
    (r"gwangju", "광주"),
    (r"ulsan", "울산"),
    (r"sejong", "세종"),
    (r"wonju", "강원 원주"),
    (r"jeju", "제주"),
    (r"seoul", "서울"),
    (r"yeouido", "서울"),
    (r"namdong", "인천"),
    (r"gyeonggi", "경기"),        # 시·군을 못 읽은 경우의 마지막 그물
]

# ── 2. 한글 동네·역·건물 이름 → 시·도 ────────────────────────
# 서울 안의 동네는 구까지 쓰지 않고 「서울」로 둡니다. 구 단위로 거르는
# 화면이 없고, 구를 붙이면 표기가 또 갈립니다.
SEOUL_WORDS = [
    "역삼", "선릉", "삼성역", "삼성동", "강남", "서초", "송파", "마곡", "청담",
    "양재", "신사역", "문정", "여의도", "성수", "구로", "가산", "상암", "마포",
    "종로", "을지로", "광화문", "테헤란", "용산", "당산", "성북", "영등포",
    "LG 사이언스파크", "LG사이언스파크", "서울",
]
AREA_WORDS = [
    # (낱말, 시·도)  — 긴 것부터 봅니다.
    ("판교", "경기 성남"), ("분당", "경기 성남"), ("성남", "경기 성남"),
    ("동탄", "경기 화성"), ("향남", "경기 화성"), ("화성", "경기 화성"),
    ("기흥", "경기 용인"), ("상현", "경기 용인"), ("용인", "경기 용인"),
    ("광교", "경기 수원"), ("수원", "경기 수원"),
    ("평택", "경기 평택"), ("안산", "경기 안산"), ("안양", "경기 안양"),
    ("안성", "경기 안성"), ("이천", "경기 이천"), ("여주", "경기 여주"),
    ("김포", "경기 김포"), ("덕소", "경기 남양주"), ("하남", "경기 하남"),
    ("과천", "경기 과천"), ("시흥", "경기 시흥"), ("파주", "경기 파주"),
    ("송도", "인천"), ("남동", "인천"),
    ("천안", "충남 천안"), ("아산", "충남 아산"), ("당진", "충남 당진"),
    ("서산", "충남 서산"), ("홍성", "충남 홍성"), ("금산", "충남 금산"),
    ("오창", "충북 청주"), ("오송", "충북 청주"), ("청주", "충북 청주"),
    ("음성", "충북 음성"),
    ("전의", "세종"),
    ("구미", "경북 구미"), ("포항", "경북 포항"), ("경산", "경북 경산"),
    ("성주", "경북 성주"), ("성서", "대구"),
    ("거제", "경남 거제"), ("창원", "경남 창원"), ("김해", "경남 김해"),
    ("영암", "전남 영암"), ("고흥", "전남 고흥"),
    ("동해", "강원 동해"), ("원주", "강원 원주"),
    # 시·도 이름이 그대로 들어온 경우 (「플래닛 대전」·「슈퍼패스트 제주」)
    ("부산", "부산"), ("대구", "대구"), ("인천", "인천"), ("광주", "광주"),
    ("대전", "대전"), ("울산", "울산"), ("세종", "세종"), ("제주", "제주"),
    # 도 이름이 빠져 있어 「경기」 한 낱말만 적힌 공고 33건이 통째로
    # 비워지고, 「서울/경기」가 「서울」 하나로 줄었습니다
    # (2026-11-02 최종 점검). 시·군이 함께 적혀 있으면 좁은 쪽이 이깁니다.
    ("경기", "경기"), ("강원", "강원"), ("충북", "충북"), ("충남", "충남"),
    ("전북", "전북"), ("전남", "전남"), ("경북", "경북"), ("경남", "경남"),
]

# ── 3. 시설 이름 ────────────────────────────────────────────
# 2026-11-02 대표님: 「천안사업장처럼 단서가 있어도 근무지 항목이
# 명확하지 않으면 제공정보 없음으로 분류」.
#
# 그래서 생산·연구 시설 이름이 붙은 것은 앞에 시·군이 보여도 비웁니다.
#   천안사업장 · 당진공장 · 구미사업장 · 청주캠퍼스 · 오창에너지플랜트
#   → 전부 제공정보 없음
#
# 사무실 이름은 다릅니다. 「성수 오피스」·「판교 본사」는 성수·판교가
# 곧 근무지입니다. 이쪽은 지명을 그대로 씁니다. 이 구분도 아니라고
# 하시면 OFFICE_WORD 를 PLANT_WORD 에 합치면 전부 비워집니다.
PLANT_WORD = re.compile(r"(공장|사업장|캠퍼스|플랜트|연구소|연구원|시험장|물류센터|작업실)")
OFFICE_WORD = re.compile(r"(오피스|본사|사무소|지사|사옥|센터)")

# ── 주소까지 적혀 있는가 ────────────────────────────────────
#
# 시설 이름이 붙어 있으면 비우는 규칙(2026-11-02 대표님 지시)에 예외가
# 필요합니다. 「천안사업장」은 어디인지 알 수 없지만
# 「코나아이 김포공장 (경기 김포시 대곶면 대곶로 4-78)」은 명확합니다.
# 대표님 말씀은 「근무지 항목이 명확하지 않으면」이었고, 번지까지 적힌 것은
# 명확합니다. 공고가 적어 준 주소를 우리가 지울 이유가 없습니다.
#
# 판정은 둘 다 있어야 합니다 — 시·도 이름과, 길·로 이름 뒤의 번지 숫자.
# 추측이 아니라 글자에 실제로 있는 것만 봅니다. (2026-11-02 최종 점검)
ADDR_SIDO = re.compile(
    r"(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)")
ADDR_STREET = re.compile(r"(?:로|길|대로)\s*\d|\d+번길|\d+-\d+\b|\d+번지")


# 시·도 + 시·군·구 두 낱말
METRO = ("서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "제주")
SIDO_CITY = re.compile(
    r"(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)"
    r" ([가-힣]{1,4}?)[시군구]")


def has_full_address(v):
    """시·도와 번지가 함께 적혀 있으면 참."""
    return bool(ADDR_SIDO.search(v) and ADDR_STREET.search(v))

# ── 4. 해외 ──────────────────────────────────────────────────
OVERSEAS = re.compile(
    # 「해외」라고만 적은 공고가 이 패턴에 안 걸려 통째로 비워지고 있었습니다
    # (2026-11-02 최종 점검). 나라 이름을 안 밝혔을 뿐 해외인 것은 분명합니다.
    r"해외|overseas|"
    r"viet\s?nam|vina|japan|tokyo|도쿄|일본|중국|광저우|상하이|인도네시아|indonesia|"
    r"인도\b|india|미국|\busa\b|\bus\b|san\s?jose|austin|los angeles|san francisco|"
    r"singapore|hong\s?kong|malaysia|selangor|portugal|canada|frankfurt|granby|"
    r"tatabanya|arabia|멕시코|mexico|베트남|영국|\buk\b",
    re.I)

# 2027-01-01: 해외 공고를 담기 시작하면서 나라 이름을 채웠습니다. 전에는
# 「Seattle, United States」·「Warsaw, Poland」·「Taipei, Taiwan」이 비워졌습니다.
# 도시는 그날 실제로 본 것만 적었습니다(쿠팡·몰로코·42dot·베어로보틱스·하이브).
#
# 위의 것과 나눈 까닭: 국내 지명이 함께 있으면(「분당·대만 신주」) 전처럼 국내로 두고,
# 「미표기 (본문에 담당 시장이 대만이라고만 …)」 같은 설명에는 쓰지 않습니다.
OVERSEAS_MORE = re.compile(
    r"united states|united kingdom|\bchina\b|taiwan|poland|germany|france|ireland|australia|"
    r"brazil|thailand|philippines|hungary|netherlands|spain|italy|turkey|switzerland|sweden|"
    r"대만|폴란드|독일|프랑스|아일랜드|호주|브라질|태국|필리핀|헝가리|네덜란드|스페인|이탈리아|튀르키예|"
    r"터키|스위스|스웨덴|체코|슬로바키아|싱가포르|홍콩|말레이시아|캐나다|사우디|아랍에미리트|"
    r"seattle|mountain view|menlo park|sunnyvale|redwood city|riverside|washington dc|new york|"
    r"taipei|taoyuan|taichung|shanghai|beijing|xiamen|warsaw|dublin|sydney|"
    r"hanoi|ho chi minh|hai phong|bengaluru|hyderabad|mumbai|osaka|fukuoka|aichi",
    re.I)

# 요약이 근무지를 못 찾았을 때 적는 말.
NOT_STATED = re.compile(r"\s*(미표기|미기재|미공개)")

# ── 5. 시·도를 못 정하는 말 — 추측하지 않고 비웁니다 ─────────
AMBIGUOUS = re.compile(
    r"(gyeongsang|chungcheong|충청|경상|수도권|전국|＊?전국\(다지역\)|글로벌|코리아|"
    r"korea|korea,?\s*republic of|대한민국|재택근무|근무지\s*선택|오피스|_?본사|그룹|"
    r"별관|연구소|기술연구소|중앙연구소|미래기술원|기업부설연구소|r&d\s*center|"
    r"로보틱스센터|물류터미널|조립/가공|기계장치\s*유지/보수|내구시험|power|se|"
    r"정보통신|텔레콤|뱅크|홀딩스|holdings|코퍼레이션|파트너스|전동화공장|샤시공장|"
    r"거두공장|의왕연구소|영남사업본부|영남지점|충호지점|남부사무소|봉무리|"
    r"bukseong|외\s*\d+\s*곳|\d+\s*locations?)",
    re.I)

SIDO = ("서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기",
        "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주")

# ── 정식 도명을 줄인 표기로 맞춥니다 ──────────────────────────
#
# 2026-11-02 최종 점검에서 찾은 결함입니다. SIDO 에는 줄인 이름만 있어서
# 「경상남도 창녕」·「전라남도 순천시」가 시·도로 읽히지 않고 통째로
# 비워졌습니다. 「충청남도 천안」만 우연히 살아 있었는데, 천안이 AREA_WORDS
# 에 있어서 그 낱말로 걸린 것이고 도명 덕분이 아니었습니다.
#
# AMBIGUOUS 에 「경상」·「충청」이 들어 있는 것은 남/북을 안 밝힌 경우
# (「경상」 하나만 적힌 공고)를 비우기 위한 것입니다. 남·북이 적혀 있으면
# 애매하지 않으므로 여기서 먼저 바꿉니다. 긴 것부터 봅니다.
LONG_SIDO = [
    ("서울특별시", "서울"), ("부산광역시", "부산"), ("대구광역시", "대구"),
    ("인천광역시", "인천"), ("광주광역시", "광주"), ("대전광역시", "대전"),
    ("울산광역시", "울산"), ("세종특별자치시", "세종"),
    ("제주특별자치도", "제주"), ("강원특별자치도", "강원"),
    ("전북특별자치도", "전북"),
    ("경기도", "경기"), ("강원도", "강원"),
    ("충청북도", "충북"), ("충청남도", "충남"),
    ("전라북도", "전북"), ("전라남도", "전남"),
    ("경상북도", "경북"), ("경상남도", "경남"),
]


# 문장 어디에 있든 시·도로 읽히는 이름.
#
# LONG_SIDO 는 글자 맨 앞만 봅니다. 그래서 「춘천 거두공장 (강원도 춘천시
# 동내면 거두단지1길 23)」처럼 시·도가 가운데 있으면 못 읽고 통째로
# 비워졌습니다 (2026-11-02 최종 점검).
#
# 「경상」·「충청」은 넣지 않습니다 — 남·북을 안 밝힌 것은 애매한 채로
# 둬야 합니다. 남·북이 붙은 정식 이름만 넣습니다. 긴 것부터 봅니다.
SIDO_WORDS = [
    ("서울특별시", "서울"), ("부산광역시", "부산"), ("대구광역시", "대구"),
    ("인천광역시", "인천"), ("광주광역시", "광주"), ("대전광역시", "대전"),
    ("울산광역시", "울산"), ("세종특별자치시", "세종"),
    ("제주특별자치도", "제주"), ("강원특별자치도", "강원"),
    ("전북특별자치도", "전북"),
    ("충청북도", "충북"), ("충청남도", "충남"),
    ("전라북도", "전북"), ("전라남도", "전남"),
    ("경상북도", "경북"), ("경상남도", "경남"),
    ("경기도", "경기"), ("강원도", "강원"),
    ("충북", "충북"), ("충남", "충남"), ("전북", "전북"), ("전남", "전남"),
    ("경북", "경북"), ("경남", "경남"), ("제주", "제주"), ("세종", "세종"),
]


def _hits(v):
    """이 글자에서 읽히는 시·도를 전부 모읍니다."""
    got = []
    low = v.lower()
    for w in SEOUL_WORDS:
        if w in v:
            got.append("서울")
    # 여러 시·도가 적혀 있을 수 있으니 첫 하나에서 멈추지 않습니다.
    # 「서울/경기」는 두 곳이라 비워야 하고, 멈추면 「서울」 하나로 줄어듭니다.
    for w, sido in SIDO_WORDS:
        if w in v:
            got.append(sido)
    for w, sido in AREA_WORDS:
        if w in v:
            got.append(sido)
    for pat, sido in ROMAN:
        if re.search(pat, low):
            got.append(sido)
    out = []
    for g in got:
        if g not in out:
            out.append(g)
    return out


# 시·도 여러 곳에서 뽑는 공고의 꼬리말. src/place.js 의 MANY 와 같게 적습니다.
MANY = " 복수 지역"


def _home_places(v):
    """외국 이름과 함께 적힌 글에서 한국 근무지만 모읍니다.

    여러 곳을 늘어놓은 글은 칸마다 따로 봅니다. 「Anyang, China」처럼 외국 이름이 붙은 칸은
    버립니다. 중국 안양이 경기 안양으로 읽히면 안 됩니다."""
    out = []
    for part in re.split(r"\s*(?:/|\||;|·|\n)\s*", v):
        # 「울산(인도네시아)」·「울산, 해외」·「서울 본사(미국 출장)」은 앞에 적힌 국내 근무지를 씁니다.
        # 중국은 안양·광주처럼 국내와 이름이 같은 도시가 있어 빼지 않습니다.
        if re.search(r"[가-힣]", part) and not re.search(r"중국|china", part, re.I):
            part = re.sub(r"\([^)]*\)|,?\s*해외\s*$", " ", part)
        if OVERSEAS.search(part) or OVERSEAS_MORE.search(part):
            continue
        for g in _hits(part):
            if g not in out:
                out.append(g)
    return [g for g in out if not any(o != g and o.startswith(g) for o in out)]


def normalize_location(loc):
    """근무지 한 칸을 시·도 표기로 맞춥니다. 못 정하면 빈 문자열입니다."""
    v = re.sub(r"\s+", " ", str(loc or "")).strip()
    if not v:
        return UNSET

    # 정식 도명으로 시작하면 줄인 표기로 바꿉니다 (「전라남도 순천시」 → 「전남 순천시」).
    for long, short in LONG_SIDO:
        if v.startswith(long):
            v = (short + v[len(long):]).strip()
            break

    # 「경기 광주시」·「전남 광양시」처럼 시·도와 시·군·구만 있으면 그대로 믿습니다
    # (2026-12-26). 낱말로 찾으면 「경기 광주시」가 경기·광주 두 곳으로 읽혀 비워졌습니다.
    if v == "경기 광주":          # 이미 정리한 값이 다시 들어와도 그대로
        return v
    m = SIDO_CITY.fullmatch(v)
    if m:
        return m.group(1) if m.group(1) in METRO else f"{m.group(1)} {m.group(2)}"

    if v.endswith(MANY):          # 이미 정리한 값
        return v
    if OVERSEAS.search(v):
        # 한국과 외국 근무지를 함께 적은 공고 (2027-01-01 전체 검수)
        # 「Poland - Warsaw / … / Korea, Republic of - Seoul」처럼 외국이 하나라도 있으면 「해외」로만
        # 나가서, 한국에서 일할 수 있는 공고가 서울·경기 필터에서 빠졌습니다. 한국 근무지를 씁니다.
        # 우리가 「해외」를 붙인 값(abroad.py)과 회사가 「해외」라고 먼저 적은 값은 그대로 둡니다.
        home = [] if re.match(r"해외|overseas", v, re.I) else _home_places(v)
        if not home:
            return "해외"
        heads = list(dict.fromkeys(g.split()[0] for g in home))
        if len(heads) > 1:
            return "·".join(heads[:3]) + MANY
        return home[0] if len(home) == 1 else heads[0]
    if OVERSEAS_MORE.search(v) and not _hits(v) and not NOT_STATED.match(v) \
            and not re.search(r"한국|국내|korea", v, re.I):
        return "해외"
    # 회사가 「전국」이라고 적은 것은 모르는 것이 아니라 정해진 근무지입니다
    # (2026-12-26). 화면은 12월 16일부터 「전국·복수」로 묶어 보여 주고 있습니다.
    if "전국" in v and not _hits(v):
        return "전국"
    # 통째로 애매한 말일 때만 비웁니다 (「본사」·「Korea」·「3 Locations」).
    if AMBIGUOUS.fullmatch(v):
        return UNSET

    # 생산·연구 시설 이름이면 지명이 보여도 비웁니다 (2026-11-02 지시).
    # 다만 번지까지 적혀 있으면 명확하므로 그대로 둡니다.
    if PLANT_WORD.search(v) and not has_full_address(v):
        return UNSET

    # 여기서부터는 읽히는 시·도만 남깁니다. 전에는 글자가 시·도로 시작하면
    # 통째로 그대로 뒀는데, 그래서 「경기 성남시 분당구 판교역로241번길 20,
    # 9층 (삼평동, 미래에셋벤처타워)」 같은 전체 주소가 카드 칩에 그대로
    # 들어갔습니다. 대표님이 정한 것은 시·도 단위 표기입니다
    # (0a0e7f6 「근무지 표기를 시·도로 맞췄습니다」). 전체 주소는 회사
    # 공고에 있습니다. (2026-11-02 최종 점검)
    got = _hits(v)
    # 「경기」와 「경기 평택」이 같이 걸리면 좁은 쪽만 남깁니다
    # (KOR-Gyeonggi-do-Pyeongtaek-KLA 가 둘 다 걸립니다).
    got = [g for g in got if not any(o != g and o.startswith(g) for o in got)]
    if len(got) == 1:
        return got[0]
    if len(got) > 1:
        # 여러 곳이 읽히면 — 같은 시·도 안이면 그 시·도로, 아니면 비웁니다.
        # 「경기 성남 / 경기 수원」 → 경기,  「송도/서울」 → 추측하지 않고 빈칸
        # (「천안/아산사업장」을 예로 적어 뒀었는데, 그건 「사업장」이라
        #  PLANT_WORD 에서 먼저 비워집니다. 여기까지 오지 않습니다.)
        heads = {g.split()[0] for g in got}
        return heads.pop() if len(heads) == 1 else UNSET

    # 사무실 이름뿐이고 지명이 없으면 비웁니다 (「본사」·「오피스」).
    if OFFICE_WORD.search(v):
        return UNSET

    # 남은 것은 회사명·브랜드명입니다.
    return UNSET


# ── 근무지 이름표와 주소가 따로 오는 채용 시스템 ──────────────────
#
# 그리팅·나인하이어는 근무지마다 회사가 붙인 이름과 실제 주소를 따로 줍니다.
#     이름 「키다리/레진」   주소 「대한민국 서울특별시 성동구 연무장11길 8」
#     이름 「FINDA」         주소 「대한민국 서울특별시 강남구 테헤란로 518」
# 이름만 보던 때는 지명이 아니라며 비워져서, 회사 공고에는 근무지가 있는데
# 우리 화면에는 「제공정보 없음」으로 나갔습니다 (2026-12-26 대표님 질문으로 찾음).
#
# 회사 본사 주소로 추측하는 것이 아닙니다. 그 공고의 근무지 칸에 붙은 주소입니다.
_LEGAL = re.compile(r"㈜|\(주\)|（주）|주식회사")
_SPREAD = re.compile(r"전국|재택|지방|수도권|현장|각\s*지|순환|협의|미정|remote", re.I)


def _split_address(addr):
    """주소에서 「시·도 시군구」만 남깁니다. 못 읽으면 빈 문자열."""
    s = re.sub(r"\s+", " ", str(addr or "")).strip()
    s = re.sub(r"^(대한민국|한국)\s*", "", s)
    s = re.sub(r"^\(?\d{5}\)?\s*", "", s)           # 우편번호
    for long, short in LONG_SIDO:
        if s.startswith(long):
            s = short + " " + s[len(long):].strip()
            break
    m = re.match(SIDO_CITY.pattern + r"(?=\s|$)", s)
    if m:
        return m.group(0)
    head = s.split(" ")[0] if s else ""
    if head in SIDO:
        return head
    # 영문 주소(「20 Pangyoyeok-ro, Seongnam-si, Gyeonggi-do」)와 해외 주소
    return normalize_location(s) if s else ""


def _title_elsewhere(title, region):
    """제목이 다른 시·도를 말하는가. 「영업매니저 - 부산·울산·대구」 + 주소 서울 → 참."""
    t = str(title or "")
    if re.search(r"지역\s*무관|전국|지방|각\s*지역", t):
        return True
    named = {s for s in SIDO if re.search(rf"(?<![가-힣]){s}(?![가-힣])|(?<![가-힣]){s}(?=지역|지점|권|시|도|영업|센터|공장|사업장)", t)}
    return bool(named) and region.split(" ")[0] not in named


def place_region(label, address, company="", title=""):
    """이름표에 지명이 있으면 그것을, 없으면 같은 칸의 주소를 씁니다.

    제목이 다른 지역을 말하면 주소는 쓰지 않습니다(2026-12-26). 직방 「영업매니저 -
    부산·울산·대구」처럼 주소 칸에 서울 본사를 넣어 두는 회사가 있습니다."""
    label = re.sub(r"\s+", " ", _LEGAL.sub(" ", str(label or ""))).strip()
    co = re.sub(r"\s+", " ", _LEGAL.sub(" ", str(company or ""))).strip()
    # 「서울반도체」·「경남제약」처럼 회사 이름에 든 지명을 근무지로 읽지 않습니다.
    bare = label.replace(co, " ").strip() if len(co) >= 2 else label
    got = normalize_location(bare)
    if got:
        return got
    # 「전국 영업지점」·「현장」은 주소가 대표 한 곳일 뿐이라 주소로 채우지 않습니다.
    if _SPREAD.search(bare):
        return ""
    got = _split_address(address)
    return "" if got and _title_elsewhere(title, got) else got
