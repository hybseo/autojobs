# -*- coding: utf-8 -*-
"""
등록된 모든 기업의 접수중 공고를 수집해 src/data/jobs.json 을 갱신합니다.

  python scripts/fetch_jobs.py                 전체 수집
  python scripts/fetch_jobs.py --ats recruiter  특정 ATS 만 (다른 회사 공고는 그대로 둠, 쉼표로 여럿)
  python scripts/fetch_jobs.py --dry-run        파일을 쓰지 않고 건수만 확인
  python scripts/fetch_jobs.py --workers 1      동시에 돌리지 않고 한 줄로

이 파일은 지휘만 합니다. 실제 수집은 scripts/adapters/ 안의 어댑터가 합니다.
기업을 추가할 때는 src/data/companies.json 만 고치면 됩니다. 이 파일은 건드리지 마세요.
새 채용 시스템을 붙일 때만 scripts/adapters/ 에 파일을 하나 추가하면 됩니다.
자세한 규약은 scripts/adapters/__init__.py 를 보세요.
"""
import contextlib
import html
import io
import json
import multiprocessing
import queue
import re
import signal
import sys
import time
from pathlib import Path
from datetime import date, datetime, timedelta, timezone

# 수집 날짜는 반드시 한국 시간 기준이어야 합니다.
#
# 깃허브 Actions 서버는 UTC 로 돕니다. date.today() 를 그냥 쓰면
# KST 오전 9시 이전 실행에서 하루 전 날짜가 찍힙니다.
# 실제로 KST 06:00 예약 실행이 UTC 로는 전날 21:00 이라, 공고는 새로
# 모였는데 collectedAt 만 어제로 남아 화면에 "1일 전 정보" 경고가 떴습니다.
KST = timezone(timedelta(hours=9))


def today_kst():
    return datetime.now(KST).date().isoformat()


# 사라진 공고 보관 기간.
#
# 60일로 잡은 근거
#   구글은 404 를 한 번 보고 바로 지우지 않고 몇 차례 재확인합니다.
#   색인에서 빠지기까지 대개 1~2개월 걸립니다. 실제로 이 사이트의
#   404 14건은 2026-07-16 에 처음 감지됐는데 8-29 에도 재크롤링
#   되고 있었습니다.
#   30일이면 보관이 끝나는 시점에 구글이 아직 재방문 중이라 404 가
#   다시 생깁니다. 60일이면 대체로 정리됩니다.
#
#   90일로 두면 마감 공고로도 검색 유입을 받을 수 있지만, 데이터가
#   1,318건에서 2,334건으로 커집니다. 지금은 가볍게 두고, 마감
#   페이지로도 유입이 생기는 게 확인되면 그때 늘리세요.
#
#   2026-09-10 부터는 마감일이 아니라 "수집 결과에서 사라진 날" 로
#   셉니다. 상시채용 공고도 함께 보관되므로 데이터가 이전보다 늘어납니다.
KEEP_DAYS = 60

# 수집에 실패한 회사의 지난 공고를 그대로 들고 가는 기간.
#
# 왜 필요한가
#   어댑터가 한 번 실패하면 그 회사 공고가 사이트에서 통째로
#   사라졌습니다. 보관(goneAt)에도 들어가지 않습니다. 보관은
#   "회사가 공고를 내렸다" 일 때 쓰는 장치인데, 실패는 공고가
#   내려갔는지 아닌지를 아예 확인하지 못한 경우입니다.
#
#   실제로 지난 12회 실행 로그를 보면 실패 없는 회차가 한 번도
#   없었습니다(회차당 2~13개사). 실패 사유는 대부분 그때그때
#   다른 일시적 장애입니다.
#     <urlopen error timed out>             한화 47건 · NC 92건
#     SSL handshake failure                 니어스랩 55건 · 카카오게임즈
#     Temporary failure in name resolution  엔젤로보틱스 15건
#     HTTP Error 502 / 500                  성우하이텍 · 레인보우로보틱스
#     HTTP Error 404 / 400                  오늘의집 73건 · 차바이오텍 18건
#   같은 회사가 다음 회차에는 아무 일 없이 잡힙니다. 공고는 살아
#   있는데 우리가 못 받은 것뿐입니다.
#
#   한 번이라도 실패한 적 있는 회사의 공고를 합치면 531건입니다.
#   전체 3,300건의 16%가 네트워크 운에 따라 사라졌다 나타났다
#   했습니다. 총 건수가 3,388건에서 3,202건으로 줄어든 것도
#   기업을 15곳 더 늘린 회차에서 벌어진 일입니다.
#
# 7일로 잡은 근거
#   일시적 장애는 다음 회차(반나절 뒤)면 대개 풀립니다. 7일이면
#   14회 연속 실패해야 데이터가 빠지니 일시 장애는 다 덮습니다.
#   반대로 회사가 채용 시스템을 아예 바꿔 영구 실패하는 경우에도
#   유령 공고가 최대 1주일만 남습니다.
#   들고 간 공고도 마감일 판정은 그대로 받습니다(lib.js). 마감일이
#   지난 것은 7일을 기다리지 않고 알아서 화면에서 빠집니다.
#   7일이 지나 들고 가기를 멈추면, 그 다음부터는 평소대로
#   "사라진 공고" 로 보관(goneAt)에 들어가 60일간 유지됩니다.
STALE_DAYS = 7

# 어댑터와 약속한 표시.
#
# 어댑터가 이 글자로 시작하는 오류를 내면 '실패' 가 아니라 '차단 중' 으로
# 셉니다. 둘을 나누는 이유는 손쓸 방법이 다르기 때문입니다.
#   실패    우리가 고칠 수 있는 것. 주소가 바뀌었거나 화면 구조가 변했거나
#           네트워크 사고. 로그에 ! 로 찍고 실패 수에 넣어 눈에 띄게 합니다.
#   차단 중 상대가 막은 것. 우리가 고칠 것이 없습니다. 로그에 · 로 한 줄만
#           찍습니다. 매 회차 계속 시도하므로 상대가 풀면 저절로 복구됩니다.
#
# 2026-10-06 현재 나인하이어 아홉 곳이 여기 해당합니다(Vercel Attack Mode).
# 자세한 내용은 scripts/adapters/ninehire.py 머리말에 적어 두었습니다.
# 같은 글자가 양쪽 파일에 적혀 있어야 합니다.
BLOCKED = "[차단] "

# 회사 하나에 쓸 수 있는 최대 시간 (2026-12-22 대표님 승인)
# ---------------------------------------------------------
# 2026-12-17 09:18 회차와 2026-12-22 00:17 회차가 똑같이 잡알리오
# (공공기관 (에너지·교통·건설), ats=alio)에서 응답 없이 30분 넘게 멈췄고,
# 그대로 워크플로 전체 제한(당시 180분)에 걸려 취소됐습니다. 취소되면
# 그때까지 2시간 넘게 모은 공고가 한 건도 저장되지 않습니다.
#
# 어댑터 안의 요청 시간 제한(timeout)은 요청 한 번에만 걸립니다.
# 잡알리오는 기관 48곳 × 요청마다 30초 × 3회 재시도라, 사이트가
# 응답을 안 하면 회사 하나에 한 시간 넘게 걸릴 수 있습니다.
#
# 그래서 회사 단위로 시간을 잽니다. 정해진 시간을 넘기면 그 회사만
# 수집 실패로 처리하고(지난 회차 공고는 carry_over 로 그대로 유지),
# 다음 회사로 넘어갑니다.
#
#   기본 10분     평소 가장 오래 걸리는 회사가 7분 남짓입니다
#                 (토스·파마리서치·CJ올리브영·메가존클라우드, 12월 실측).
#   잡알리오 6분  평소 70~95초인데 아침 9시대에는 사이트가 느려 3분을 넘겼습니다
#                 (2027-01-01·02). 그래도 못 받으면 다른 줄을 마친 뒤 한 번 더 엽니다.
#
# 이 시간을 넘긴 회사가 매 회차 같다면, 수집할 공고가 늘어난 것인지
# 로그의 「시간 상한」 줄로 확인하고 아래 숫자를 올리세요.
COMPANY_TIME_LIMIT = 600
ATS_TIME_LIMIT = {"alio": 360}

