# -*- coding: utf-8 -*-
"""
국내(서울) 리전 수집 중계 서버를 거쳐 요청을 보내는 공용 도우미.

2026-12-15 대표님 확인
-----------------------
워크데이 다수 기업(3M·발레오·GM·GSK·화이자 등)·더존ICT그룹·다우기술이
깃허브 액션(해외) 접속만 막고 있었습니다. 대표님이 직접 같은 주소를
국내 접속(휴대폰·PC)으로 열어 다섯 곳 전부 정상 응답을 확인했습니다.
헤더나 자동화 여부가 아니라 접속 위치로 거른다는 뜻입니다.

그래서 이 도우미는 헤더·User-Agent 를 하나도 바꾸지 않습니다. 각
어댑터가 지금 쓰는 그대로 넘기고, 보내는 위치만 서울 리전
(relay/api/collect.js, Vercel icn1)으로 옮깁니다.

쓰는 법
-------
    from relay_client import relay_enabled, relay_get, relay_post

    if relay_enabled():
        status, body = relay_get(url, headers)
    else:
        # 기존 urllib 코드 그대로

COLLECT_RELAY_URL 환경 변수가 없으면 relay_enabled() 가 False 라서
기존 코드 경로를 그대로 탑니다 — 이 도우미가 없던 시절과 동작이
같습니다.

허용 주소는 relay/api/collect.js 의 ALLOW_SUFFIX 에만 있습니다. 여기서
다른 주소를 넣어 불러도 그쪽이 400 으로 거절합니다 — 이 파일에는
허용 목록을 두지 않습니다(두 곳에 같은 목록을 두면 한쪽만 고치고
잊어버리기 쉽습니다).
"""
import base64
import json
import os
import urllib.error
import urllib.request

RELAY_URL = os.environ.get("COLLECT_RELAY_URL", "").strip()
RELAY_KEY = os.environ.get("COLLECT_RELAY_KEY", "").strip()


def relay_enabled():
    return bool(RELAY_URL)


def _relay_fetch(url, method, headers, body, timeout):
    payload = json.dumps({
        "url": url,
        "method": method,
        "headers": headers or {},
        "bodyBase64": base64.b64encode(body or b"").decode("ascii"),
    }).encode("utf-8")
    req = urllib.request.Request(
        RELAY_URL, data=payload, method="POST",
        headers={
            "Content-Type": "application/json",
            **({"x-collect-key": RELAY_KEY} if RELAY_KEY else {}),
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            out = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        # 여기로 오는 HTTP 오류는 대상 사이트가 아니라 중계 서버 자신이 낸
        # 것입니다(대상 사이트의 상태 코드는 200 응답 안의 status 로 옵니다).
        # 그대로 올리면 회사가 403·504 를 준 것처럼 보이고, 재시도도 타지
        # 않았습니다 (2026-12-22 코드 점검).
        try:
            why = json.loads(e.read().decode("utf-8")).get("error") or ""
        except Exception:
            why = ""
        if e.code in (400, 403, 405):      # 설정 문제라 다시 걸어도 같습니다
            raise RuntimeError(
                f"중계 서버가 거절했습니다({e.code} {why}). "
                f"{'암호(COLLECT_RELAY_KEY)' if e.code == 403 else '허용 주소(relay/api/collect.js)'}"
                "를 확인하세요.") from None
        raise urllib.error.URLError(f"중계 서버 오류 {e.code} {why}".strip()) from None

    if not out.get("ok"):
        # 중계 서버 자체가 실패(타임아웃 등). 일시적 오류로 보고
        # urllib.error.URLError 로 던져 기존 재시도 로직을 탑니다.
        raise urllib.error.URLError(out.get("error", "중계 서버 오류"))

    status = out["status"]
    body_bytes = base64.b64decode(out.get("bodyBase64", ""))
    if status >= 400:
        # 기존 어댑터들은 urllib.error.HTTPError 를 보고 즉시 포기하거나
        # (워크데이 429 등) 재시도 대상에서 뺍니다. 중계를 거쳐도 같은
        # 판단을 할 수 있어야 하므로 똑같이 HTTPError 로 던집니다.
        raise urllib.error.HTTPError(url, status, f"HTTP Error {status}", None, None)
    return status, body_bytes


def relay_get(url, headers=None, timeout=35):
    """중계 서버를 거쳐 GET 요청. (status, body_bytes) 를 돌려줍니다."""
    return _relay_fetch(url, "GET", headers, b"", timeout)


def relay_post(url, headers=None, body=b"", timeout=35):
    """중계 서버를 거쳐 POST 요청. (status, body_bytes) 를 돌려줍니다."""
    return _relay_fetch(url, "POST", headers, body, timeout)
