# -*- coding: utf-8 -*-
"""
어댑터 공용 요청 도우미 (2026-12-22 코드 점검).

왜 만들었나
-----------
어댑터 대부분이 HTTP 오류를 받으면 종류를 가리지 않고 바로 포기했습니다.
400·404 는 다시 걸어도 같으니 맞는 판단이지만, 502·503·504 는 상대 서버가
잠깐 숨이 찬 것이라 몇 초 뒤면 대개 풀립니다. 그 한 번 때문에 회사 하나가
회차째 빠졌습니다(쿠쿠가 하루걸러 실패한 것이 이것이었습니다).
재시도가 아예 없는 어댑터도 있었습니다(워크데이·그린하우스·네이버·LG 등).

무엇을 하나
-----------
    net.urlopen(req, timeout=25)              502·503·504 만 다시 시도
    net.urlopen(req, timeout=25, conn=True)   시간 초과·연결 끊김도 다시 시도
    net.call(함수, conn=True)                 urlopen 이 아닌 요청(서울 중계 등)

urllib.request.urlopen 자리에 그대로 바꿔 넣습니다. 그 밖의 오류는 예전과
똑같이 그대로 올라갑니다. conn=True 는 스스로 재시도하지 않는 자리에만 씁니다.
이미 재시도하는 자리에 쓰면 시도 횟수가 곱해집니다.

회사 하나에 쓸 수 있는 재시도 횟수를 BUDGET 으로 묶었습니다. 사이트가 통째로
죽었을 때 공고 수백 건마다 재시도하면 상대를 계속 두드리는 셈이고, 회사별
시간 상한(fetch_jobs.py COMPANY_TIME_LIMIT)에도 걸리기 때문입니다.
횟수는 fetch_jobs.py 가 회사를 시작할 때마다 reset() 으로 되돌립니다.
"""
import time
import urllib.error
import urllib.request

TRANSIENT = (502, 503, 504)
WAITS = (2, 5)      # 두 번까지 다시 시도. 앞의 숫자부터 몇 초 쉽니다.
BUDGET = 10         # 회사 하나에 쓰는 재시도 횟수

_left = BUDGET


def reset():
    global _left
    _left = BUDGET


def call(fn, conn=False):
    """fn() 을 부르고, 잠깐의 오류면 쉬었다 다시 부릅니다."""
    global _left
    for wait in (*WAITS, None):
        try:
            return fn()
        except urllib.error.HTTPError as e:      # URLError 의 한 종류라 먼저 봅니다
            if e.code not in TRANSIENT or wait is None or _left <= 0:
                raise
        except OSError:                          # URLError·시간 초과·연결 끊김
            if not conn or wait is None or _left <= 0:
                raise
        _left -= 1
        time.sleep(wait)


def urlopen(req, timeout=25, conn=False, **kw):
    return call(lambda: urllib.request.urlopen(req, timeout=timeout, **kw), conn)