# 못 받았을 때 다른 줄을 모두 마친 뒤 한 번 더 여는 채용 시스템 (2027-01-02 「이어서 고치기」).
# 처음 실패하고 적어도 LATER_WAIT 초가 지난 뒤에 엽니다. 접속을 거절당한(403·429) 곳은 다시 열지 않습니다.
LATER_ATS = {"alio"}
LATER_WAIT = 1200


class CollectTimeout(BaseException):
    """회사 하나의 수집 시간이 상한을 넘었다는 표시.

    Exception 이 아니라 BaseException 을 상속합니다. 어댑터 안의
    재시도 코드가 except Exception 으로 오류를 삼키고 다시 시도하는
    곳이 많아서(예: alio._get), Exception 이면 상한에 걸려도 어댑터가
    삼키고 계속 돌아 버립니다.
    """


def _on_alarm(signum, frame):
    raise CollectTimeout()


def fetch_with_limit(adapter, company):
    """company 를 수집하되 시간 상한을 넘기면 CollectTimeout 을 냅니다.

    리눅스 타이머(SIGALRM)를 씁니다. 깃허브 Actions(우분투)에서 돕니다.
    타이머가 없는 환경(윈도우)에서는 상한 없이 예전처럼 돕니다.
    """
    limit = ATS_TIME_LIMIT.get(company["ats"], COMPANY_TIME_LIMIT)
    if not hasattr(signal, "setitimer"):
        return adapter.fetch(company), limit
    old = signal.signal(signal.SIGALRM, _on_alarm)
    signal.setitimer(signal.ITIMER_REAL, limit)
    try:
        return adapter.fetch(company), limit
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, old)


# 동시에 돌리는 줄 수 (2026-12-22 대표님 승인)
# -------------------------------------------
# 579곳을 한 줄로 돌면 130분이 걸렸습니다. 그중 절반이 그리팅 275곳입니다.
# 채용 시스템(ats)마다 한 줄을 세우고 여러 줄을 동시에 돌립니다.
#
# 한 시스템에는 언제나 한 줄만 갑니다. 그래서 상대 서버가 받는 요청 속도는
# 예전과 같습니다. 같은 회사 서버를 쓰는 시스템은 SAME_HOST 로 한 줄에 묶습니다.
#
# 줄마다 프로세스를 따로 씁니다. 회사별 시간 상한(SIGALRM)이 프로세스의 주
# 스레드에서만 걸리기 때문에 스레드로는 할 수 없습니다.
WORKERS = 4
SAME_HOST = {"greeting_link": "greeting", "recruiter_v1": "recruiter", "krafton": "greenhouse"}

# 접속 거절이 이어지면 그 채용 시스템은 이번 회차에 더 열지 않습니다 (2026-12-27 대표님 승인)
# --------------------------------------------------------------------------------
# 그리팅 하나를 273곳이 함께 씁니다. 거절당한 뒤에도 남은 회사를 끝까지 두드리면
# 차단이 길어질 수 있습니다. 한 줄에서 연달아 REFUSE_LIMIT 번 거절(403·429)되면
# 그 줄의 나머지는 열지 않고 지난 공고를 그대로 둡니다(carry_over, 최대 STALE_DAYS 일).
# 다음 회차에는 못 연 회사부터 엽니다. 그래야 늘 뒤쪽 회사만 빠지는 일이 없습니다.
# 회사 한 곳만 늘 거절하는 경우(풍산)는 연달아가 아니라서 걸리지 않습니다.
REFUSE_LIMIT = 3
REFUSE_REST = (60, 240)   # 첫 번째·두 번째 거절 뒤에 쉬는 초
REFUSED = re.compile(r"\b(?:HTTP Error|HTTP|status)\s*:?\s*(?:403|429)\b", re.I)


def collect_lane(lane):
    """한 줄의 회사를 차례로 수집합니다. (순번, 결과) 를 하나씩 내놓습니다."""
    row, stopped = 0, False
    for idx, company in lane:
        if stopped:
            yield idx, ([], f"{BLOCKED}접속 거절이 이어져 이번 회차는 열지 않았습니다. 지난 공고를 유지합니다", "", 0.0)
            continue
        res = collect_one(company)
        msg = res[1]
        if msg is None:
            row = 0
        elif REFUSED.search(msg):
            row += 1
            stopped = row >= REFUSE_LIMIT
            # 거절당한 뒤 6초 만에 다음 회사를 열면 셋이 내리 막혀 남은 회사까지 못 엽니다
            # (2026-12-29·2027-01-02 그리팅, 56~73분째 맨 끝 10여 곳). 잠깐 쉬었다 엽니다.
            # 여는 횟수는 그대로이고 간격만 벌어집니다.
            if not stopped and len(lane) > REFUSE_LIMIT:
                time.sleep(REFUSE_REST[row - 1])
        yield idx, res


def load_previous():
    """지난 회차의 jobs.json 을 읽습니다. 없거나 깨졌으면 빈 목록입니다."""
    if not OUT.exists():
        return []
    try:
        return json.loads(OUT.read_text(encoding="utf-8")).get("jobs") or []
    except Exception as e:
        print(f"  ! 기존 jobs.json 을 읽지 못했습니다: {e}")
        return []


def collect_one(company):
    """회사 하나를 수집합니다. (공고 목록, 오류 글, 찍힌 로그, 걸린 초)

    오류는 여기서 글자로 바꿔 돌려줍니다. 어댑터가 찍는 줄은 모아 두었다가
    한꺼번에 찍습니다. 여러 줄이 동시에 돌면 회사끼리 섞이기 때문입니다.
    """
    started = time.monotonic()
    out = io.StringIO()
    got, msg = [], None
    net.reset()
    try:
        with contextlib.redirect_stdout(out):
            got, _limit = fetch_with_limit(adapters.load(company["ats"]), company)
    except CollectTimeout:
        limit = ATS_TIME_LIMIT.get(company["ats"], COMPANY_TIME_LIMIT)
        msg = (f"시간 상한 {str(limit // 60) + '분' if limit >= 60 else str(limit) + '초'}을 넘겨 이번 회차는 건너뜁니다 "
               f"({int(time.monotonic() - started)}초). 사이트가 응답하지 "
               f"않거나 매우 느립니다.")
    except Exception as e:
        msg = str(e) or type(e).__name__
    return got, msg, out.getvalue(), time.monotonic() - started


def try_later(lane, idx, res):
    """못 받은 회사를 이번 회차 끝에 한 번 더 열지. 거절당한 곳은 열지 않습니다."""
    msg = res[1]
    if msg is None or msg.startswith(BLOCKED) or REFUSED.search(msg):
        return False
    return dict(lane)[idx]["ats"] in LATER_ATS


def _lane_worker(lanes, results):
    """남은 줄을 하나씩 가져와 그 줄의 회사를 차례로 수집합니다."""
    while True:
        try:
            lane = lanes.get(timeout=10)
        except queue.Empty:
            return
        since, lane = lane if isinstance(lane, tuple) else (None, lane)
        if since is not None:
            # 뒤로 미룬 줄입니다. 다른 줄이 남았으면 그것부터 합니다
            if not lanes.empty() and time.time() < since + LATER_WAIT:
                lanes.put((since, lane))
                time.sleep(1)
                continue
            time.sleep(max(0, since + LATER_WAIT - time.time()))
        later = []
        for idx, res in collect_lane(lane):
            if since is None and try_later(lane, idx, res):
                later.append(idx)
            else:
                results.put((idx, res))
        if later:
            lanes.put((time.time(), [x for x in lane if x[0] in later]))


