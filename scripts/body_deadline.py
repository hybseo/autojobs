"""
본문에 적힌 지원 마감일 읽기 (2027-01-01 전체 검수)
------------------------------------------------------------
마감일 칸이 없는 채용 시스템(그린하우스·나인하이어 등)에서는 회사가 마감일을 본문에 적습니다.
「서류 마감일은 1월 10일 일요일 오후 23시 59분까지」인데 사이트에는 상시채용으로 나왔고,
이미 접수가 끝난 공고도 열려 있었습니다.

마감일 칸이 비어 있을 때만 봅니다. 칸에 값이 있으면 그 값이 맞습니다.
우리가 처음 본 날보다 앞선 날짜는 예전 글을 그대로 둔 것이라 쓰지 않습니다
(보령 「~2026.05.17」 공고를 회사가 11월에도 열어 두고 있었습니다).
"""
import html
import re
from datetime import date, timedelta

DATE = (r"(?:(?P<y>20\d\d|['’]\d\d)\s*[.년/-]\s*)?(?P<m>1[0-2]|0?[1-9])\s*[.월/-]\s*"
        r"(?P<d>3[01]|[12]\d|0?[1-9])(?!\d)\s*일?")
HEAD = re.compile(r"(?:지원|접수|모집|서류)\s*(?:서|서류)?\s*(?:지원|접수|전형|제출)?\s*(?P<k>마감일?|마감\s*일자|기한|기간)\s*(?:은|는|이)?[\s:：\-·]*(?P<rest>[^\n]{0,70})")
TAIL = re.compile(DATE + r"[^\n.]{0,22}?(?:에|까지)?\s*(?:서류\s*접수[는를]?|서류[는를]?|접수[는를]?|지원[은을]?)?\s*마감\s*(?:됩니다|돼요|되어요|해요|합니다|예정|될\s*예정)")
ONE = re.compile(DATE)


def _text(body):
    t = re.sub(r"<[^>]+>", "\n", html.unescape(html.unescape(body or "")))
    t = re.sub(r"[ \t\xa0\u200b\ufeff]+", " ", t)
    # 「서류 마감일은」 다음 줄에 날짜가 따로 놓인 것을 한 줄로 잇습니다
    return re.sub(r"\s*\n\s*(?=[:：~∼\d]|마감|까지)", " ", t)


def _day(m, since):
    y = m.group("y")
    mo, d = int(m.group("m")), int(m.group("d"))
    try:
        if y:
            n = int(y.strip("'’"))
            return date(n if n > 100 else 2000 + n, mo, d)
        for year in (since.year, since.year + 1):
            got = date(year, mo, d)
            if got >= since:
                return got
    except ValueError:
        pass
    return None


def from_body(body, first_seen):
    """본문의 마감일(YYYY-MM-DD). 없거나 믿을 수 없으면 빈 글자."""
    if "마감" not in (body or "") and "기한" not in (body or "") and "기간" not in (body or ""):
        return ""
    since = date.fromisoformat((first_seen or "")[:10])
    text = _text(body)
    found = None
    for m in HEAD.finditer(text):
        rest = m.group("rest")
        if re.search(r"[~∼～]", rest):                  # 「12/28 ~ 1/3」: 물결 바로 뒤의 날짜만
            rest = re.split(r"[~∼～]", rest, maxsplit=1)[1]
            hit = ONE.match(rest.strip())
        else:
            hit = ONE.match(rest.strip())
            # 「접수기간 2026.12.21」은 시작하는 날일 수 있습니다
            if hit and m.group("k") == "기간" and not re.match(r"[^\n]{0,24}(?:까지|2[34]\s*[시:])", rest.strip()[hit.end():]):
                hit = None
        if hit:
            found = _day(hit, since)
            break
    if not found:
        hit = TAIL.search(text)
        found = _day(hit, since) if hit else None
    if not found or found < since or found > since + timedelta(days=150):
        return ""
    return found.isoformat()


def fill(jobs):
    """마감일 칸이 빈 공고를 채웁니다. 채운 공고 목록을 돌려줍니다."""
    done = []
    for j in jobs:
        if j.get("closesAt") or j.get("goneAt") or not j.get("firstSeenAt"):
            continue
        got = from_body(j.get("description"), j["firstSeenAt"])
        if got:
            j["closesAt"] = got
            done.append(j)
    return done
