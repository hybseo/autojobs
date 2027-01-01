# -*- coding: utf-8 -*-
"""
크래프톤(krafton.com) 채용 수집기.

목록  GET https://www.krafton.com/careers/jobs/?var_page={쪽}&search_list_cnt=10
상세  GET https://www.krafton.com/careers/recruit-detail/?job={번호}

왜 따로 만들었나 (2026-12-31)
----------------------------
그전에는 Greenhouse 보드 하나(krafton)만 읽었습니다. 크래프톤은 스튜디오마다 보드를 따로
쓰고(olivetreegames·ludorobotics 등) 회사 홈페이지의 채용공고 목록에 모아 보여 줍니다.
상세 화면은 본문 자리에 Greenhouse 화면을 끼워 넣습니다.

    <iframe src="https://job-boards.greenhouse.io/olivetreegames/jobs/9001272002" …>

그래서 이렇게 읽습니다.
    1) 홈페이지 목록을 끝 쪽까지 읽습니다(쪽마다 10건).
    2) 이미 아는 보드에 같은 제목이 있으면 그 공고로 봅니다.
    3) 없으면 상세 화면을 열어 어느 보드인지 알아내고, 그 보드의 공개 API 를 한 번 읽습니다.
상세 화면은 보드를 새로 알아낼 때만 열므로 요청이 많지 않습니다. 보드가 또 늘거나
이름이 바뀌어도 저절로 따라갑니다.

홈페이지 목록은 늦게 고쳐집니다. 2026-12-31 에 42건이 떠 있었지만 22건은 해외 공고,
14건은 원문이 이미 닫힌 공고(보드에 없고, 열면 ?error=true 로 돌아감)였습니다. 그래서
보드에 실제로 있는 공고만 담습니다. 12-29~30 에 krafton 보드의 50여 건이 빠진 것은
회사가 정말 내린 것입니다.

companies.json 에 따로 등록한 보드(pubgcorporation·bluehole)의 공고는 그쪽에서 담으므로
"skipBoards" 에 적어 두고 여기서는 뺍니다.

공고 id 는 greenhouse 어댑터와 같은 greenhouse-{보드}-{번호} 입니다. 예전 보드에 남아
있는 공고의 주소가 그대로 유지됩니다.
"""
import html
import re
import time
import urllib.error
import urllib.request

import net

from . import greenhouse

BASE = "https://www.krafton.com"
LIST_URL = BASE + "/careers/jobs/?var_page={}&search_list_cnt=10"
DETAIL = BASE + "/careers/recruit-detail/?job={}"
MAX_PAGES = 40

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 "
      "(+https://searchjob.co.kr job aggregator)")

ITEM = re.compile(r"""class=['"]RecruitList-item['"]""")
JOB = re.compile(r"""recruit-detail/\?[^'"]*\bjob=(\d+)""")
TITLE = re.compile(r"""class=['"]RecruitItemTitle-title['"][^>]*>(.*?)</h3>""", re.S)
PAGE = re.compile(r"""var_page=(\d+)""")
FRAME = re.compile(r"""<iframe[^>]+src=['"]https?://[^'"]*greenhouse\.io/(?:embed/job_app\?for=)?([A-Za-z0-9_-]+)/jobs/(\d+)""")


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
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def _key(title):
    return re.sub(r"\s+", "", html.unescape(str(title or ""))).lower()


def parse_list(page):
    """목록 한 쪽 → [(홈페이지 번호, 제목)]"""
    out = []
    for b in ITEM.split(page)[1:]:
        j, t = JOB.search(b), TITLE.search(b)
        if j and t and _text(t.group(1)):
            out.append((j.group(1), _text(t.group(1))))
    return out


def list_open():
    """홈페이지에 떠 있는 공고 전부. 한 건도 못 읽으면 오류를 냅니다."""
    rows, seen, last, n = [], set(), 1, 1
    while n <= min(last, MAX_PAGES):
        page = _get(LIST_URL.format(n))
        got = parse_list(page)
        if not got:
            raise RuntimeError(f"채용공고 목록 {n}쪽을 읽지 못했습니다. 받은 HTML {len(page)}자. 화면 구조가 바뀌었는지 보세요.")
        rows += [x for x in got if x[0] not in seen]
        seen |= {x[0] for x in got}
        # 쪽 번호 단추는 다섯 개씩 보입니다. 뒤 쪽으로 가면 더 큰 번호가 나옵니다.
        last = max([last] + [int(x) for x in PAGE.findall(page)])
        n += 1
        time.sleep(0.5)
    return rows


def fetch(company):
    """companies.json 항목 하나를 받아 공고 리스트를 돌려줍니다."""
    skip = {str(b).lower() for b in (company.get("skipBoards") or [])}
    rows = list_open()

    boards, by_title, lost = {}, {}, []

    def read(board):
        """보드 하나를 greenhouse 어댑터로 읽습니다. 해외 공고도 함께 옵니다."""
        jobs = greenhouse.fetch({**company, "code": board, "overseas": True})
        boards[board] = {j["id"]: j for j in jobs}
        for j in jobs:
            by_title.setdefault(_key(j["title"]), []).append((board, j))
        time.sleep(0.5)

    picked, opened, out_kr, in_abroad, sep, apart = {}, 0, 0, 0, 0, []
    for no, title in rows:
        hit = [x for x in by_title.get(_key(title), []) if x[1]["id"] not in picked]
        if hit:
            board, j = hit[0]
        else:
            opened += 1
            m = FRAME.search(_get(DETAIL.format(no)))
            time.sleep(0.5)
            if not m:
                lost.append(title)
                continue
            board = m.group(1).lower()
            if board in skip:
                sep += 1
                apart.append(f"{board}/{m.group(2)}")
                continue
            if board not in boards:
                read(board)
            j = boards[board].get(f"greenhouse-{board}-{m.group(2)}")
            if j is None:
                lost.append(f"{title} ({board}/{m.group(2)})")
                continue
        # 2027-01-01 대표님 지시로 해외 스튜디오 공고도 담습니다 (companies.json 의 overseas).
        # 게시판에 실제로 있는 공고만 담는 규칙은 그대로입니다 (위의 lost).
        abroad_job = not greenhouse.KOREA.search(j["location"] or "")
        if abroad_job and not company.get("overseas"):
            out_kr += 1
            continue
        in_abroad += abroad_job
        picked[j["id"]] = j

    print(f"      · 크래프톤: 홈페이지 {len(rows)}건 · 보드 {({b: len(v) for b, v in boards.items()})} · 상세 {opened}번 열음 "
          f"→ 담은 공고 {len(picked)}건, 그중 해외 {in_abroad}건 (해외 {out_kr}건·따로 담는 보드 {sep}건 제외)")
    if lost:
        print(f"      · 크래프톤: 원문을 찾지 못한 공고 {len(lost)}건: {lost[:10]}")
    if apart:
        print(f"      · 크래프톤: 따로 담는 보드 {apart[:10]}")
    if rows and len(lost) > len(rows) / 2:
        raise RuntimeError(f"공고 {len(rows)}건 중 {len(lost)}건의 원문을 찾지 못했습니다. 상세 화면 구조가 바뀌었는지 보세요.")
    return list(picked.values())