def collect_all(companies, workers, first=()):
    """모든 회사를 수집하며 (순번, 결과) 를 끝나는 대로 하나씩 내놓습니다.

    결과를 못 돌려준 회사(프로세스가 통째로 죽은 경우 등)는 오류로 내놓습니다.
    그러면 다른 실패와 똑같이 지난 회차 공고가 유지됩니다.
    first 는 지난 회차에 못 받은 회사 slug 입니다. 자기 줄에서 먼저 엽니다.
    """
    lanes = {}
    for i, c in sorted(enumerate(companies), key=lambda x: x[1]["slug"] not in first):
        lanes.setdefault(SAME_HOST.get(c["ats"], c["ats"]), []).append((i, c))
    workers = min(workers, len(lanes))
    if workers <= 1 or "fork" not in multiprocessing.get_all_start_methods():
        for lane in lanes.values():
            yield from collect_lane(lane)
        return

    ctx = multiprocessing.get_context("fork")
    todo, results = ctx.Queue(), ctx.Queue()
    # 프로세스를 먼저 띄우고 일감을 넣습니다. 일감을 넣으면 안쪽에서 스레드가
    # 생기는데, 스레드가 있는 채로 프로세스를 가르면 멈출 수 있습니다.
    procs = [ctx.Process(target=_lane_worker, args=(todo, results), daemon=True)
             for _ in range(workers)]
    for p in procs:
        p.start()
    # 회사가 많은 줄부터 시작해야 마지막에 긴 줄 하나만 남지 않습니다.
    for lane in sorted(lanes.values(), key=len, reverse=True):
        todo.put(lane)
    left = set(range(len(companies)))
    while left:
        try:
            i, res = results.get(timeout=5)
        except queue.Empty:
            if any(p.is_alive() for p in procs):
                continue
            try:                         # 죽기 직전에 넣은 것이 남았을 수 있습니다
                i, res = results.get(timeout=1)
            except queue.Empty:
                break
        left.discard(i)
        yield i, res
    for i in sorted(left):
        yield i, ([], "수집 프로세스가 도중에 멈췄습니다", "", 0.0)


_TAGS = re.compile(r"<[^>]+>")


def _text_len(desc):
    return len(re.sub(r"\s+", "", html.unescape(_TAGS.sub(" ", desc or ""))))


def keep_bodies(got, prev_by_id, today_s):
    """이번에 본문을 못 받은 공고에 지난 회차 본문을 그대로 둡니다 (2026-12-22).

    어댑터는 목록을 받은 뒤 공고마다 상세를 따로 읽습니다. 상세 하나가
    실패하면 본문을 빈칸으로 넣는데, 그대로 저장하면 이미 받아 둔 멀쩡한
    본문이 지워졌습니다. 12월 24회차에 44건, LG 는 한 회차에 33건이었습니다.

    본문이 그림으로 바뀐 공고(multiRole)는 회사가 고친 것이므로 건드리지
    않습니다. 지난 본문을 둔 공고에는 bodyStale(처음 못 받은 날)을 적습니다.
    회사별 수집 점검(watch_collect.py)이 이것을 「본문 빔」으로 셉니다.
    """
    kept = 0
    for j in got:
        if j.get("multiRole") or _text_len(j.get("description")) >= 50:
            continue
        old = prev_by_id.get(j.get("id"))
        if not old or _text_len(old.get("description")) < 50:
            continue
        j["description"] = old["description"]
        j["bodyStale"] = old.get("bodyStale") or today_s
        # 근무지도 상세에서 읽는 어댑터가 있어(그리팅) 같이 비었으면 되살립니다.
        if not str(j.get("location") or "").strip():
            j["location"] = old.get("location") or ""
        kept += 1
    return kept


def load_first_seen_seed():
    """공고별 '처음 나타난 날' 씨앗 파일. 없으면 빈 사전입니다."""
    if not SEED.exists():
        return {}
    try:
        return json.loads(SEED.read_text(encoding="utf-8")).get("firstSeen") or {}
    except Exception as e:
        print(f"  ! {SEED.name} 을 읽지 못했습니다: {e}")
        return {}


def stamp_first_seen(jobs, previous, seed, today_s):
    """공고마다 firstSeenAt(우리 데이터에 처음 나타난 날)을 붙입니다.

    왜 필요한가
    -----------
    구글 JobPosting 구조화 데이터는 datePosted(게시일)를 필수로 요구합니다.
    그런데 게시일을 아예 주지 않는 채용 시스템이 있습니다.
      시프트업·SOOP·네오위즈   소스에 날짜 자체가 없음
      그리팅 일부            회사가 openDate 를 비워둠(null)
      LS전선(SF)            화면에 마감일만 있고 게시일이 없음
    2026-10-06 기준 그런 공고가 351건이었고, 구글 Search Console 이
    "'datePosted' 입력란이 누락되었습니다" 를 심각한 문제로 보고했습니다.
    그 공고들은 채용 카드(리치 결과)에서 빠집니다.

    그래서 소스에 게시일이 없을 때는 '우리가 처음 본 날' 을 씁니다.
    서치잡 입장에서는 그 날이 사이트에 올라온 날입니다.

    반드시 한 번만 정하고 다시 바꾸지 않습니다
    ------------------------------------------
    갱신은 하루 두 번 돕니다. 매 회차 그날 날짜를 넣으면 1년 된 상시채용
    공고가 매일 "오늘 올라온 공고" 가 됩니다. 구글에 사실과 다른 것을
    알리는 일이고, 날짜 정보 자체가 쓸모없어집니다. 그래서 순서를 둡니다.

      1. 지난 회차 jobs.json 에 값이 있으면 그것 (한 번 정한 값을 그대로)
      2. 씨앗 파일(first-seen.json) 에 있으면 그것
      3. 둘 다 없으면 오늘 (= 이번에 처음 나타난 공고)

    씨앗 파일은 어디서 왔나
    -----------------------
    2026-10-06 에 저장소의 공고갱신 커밋 165개(2026-08-24 프로젝트 시작
    이후 전부)를 훑어, 각 공고가 처음 등장한 회차의 날짜를 뽑아 만들었습니다.
    그래서 당시 올라와 있던 5,781건이 추정이 아닌 실제 기록을 받았습니다.
    게시일이 없던 351건 중 324건이 과거 날짜를, 27건이 오늘 날짜를
    받았고 그 27건은 실제로 그날 처음 나타난 공고였습니다.
    """
    prev = {j.get("id"): (j.get("firstSeenAt") or "").strip() for j in previous}
    fresh = carried = seeded = 0
    for j in jobs:
        jid = j.get("id")
        v = prev.get(jid) or seed.get(jid) or ""
        if v:
            carried += 1 if jid in prev and prev.get(jid) else 0
            seeded += 1 if not (jid in prev and prev.get(jid)) else 0
        else:
            v = today_s
            fresh += 1
        j["firstSeenAt"] = v
    if fresh:
        print(f"  · 이번에 처음 나타난 공고 {fresh}건에 오늘 날짜를 적었습니다")
    if seeded:
        print(f"  · 씨앗 파일에서 {seeded}건의 최초 등장일을 가져왔습니다")
    return jobs


# 「0건」을 그대로 믿지 않습니다 (2026-12-31 대표님 승인)
# --------------------------------------------------------------------------------
# 어댑터 여럿이 화면을 못 읽으면 경고만 찍고 빈 목록을 돌려줍니다. 그러면 「회사가 공고를
# 전부 내렸다」와 구분되지 않아 멀쩡한 공고가 한꺼번에 마감으로 나갔습니다(2026-12-29 네오위즈
# 15건, 12-31 시프트업 38건). 0건이 오면 두 가지로 나눠 봅니다.
#   1) 어댑터가 「못 읽었다」고 적었으면 수집 실패입니다 → 지난 공고를 STALE_DAYS 일 유지
#   2) 그런 말은 없지만 어제까지 ZERO_MIN 건 넘게 열려 있었으면 ZERO_DAYS 일만 더 지켜봅니다.
#      그 뒤에도 0건이면 정말 내린 것으로 봅니다.
# 새 어댑터는 못 읽었을 때 빈 목록 대신 오류(raise)를 내는 것이 맞습니다.
UNREAD = re.compile(
    r"블록을 찾지 못|데이터를 (?:찾|읽)지 못|데이터베이스가 없|성공이 아닙니다|배열이 아닙니다"
    r"|화면 내용이 없는|칸\([^)]*\)을 찾지 못|하나도 (?:찾|받)지 못|한 줄도 읽지 못|목록을 (?:찾지 못|못 열)"
    r"|목록이 비었거나 실패|공고를 받지 못|접수중 공고를 찾지 못|링크를 찾지 못"
    r"|공고를 찾지 못했습니다\. ?(?:받은 HTML|\(http)")
ZERO_MIN = 5
ZERO_DAYS = 1       # 처음 0건이 된 날과 그다음 날까지


def doubt_zero(previous, company, log, today):
    """0건을 믿어도 되는가. (오류 글, 유지할 날수) 또는 None(믿어도 됨)."""
    today_s = today.isoformat()
    live = sum(1 for j in previous
               if j.get("companySlug") == company["slug"] and not (j.get("goneAt") or "").strip()
               and (not j.get("closesAt") or j["closesAt"] >= today_s))
    if not live:
        return None
    m = UNREAD.search(log or "")
    if m:
        line = next((x.strip(" !·") for x in log.splitlines() if m.group(0) in x), m.group(0))
        return f"공고 화면을 읽지 못했습니다 — {line[:120]}", STALE_DAYS
    if live >= ZERO_MIN:
        return f"공고 {live}건이 한꺼번에 0건이 되어 하루 더 확인합니다.", ZERO_DAYS
    return None


def carry_over(previous, company, today, max_days=STALE_DAYS):
    """수집에 실패한 회사의 지난 공고를 STALE_DAYS 일간 그대로 돌려줍니다.

    보관(goneAt) 된 공고는 들고 가지 않습니다. 그것들은 이미
    "내려간 공고" 로 판정이 끝난 것이고 keep_recently_closed 가
    따로 챙깁니다. 여기서 들고 가는 것은 지난 회차에 멀쩡히
    접수중이던 공고뿐입니다.
    """
    slug = company["slug"]
    today_s = today.isoformat()

    kept, too_old = [], 0
    for j in previous:
        if j.get("companySlug") != slug:
            continue
        if (j.get("goneAt") or "").strip():
            continue

        # 처음 실패한 날. 적혀 있으면 그대로 두고, 처음이면 오늘입니다.
        since = (j.get("staleSince") or "").strip()
        if not since:
            since = today_s
        try:
            parsed = date.fromisoformat(since)
            since = parsed.isoformat()
            days = (today - parsed).days
        except ValueError:
            since, days = today_s, 0
        if days < 0:                 # 시계 문제로 미래 날짜가 적힌 경우
            since, days = today_s, 0

        if days > max_days:
            too_old += 1
            continue

        j = dict(j)
        j["staleSince"] = since
        kept.append(j)

    if kept:
        print(f"      · 지난 회차 공고 {len(kept)}건을 그대로 둡니다 "
              f"(수집 실패, 최대 {max_days}일)")
    if too_old:
        print(f"      · {max_days}일 넘게 수집되지 않아 {too_old}건을 뺍니다")
    return kept


def has_page(job, summaries):
    """이 공고의 상세 페이지가 있는가. src/lib.js summaryOf 와 같은 규칙입니다."""
    s = summaries.get(job.get("id"))
    return bool(s and not s.get("skip") and s.get("duties"))


# 요약이 끝난 뒤 사라진 공고에 남겨 둘 본문 글자 수.
# 화면은 요약을 그리므로 원문이 필요 없고, 직무 분류(src/roles.js rolesOf)만
# 제목에 직무가 없을 때 본문 앞 600자를 봅니다. 그만큼만 남깁니다.
GONE_BODY = 600


def trim_gone_body(desc):
    """roles.js stripTags 와 같은 순서로 글자만 남기고 앞부분만 자릅니다."""
    t = re.sub(r"(?is)<(script|style)\b[^>]*>.*?</\1>", " ", desc or "")
    t = re.sub(r"<[^>]+>", " ", t)
    t = re.sub(r"(?i)&nbsp;|&#160;", " ", t)
    # &amp; 와 나머지 기호는 그대로 둡니다. 화면 쪽에서 한 번 풀므로 여기서
    # 미리 풀면 두 번 풀립니다. 풀면서 줄어드는 만큼 넉넉히 남깁니다.
    return re.sub(r"\s+", " ", t).strip()[:GONE_BODY + 200]


def keep_recently_closed(fresh, old=None, summaries=None):
    """수집 결과에서 사라진 공고를 KEEP_DAYS 일간 데이터에 남깁니다.

    왜 필요한가
    -----------
    수집기는 매번 새로 받은 것으로 jobs.json 을 통째로 덮어씁니다.
    공고가 사라지면 /job/{id}/ 페이지도 사라져 404 가 됩니다.

    구글은 한 번 색인한 주소를 한동안 계속 방문합니다. 그때마다 404 를
    만나면 사이트 품질을 낮게 봅니다. 실제로 2026-09 초 색인된 32개 중
    14개가 404 였고, 전부 사라진 공고였습니다.

    그래서 사라진 뒤에도 일정 기간 데이터에 남겨 페이지를 유지합니다.
    화면 목록에는 나오지 않고, 상세 페이지가 "마감되었습니다" 를 보여주며
    다른 공고로 안내합니다. 사이트맵에는 진행중인 것만 넣습니다.

    기준은 마감일이 아니라 "사라진 날" 입니다
    -----------------------------------------
    예전에는 closesAt(마감일)로만 보관 여부를 정했습니다. 그래서 세 가지가
    통째로 새어 나갔습니다.

      1. 마감 당일에 사라진 공고
         마감일로부터 0일이라 조건(0 < gone)에 걸리지 않았습니다.
         2026-09-10 현대모비스 공고가 이렇게 사라졌습니다.

      2. 상시채용 공고
         마감일이 없어 계산 자체를 못 했습니다. 그런데 지금 데이터의
         약 65%(1,827건 중 1,188건)가 상시채용입니다. 넥슨·시프트업처럼
         마감일 없이 올리는 회사의 공고가 전부 여기 해당합니다.
         회사가 내리는 순간 흔적 없이 사라졌습니다.

      3. 마감일이 아직 남았는데 사라진 공고
         회사가 조기 마감하거나 공고를 고쳐 올려 id 가 바뀌면 이렇게 됩니다.
         마감일 기준으로는 음수라 걸러졌습니다.

    이제는 마감일을 보지 않고, 수집 결과에서 빠진 날(goneAt)을 적어 두고
    그날로부터 KEEP_DAYS 일을 셉니다. 어떤 이유로 사라졌든 똑같이 남습니다.

    goneAt 은 이 함수가 붙이는 값입니다
    -----------------------------------
    처음 사라진 날 한 번만 적고, 그 뒤로는 건드리지 않습니다. 매번 오늘
    날짜로 덮어쓰면 영원히 지워지지 않습니다.

    공고가 되살아나면(회사가 다시 올리면) 새 수집 결과에 id 가 있으므로
    아래 have 검사에서 걸러지고, goneAt 없는 새 항목으로 교체됩니다.

    페이지가 없던 공고는 보관하지 않습니다
    --------------------------------------
    없는 페이지는 404 가 날 일도 없으므로 보관해봐야 파일만 커집니다.

    상세 페이지는 2026-11-02 부터 본문이 아니라 요약이 있으면 만듭니다
    (lib.js hasDetail). 여기는 본문 50자 기준으로 남아 있어서, 본문은 비고
    요약은 있는 공고(그림 공고 등)가 내려가면 보관도 넘겨보내기 기록도 없이
    사라져 404 가 됐습니다. 이제 요약이 있어도 보관합니다 (2026-12-22).

    요약이 있는 공고는 보관할 때 본문을 앞부분만 남깁니다(trim_gone_body).
    2026-12-22 기준 jobs.json 57MB 중 21MB 가 화면에 안 나오는 이 본문이었고,
    깃허브 한도가 파일당 100MB 입니다.
    """
    old = load_previous() if old is None else old
    summaries = summaries or {}

    have = {j.get("id") for j in fresh}
    today = datetime.now(KST).date()
    today_s = today.isoformat()

    kept, expired = [], 0
    redirect_adds = {}
    ended = []          # 데이터에서 완전히 빠지는 공고 → 채용 이력
    tags = {}
    try:
        tags = json.loads((ROOT / "src" / "data" / "job-tags.json").read_text(encoding="utf-8")).get("tags") or {}
    except Exception:
        pass            # 태그가 없어도 이력은 남깁니다
    for j in old:
        # 이번에도 잡혔으면 살아 있는 공고입니다. 새 것으로 갱신됩니다.
        if j.get("id") in have:
            continue

        # 상세 페이지가 없던 공고는 404 도 나지 않습니다.
        page = has_page(j, summaries)
        if not page and len((j.get("description") or "").strip()) < 50:
            ended.append(history_row(j, j.get("goneAt") or today_s, summaries, tags))
            continue

        # 사라진 날. 이미 적혀 있으면 그대로 두고, 처음이면 오늘로 적습니다.
        gone_at = (j.get("goneAt") or "").strip()
        if not gone_at:
            gone_at = today_s

        try:
            parsed = date.fromisoformat(gone_at)
            # 형식을 YYYY-MM-DD 로 통일해 둡니다. 파이썬 3.11 부터는
            # "20260901" 같은 형태도 받아주지만, 저장은 한 가지로 맞춥니다.
            gone_at = parsed.isoformat()
            days = (today - parsed).days
        except ValueError:
            # 날짜를 읽을 수 없으면 오늘로 고쳐 적고 다시 셉니다.
            # 깨진 값을 그대로 두면 다음에도 또 걸려 영영 정리되지 않습니다.
            gone_at = today_s
            days = 0

        # 미래 날짜가 적혀 있으면(시계 문제 등) 오늘로 되돌립니다.
        if days < 0:
            gone_at, days = today_s, 0

        if days > KEEP_DAYS:
            expired += 1
            ended.append(history_row(j, gone_at, summaries, tags))
            slug = (j.get("companySlug") or "").strip()
            if slug:
                redirect_adds[j.get("id")] = slug
            continue

        j = dict(j)
        j["goneAt"] = gone_at
        j.pop("bodyStale", None)
        if page:
            j["description"] = trim_gone_body(j.get("description"))
        kept.append(j)

    if kept:
        fresh_gone = sum(1 for j in kept if j["goneAt"] == today_s)
        print(f"  · 사라진 공고 {len(kept)}건을 보관합니다 "
              f"(오늘 {fresh_gone}건 신규, 최대 {KEEP_DAYS}일)")
    if expired:
        print(f"  · 보관 기간이 끝난 공고 {expired}건을 내보냅니다")
    record_redirects(redirect_adds)
    try:
        record_history(ended)
    except Exception as e:      # 이력 저장이 실패해도 수집은 계속합니다
        print(f"  ! 채용 이력 저장 실패: {type(e).__name__}: {str(e)[:120]}")
    return fresh + kept


sys.path.insert(0, str(Path(__file__).resolve().parent))
import adapters  # noqa: E402
import net  # noqa: E402
from loc_normalize import normalize_location, UNSET
import body_deadline  # noqa: E402
import slim_body  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
REGISTRY = ROOT / "src" / "data" / "companies.json"
OUT = ROOT / "src" / "data" / "jobs.json"
SCANS = ROOT / "src" / "data" / "scans.json"
REDIRECTS = ROOT / "src" / "data" / "job-redirects.json"
HISTORY = ROOT / "history"


def history_row(job, gone, summaries=None, tags=None):
    """끝난 공고 한 건을 채용 이력 한 줄로 줄입니다. 본문은 담지 않습니다."""
    jid = job.get("id")
    s = (summaries or {}).get(jid) or {}
    row = {
        "id": jid, "slug": job.get("companySlug") or "", "company": job.get("company") or "",
        "title": job.get("title") or "", "loc": job.get("location") or "",
        "career": job.get("career") or "",
        "first": (job.get("firstSeenAt") or "")[:10], "posted": (job.get("postedAt") or "")[:10],
        "closes": (job.get("closesAt") or "")[:10], "gone": gone,
        "gist": s.get("gist") or "", "tags": (tags or {}).get(jid) or [],
    }
    return {k: v for k, v in row.items() if v}


def record_history(rows):
    """jobs.json 에서 완전히 빠지는 공고를 history/ended-jobs-연도.jsonl 에 한 줄씩 남깁니다
    (2026-12-26 대표님 승인).

    왜 필요한가
    -----------
    공고는 내려가고 60일이 지나면 데이터에서 지웁니다. 그러면 「이 회사가 작년에 무슨
    직무를 얼마나 오래 뽑았나」를 알 길이 없습니다. 기업 페이지의 채용 추이와 채용시장
    자료의 바탕이라, 회사·제목·근무지·경력·기간·요약 한 줄·기술 태그만 가볍게 모읍니다.

    지금 jobs.json 에 있는 공고는 여기 없습니다. 둘을 합치면 2026-08-24 부터의 전체입니다.
    사이트 화면은 이 파일을 읽지 않습니다.
    """
    if not rows:
        return
    HISTORY.mkdir(exist_ok=True)
    added = 0
    by_year = {}
    for r in rows:
        by_year.setdefault((r.get("gone") or "")[:4] or "0000", []).append(r)
    for year, items in by_year.items():
        path = HISTORY / f"ended-jobs-{year}.jsonl"
        have = set()
        if path.exists():
            for line in path.read_text(encoding="utf-8").splitlines():
                try:
                    o = json.loads(line)
                    have.add((o.get("id"), o.get("gone")))
                except ValueError:
                    continue
        new = [r for r in items if (r.get("id"), r.get("gone")) not in have]
        with path.open("a", encoding="utf-8") as f:
            for r in new:
                f.write(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n")
        added += len(new)
    print(f"  · 끝난 공고 {added}건을 채용 이력(history/)에 남겼습니다")


def record_redirects(adds):
    """보관 기간(KEEP_DAYS)이 끝나 jobs.json 에서 완전히 빠지는 공고를
    여기에 영구히 적습니다 (2026-11-13).

    왜 필요한가
    -----------
    공고 데이터는 60일만 들고 있지만, 구글이 그 주소를 찾아오는 건 그보다
    더 오래갈 수 있습니다(실제로 44일째 재크롤링된 사례가 있습니다). 60일을
    더 늘려도 언젠가는 지워야 하므로 같은 일이 반복됩니다.

    그래서 공고 내용은 지우되, "이 주소는 이 회사로 보낸다"는 한 줄만
    영원히 남깁니다. 본문을 다 들고 있는 것보다 훨씬 가볍고, build_redirects.mjs
    가 빌드 때 이 파일을 읽어 dist/_redirects 에 301 줄로 더합니다.

    한 번 적은 뒤에는 지우지 않습니다. 회사가 나중에 수집을 끄거나 사라져도
    여기엔 그대로 둡니다 — build_redirects.mjs 가 그때 가서 회사 페이지가
    실제로 있는지 다시 확인하고, 없으면 홈으로 보냅니다.
    """
    if not adds:
        return
    try:
        doc = json.loads(REDIRECTS.read_text(encoding="utf-8")) if REDIRECTS.exists() else None
    except Exception as e:
        print(f"      ! job-redirects.json 을 읽지 못해 새로 만듭니다: {e}")
        doc = None
    if not isinstance(doc, dict) or not isinstance(doc.get("redirects"), dict):
        doc = {
            "_readme": [
                "마감 보관 기간(60일)이 끝나 jobs.json 에서 완전히 빠진 공고의",
                "영구 기록입니다. 열쇠는 공고 id, 값은 그때 그 공고의 회사 slug 입니다.",
                "scripts/fetch_jobs.py 의 record_redirects() 가 적고, scripts/",
                "build_redirects.mjs 가 빌드 때 읽어 /job/{id}/ → /company/{slug}/",
                "301 넘겨보내기를 만듭니다. 지우지 마세요 — 지우면 그 주소가 다시 404 가 됩니다.",
            ],
            "redirects": {},
        }
    doc["redirects"].update(adds)
    REDIRECTS.write_text(
        json.dumps(doc, ensure_ascii=False, indent=1, sort_keys=False),
        encoding="utf-8")
    print(f"  · 영구 이동 기록 {len(adds)}건 추가 (누적 {len(doc['redirects'])}건)")


def record_scan(jobs, day):
    """이번 수집을 scans.json 에 한 줄 적습니다 (2026-11-02).

    /scan/ 페이지가 이 파일을 읽습니다. 「35일 하루도 빠짐없이 확인했습니다」
    는 이 사이트가 가진 거의 유일한 무기인데, 그 증거가 깃 커밋 메시지에만
    있었습니다. 빌드하는 곳이 저장소를 얕게 받아 오면 꺼낼 수 없습니다.

    같은 날 두 번 돌면 시각만 덧붙입니다. 하루 두 번이 정상입니다.
    """
    try:
        doc = json.loads(SCANS.read_text(encoding="utf-8"))
    except Exception:
        doc = {"runs": []}
    runs = doc.get("runs") or []
    now = datetime.now(KST).strftime("%H:%M")
    fresh = sum(1 for j in jobs if (j.get("firstSeenAt") or "")[:10] == day)

    for r in runs:
        if r.get("day") == day:
            times = list(r.get("times") or [])
            if now not in times:
                times.append(now)
            r["times"] = sorted(times)
            r["new"] = fresh
            break
    else:
        runs.append({"day": day, "times": [now], "new": fresh})

    doc["runs"] = sorted(runs, key=lambda r: r.get("day") or "")
    SCANS.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n",
                     encoding="utf-8")
    print(f"  · 수집 기록에 적었습니다: {day} {now} · 오늘 신규 {fresh}건")
# 공고별 '처음 나타난 날' 씨앗 파일. stamp_first_seen() 설명을 보세요.
SEED = ROOT / "src" / "data" / "first-seen.json"

# ── 2026-08-24 브라우저 확인 기준 접수중 건수 ──────────────
# 한국타이어 16 · HL그룹 13 · 한온시스템 7 · 유라 5 · 현대트랜시스 4
# 현대모비스 1 · 현대케피코 1 · 현대위아 1 · 에스엘 1 · 티에이치엔 2
# 넥센타이어 2 · 세방전지 1 · 삼보모터스 1 · LS일렉트릭 1 · 그 외 소수
# 합계 75건 안팎. 실행 결과가 이와 크게 다르면 API 사양 변경을 의심할 것.

REQUIRED = ("name", "slug", "ats", "code")

# ── 목록에서 빼는 공고 ──────────────────────────────────
#
# 회사 채용페이지에 올라와 있지만 지원할 자리가 아닌 것들입니다.
# 채용박람회 안내, 행사 공지 같은 것이 여기 해당합니다.
#
# 패턴으로 거르지 않습니다. "박람회" 나 "공지" 로 거르면 정상 공고가
# 함께 빠집니다. 실제로 덴티움의 "마케팅본부 PM팀/디자인팀/세미나팀/
# 임상연구팀 인재 채용" 이 "세미나" 때문에 걸릴 뻔했습니다.
#
# 그래서 회사 이름과 제목이 정확히 맞는 것만 뺍니다. 새로 발견하면
# 여기에 한 줄 추가하세요. 제목은 앞부분만 적어도 됩니다.
DROP = [
    ("티에이치엔", "채용박람회"),
    ("로봇앤드디자인", "[공지] 2026년 「R&D 커리어랩 펠로우십"),
    ("원익", "[원익IPS] 상시 채용 공고"),
    ("토비스", "수시채용"),
    ("LG전자", "[LG전자 VS본부] 채용계약Track 온라인 채용 설명회"),
]


def dropped(job):
    """빼야 할 공고인지 봅니다. 회사와 제목이 모두 맞아야 뺍니다."""
    co = str(job.get("company") or "").strip()
    title = str(job.get("title") or "").strip()
    for d_co, d_title in DROP:
        if co == d_co and title.startswith(d_title):
            return True
    return False


# ─── 근무지 정리 ────────────────────────────────────────────────
#
# 회사가 채용 사이트의 "근무지" 칸에 지역 대신 회사 이름을 적어 두는 일이
# 흔합니다. 2026-10-01 기준으로 이런 공고가 500건이 넘었습니다.
#
#   덴티움        근무지 "덴티움"              85건
#   딥엑스        근무지 "㈜딥엑스"            62건
#   무신사        근무지 "무신사 성수 오피스"   121건
#
# 화면에 "덴티움 · 근무지 덴티움" 으로 나와 아무 정보가 되지 못하고,
# 검색에서도 같은 말이 두 번 걸립니다.
#
# 반대로 지역명이 회사 이름과 겹치는 경우도 있습니다.
#
#   데브캣의 근무지 "삼성"(삼성역 일대) 때문에 "삼성" 을 검색하면
#   게임회사 공고가 나왔습니다.
#
# 그래서 저장하기 전에 한 번 정리합니다. 어댑터마다 고치지 않고 여기서
# 처리하면 앞으로 추가되는 회사에도 그대로 적용됩니다.

# 지역으로 읽히게 다듬을 표기. 왼쪽이 그대로 들어온 값입니다.
LOC_RENAME = {
    "삼성": "삼성역",
}

# 회사 이름 뒤에 흔히 붙는 꼬리말. 비교할 때 떼어냅니다.
#
# 영문 꼬리말에는 반드시 단어 경계를 둡니다. 경계가 없으면 낱말 속에
# 숨은 글자까지 잘립니다. 실제로 "Incheon" 의 Inc 를 법인 표기로 보고
# 잘라내 근무지가 " heon" 으로 저장된 공고가 19건 있었습니다 (2026-10-28).
CO_TAIL = re.compile(
    r"(주식회사|\(주\)|㈜|\(유\)|\bInc\b\.?|\bCo\b\.?,?\s*\bLtd\b\.?)", re.I
)


def _co_key(name):
    """회사 이름 비교용. 괄호·공백·법인 표기를 걷어냅니다."""
    s = CO_TAIL.sub(" ", str(name or ""))
    return re.sub(r"[\s·,\.\-()（）]", "", s).lower()


# 회사 이름을 영문으로만 적어 둔 경우를 위해 몇 곳을 손으로 적어 둡니다.
#
#   니어스랩의 근무지가 "NEARTHLAB(서울)" 로 옵니다. 한글 회사명과 글자가
#   달라 자동으로는 떼어지지 않습니다.
#
# 여기 없는 회사는 한글 이름만 비교합니다. 새로 눈에 띄면 추가하세요.
CO_ALIAS = {
    "니어스랩": ["NEARTHLAB", "Nearthlab"],
    "무신사": ["MUSINSA"],
    "토스": ["Toss", "TOSS"],
    "당근": ["Karrot", "DAANGN"],
    "컬리": ["Kurly", "KURLY"],
}


# ── 공고 제목에서 신입/경력을 읽습니다 (2026-11-02 대표님 결정) ──
#
# 「회사에서 정한 경력 구분 기준을 따라」가 지시입니다.
#
# 왜 한 곳에서 하는가
#   ATS 가 경력 구분을 칸으로 주지 않는 곳이 많습니다. 워크데이·그린하우스·
#   애쉬비·브리지 등은 아예 없어서 수집기가 「무관」으로 못박아 둡니다.
#   그런데 회사는 제목에 적어 둡니다 — 「경력사원 모집」, 「대졸신입 수시
#   채용」, 「경력(3년↑)」. 제목도 공고가 준 글이므로 우리 추측이 아닙니다.
#   (요약 규칙에서 근무지에 이미 같은 원칙을 씁니다)
#
#   수집기 여덟 곳에 같은 코드를 넣는 대신 여기 한 번만 둡니다. 새 수집기가
#   들어와도 저절로 적용됩니다.
#
# 2026-11-02 실측: 진행중 4,973건 중 「무관」이 2,133건, 그중 제목에 적혀
# 있는 것이 약 500건이었습니다.
#
# 부정 표현은 건드리지 않습니다
#   「경력 무관」·「경력무관」·「무경력」·「경력 불문」은 회사가 **무관이라고
#   밝힌 것**입니다. 22건 확인했습니다(아우토크립트·키다리스튜디오·크래프톤·
#   엑셈·오토닉스). 이걸 「경력」으로 읽으면 정반대가 됩니다.
#
# 이미 값이 있는 공고는 손대지 않습니다. 수집기가 칸에서 읽은 값이 제목보다
# 정확합니다.
CAREER_UNTOUCHED = re.compile(
    r"무경력|경력\s*무관|경력\s*불문|경력\s*상관\s*없|경력\s*여부\s*무관")
CAREER_NEW = re.compile(
    r"신입|인턴|체험형|신규\s*입사|대졸\s*신입|\bnew\s*grad\b|\bintern(ship)?\b",
    re.I)
CAREER_EXP = re.compile(
    r"경력|중경력|\bsenior\b|\blead\b|\bstaff\b|\bprincipal\b|\d+\s*년\s*이상|\d+\s*년\s*↑",
    re.I)


def career_from_title(career, title):
    """「무관」인 공고만, 제목에 적힌 신입/경력으로 바꿔 돌려줍니다."""
    if str(career or "").strip() != "무관":
        return career
    t = str(title or "")
    if not t or CAREER_UNTOUCHED.search(t):
        return career
    new = bool(CAREER_NEW.search(t))
    exp = bool(CAREER_EXP.search(t))
    if new and exp:
        return "신입/경력"
    if exp:
        return "경력"
    if new:
        return "신입"
    return career


def clean_location(loc, company):
    """근무지에서 회사 이름을 걷어냅니다.

    세 가지를 합니다.
      1) 근무지가 회사 이름과 같으면 비웁니다("덴티움" → "")
      2) 근무지 안의 회사 이름만 떼어냅니다
         ("무신사 성수 오피스" → "성수 오피스")
      3) 지역으로 읽히게 다듬습니다("삼성" → "삼성역")

    회사 이름을 떼고 남은 게 없으면 비웁니다. 지역이 남으면 그대로 씁니다.
    없는 지역을 지어내지 않습니다.
    """
    loc = re.sub(r"\s+", " ", str(loc or "")).strip()
    if not loc:
        return ""

    co_key = _co_key(company)
    if co_key and _co_key(loc) == co_key:
        return ""

    # 근무지 안에 회사 이름이 통째로 들어 있으면 그 부분만 뺍니다.
    co_name = str(company or "").strip()
    for nm in [co_name] + CO_ALIAS.get(co_name, []):
        if nm and len(nm) >= 2 and nm in loc:
            loc = loc.replace(nm, " ")
    # 법인 표기만 남는 경우를 정리합니다.
    loc = CO_TAIL.sub(" ", loc)
    loc = re.sub(r"\s+", " ", loc).strip(" ,·-")
    # 회사명을 떼고 "(서울)" 처럼 괄호만 남으면 괄호를 벗깁니다.
    m = re.fullmatch(r"[（(]\s*([^)）]+?)\s*[)）]", loc)
    if m:
        loc = m.group(1).strip()

    if not loc or _co_key(loc) == co_key:
        return ""

    loc = LOC_RENAME.get(loc, loc)
    # 시·도 표기로 맞춥니다 (2026-11-02 대표님 지시).
    #   영문 표기는 한글 지명으로  Seoul → 서울 · Pangyo → 경기 성남
    #   공장·연구소 이름과 회사명은 비움  의왕연구소 · Rebellions | Korea
    # 자세한 규칙과 근거는 scripts/loc_normalize.py 를 보세요.
    return normalize_location(loc)


def load_companies(only_ats=None):
    data = json.loads(REGISTRY.read_text(encoding="utf-8"))
    out, slugs = [], set()
    for i, c in enumerate(data.get("companies", [])):
        missing = [k for k in REQUIRED if not c.get(k)]
        if missing:
            raise SystemExit(f"companies.json {i}번째 항목에 {missing} 이(가) 없습니다.")
        if c["slug"] in slugs:
            raise SystemExit(f"companies.json 에 slug '{c['slug']}' 가 중복입니다.")
        slugs.add(c["slug"])
        if c.get("enabled") is False:
            continue
        if only_ats and c["ats"] not in only_ats.split(","):
            continue
        out.append(c)
    return out


def main():
    args = sys.argv[1:]
    dry = "--dry-run" in args
    only_ats = None
    if "--ats" in args:
        only_ats = args[args.index("--ats") + 1]

    workers = WORKERS
    if "--workers" in args:
        workers = max(1, int(args[args.index("--workers") + 1]))

    companies = load_companies(only_ats)
    print(f"대상 {len(companies)}개사" + (f" (ats={only_ats})" if only_ats else ""))

    # 수집에 실패한 회사의 공고를 그대로 들고 가기 위해 지난 회차를
    # 미리 한 번만 읽어 둡니다. 회사마다 파일을 다시 읽으면 느립니다.
    previous = load_previous()
    today = datetime.now(KST).date()

    # 특정 ATS 만 돌릴 때는 다른 회사의 공고를 한 글자도 바꾸지 않습니다.
    # 전에는 이번에 안 돌린 회사가 전부 「회사가 내린 공고」로 표시됐습니다
    # (2026-12-22 코드 점검에서 재현: 1,500건 중 1,382건).
    untouched = []
    if only_ats:
        mine = {c["slug"] for c in companies}
        untouched = [j for j in previous if j.get("companySlug") not in mine]
        previous = [j for j in previous if j.get("companySlug") in mine]
    prev_by_id = {j.get("id"): j for j in previous}

    # 회사 순서대로 모읍니다. 끝난 순서대로 모으면 회차마다 파일의 줄 순서가
    # 바뀌어 변경 기록이 통째로 다시 쌓입니다.
    by_company = [[] for _ in companies]
    failed, blocked, carried, bodies = [], [], 0, 0
    late = {j.get("companySlug") for j in previous if j.get("staleSince") and not j.get("goneAt")}
    took = []
    for idx, (got, msg, log, secs) in collect_all(companies, workers, late):
        c = companies[idx]
        took.append((secs, c["name"]))
        if log:
            print(log.rstrip("\n"))
        keep_days = STALE_DAYS
        if msg is None and not got:
            doubt = doubt_zero(previous, c, log, today)
            if doubt:
                msg, keep_days = doubt
        if msg is not None:
            if msg.startswith(BLOCKED):
                # 상대가 방화벽으로 막은 경우입니다. 고칠 것이 없으니
                # 실패로 세지 않고 한 줄만 남깁니다. 다음 회차에도 계속
                # 시도하므로, 막은 쪽이 풀면 저절로 다시 들어옵니다.
                # [차단] 표시는 watch_collect.py 가 읽으므로 지우지 않습니다.
                print(f"  · {c['name']}: {msg}")
                blocked.append(c["name"])
            else:
                print(f"  ! {c['name']}: {msg}")
                failed.append(c["name"])
            # 못 받았다는 것은 공고가 내려갔다는 뜻이 아닙니다.
            # 지난 회차 공고를 그대로 두고 다음 회차에 다시 확인합니다.
            old = carry_over(previous, c, today, keep_days)
            by_company[idx] = old
            carried += len(old)
            continue
        # 지원할 자리가 아닌 공고를 뺍니다(채용박람회 안내, 설명회 등).
        cut = [j for j in got if dropped(j)]
        if cut:
            got = [j for j in got if not dropped(j)]
            for j in cut:
                print(f"      · 제외: {str(j.get('title') or '')[:40]}")
        # 회사 이름의 띄어쓰기를 맞춥니다. 「HL 디앤아이한라」·「HL디앤아이한라」가
        # 기업 수에 두 곳으로 세어지고 기업 페이지 이름도 갈렸습니다 (2027-01-01).
        for j in got:
            j["company"] = re.sub(r"^HL\s+(?=디앤아이)", "HL", " ".join(str(j.get("company") or "").split()))
        # 근무지 칸에 회사 이름이 들어온 것을 정리합니다.
        fixed = 0
        for j in got:
            before = str(j.get("location") or "").strip()
            after = clean_location(before, j.get("company") or c["name"])
            if before != after:
                j["location"] = after
                fixed += 1
        if fixed:
            print(f"      · 근무지 정리 {fixed}건")

        # 「무관」인데 제목에 회사가 적어 둔 신입/경력이 있으면 그것을 씁니다.
        moved = 0
        for j in got:
            got_career = career_from_title(j.get("career"), j.get("title"))
            if got_career != j.get("career"):
                j["career"] = got_career
                moved += 1
        if moved:
            print(f"      · 경력 구분을 제목에서 읽음 {moved}건")

        kept = keep_bodies(got, prev_by_id, today.isoformat())
        if kept:
            print(f"      · 본문을 못 받은 {kept}건은 지난 본문을 그대로 둡니다")
            bodies += kept

        by_company[idx] = got
        print(f"  {c['name']}: {len(got)}건")

    jobs = [j for part in by_company for j in part]
    slow = ", ".join(f"{n} {int(t)}초" for t, n in sorted(took, reverse=True)[:5])
    print(f"\n  · 오래 걸린 곳: {slow}")

    # 어댑터가 잘못 만든 중복 ID 를 여기서 한 번 더 막습니다.
    # ID 가 겹치면 사이트에서 공고 하나가 통째로 사라집니다.
    seen = set()
    for j in jobs:
        if j["id"] in seen:
            n = 2
            while f"{j['id']}-{n}" in seen:
                n += 1
            j["id"] = f"{j['id']}-{n}"
        seen.add(j["id"])

    print(f"\n총 {len(jobs)}건"
          + (f" · 실패 {len(failed)}개사 {failed}" if failed else "")
          + (f"\n  · 차단 중 {len(blocked)}개사 {blocked}"
             f"\n    상대가 막은 것이라 손쓸 것이 없습니다. 매 회차 계속"
             f" 시도하므로 풀리면 저절로 다시 들어옵니다." if blocked else "")
          + (f"\n  · 그중 {carried}건은 수집하지 못한 회사의 지난 회차 공고입니다"
             f" (최대 {STALE_DAYS}일 유지)" if carried else "")
          + (f"\n  · 본문을 못 받아 지난 본문을 둔 공고 {bodies}건" if bodies else ""))

    if dry:
        print("--dry-run 이라 파일을 쓰지 않았습니다.")
        return

    # 전부 실패하면 기존 jobs.json 을 살립니다.
    # 빈 목록으로 덮어쓰면 사이트가 통째로 비어버립니다.
    if not jobs and OUT.exists():
        raise SystemExit("수집 결과가 0건입니다. 기존 파일을 보존하고 중단합니다.")

    try:
        sums = json.loads(
            (ROOT / "src" / "data" / "summaries.json").read_text(encoding="utf-8")
        ).get("summaries") or {}
        waiting = ROOT / "src" / "data" / "summaries-old.json"      # 새 요약을 기다리는 공고의 옛 요약
        if waiting.exists():
            sums = {**(json.loads(waiting.read_text(encoding="utf-8")).get("old") or {}), **sums}
    except Exception as e:                      # 요약 파일이 없어도 수집은 계속합니다
        sums = {}
        print(f"  · 요약 파일을 못 읽어 근무지 보완을 건너뜁니다 ({e})")

    jobs = keep_recently_closed(jobs, previous, sums)

    # 보관 공고까지 합친 다음에 날짜를 찍습니다. 보관 공고도 상세 페이지가
    # 남아 구조화 데이터가 들어가므로 firstSeenAt 이 있어야 합니다.
    jobs = stamp_first_seen(jobs, previous, load_first_seen_seed(), today.isoformat())

    # 마감일 칸이 없는 채용 시스템은 본문에 적힌 마감일을 읽습니다 (2027-01-01 전체 검수).
    dated = body_deadline.fill(jobs)
    if dated:
        print(f"  · 마감일을 본문에서 읽어 채움 {len(dated)}건")

    # 고용형태(employment)는 저장하지 않습니다 (2026-11-02 대표님 지시).
    #
    # 2026-11-02 07:42 커밋이 그리팅·카카오 등 12개 어댑터에 employment 를
    # 넣었는데, 그날 15:01 예약 실행이 자가진단에서 멈췄습니다.
    #
    #   ✗ 데이터  칸이 규약과 다른 공고 3177건: ['greeting-kci-239933', …]
    #
    # check.py 의 칸 목록(REQUIRED·OPTIONAL)에 없는 칸이라 규약 위반으로
    # 잡힌 것입니다. 한 시간 반 수집한 결과를 통째로 버렸습니다.
    #
    # 같은 날 고용형태는 화면에서 빼기로 정해졌습니다. 공고가 적어 주는
    # 곳이 드물어 거의 모든 공고에 「제공정보 없음」만 찍혔기 때문입니다.
    # 아무도 읽지 않는 칸이라 저장하지 않습니다. 어댑터는 그대로 두어
    # 나중에 다시 쓰고 싶어지면 이 세 줄만 지우면 됩니다.
    for j in jobs:
        j.pop("employment", None)

    # ── 요약이 본문에서 읽은 근무지를 받아 씁니다 ──────────────
    #
    # 공고의 근무지 칸이 비어 있는데 본문에 적혀 있는 경우가 많습니다.
    # 요약 작업이 그것을 loc 에 담아 두었는데, 화면이 그 값을 그대로
    # 보여주고 있어서 근무지 규칙을 거치지 않았습니다. 그래서
    # 「의왕연구소」·「성서공장(본사)」 같은 표기가 670건 나갔고, 전체
    # 주소도 섞였습니다 (2026-11-02 최종 점검).
    #
    # 이제 같은 규칙에 통과시킨 뒤 location 에 넣습니다. 표기가 한
    # 곳에서만 정해지고, 화면은 location 하나만 봅니다. 이 단계가 없으면
    # 다음 수집에서 1,087건의 근무지가 다시 빕니다.
    from_summary = 0
    for j in jobs:
        if str(j.get("location") or "").strip() not in ("", UNSET):
            continue
        raw = (sums.get(j["id"]) or {}).get("loc")
        got = normalize_location(raw) if raw else ""
        got = "" if got == UNSET else got
        # 요약을 다시 만들면 근무지를 안 적거나 덜 자세히 적을 때가 있습니다 (2027-01-01).
        # 그때는 지난 회차의 근무지를 그대로 둡니다. 「충남 서산」이 빈칸이 되지 않게 합니다.
        last = str((prev_by_id.get(j["id"]) or {}).get("location") or "").strip()
        if last and last != UNSET and (not got or last.startswith(got + " ")):
            got = last
        if got:
            j["location"] = got
            from_summary += 1
    if from_summary:
        print(f"  · 근무지를 요약 본문에서 받아 채움 {from_summary}건")

    # 본문 껍데기 덜어내기 (2026-11-27). jobs.json 이 95MB 로 깃허브 한도
    # (100MiB)에 닿기 직전이었습니다. 글자는 그대로 두고 스크립트·base64
    # 그림·style 속성·공백만 지웁니다. 자세한 규칙은 slim_body.py 에 있습니다.
    # 보관 중인(사라진) 공고에도 똑같이 적용되어 한 번에 줄어듭니다.
    before = sum(len(j.get("description") or "") for j in jobs)
    for j in jobs:
        if j.get("description"):
            j["description"] = slim_body.slim(j["description"])
    after = sum(len(j.get("description") or "") for j in jobs)
    if before - after > 0:
        print(f"  · 본문 정리: {before/1e6:.1f}M자 → {after/1e6:.1f}M자")

    # 일부만 돌린 회차는 수집 날짜와 수집 기록을 바꾸지 않습니다. 기록에 적으면
    # 예비 실행(daily.yml)이 「이미 수집했다」고 보고 전체 수집을 건너뜁니다.
    collected = today_kst()
    if only_ats:
        jobs = untouched + jobs
        collected = json.loads(OUT.read_text(encoding="utf-8")).get("collectedAt") or collected
    OUT.write_text(json.dumps(
        {"collectedAt": collected, "jobs": jobs},
        ensure_ascii=False, indent=1), encoding="utf-8")

    if not only_ats:
        record_scan(jobs, today.isoformat())
    print(f"→ {OUT}")


if __name__ == "__main__":
    main()
