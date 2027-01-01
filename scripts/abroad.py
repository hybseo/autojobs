# -*- coding: utf-8 -*-
"""해외 근무 공고의 근무지 표시 (2027-01-01 대표님 지시 「해외도 담기」).

companies.json 에 "overseas": true 를 켠 회사는 해외 근무 공고도 담습니다.
어느 회사를 켜는가는 대표님이 정했습니다: 국내 기업과 미국계 네 곳(쿠팡·몰로코·
베어로보틱스·마크비전). 그 밖의 외국계는 지금처럼 한국 근무 공고만 담습니다.

도시 이름만 보고 「해외」를 알아내려면 전 세계 도시를 적어 둬야 합니다. 그런데
수집기는 이미 한국 근무인지 아닌지를 압니다. 그래서 여기서 「해외」를 붙여 주고,
loc_normalize.py 가 그것을 받아 화면의 「해외」 지역으로 묶습니다.

저장되는 근무지는 「해외」 한 낱말이라 어느 나라인지 사라집니다. 본문에도 안 적힌
공고가 많아(쿠팡 대만 등), 근무지 칸의 글자를 본문 맨 앞에 한 줄 적어 둡니다.
요약이 이것을 읽어 근무지를 씁니다. 회사가 적은 값 그대로이고 지어내지 않습니다.
"""
import html
import re

# 나라를 알 수 없는 표기. 「해외」라고 단정하지 않습니다.
VAGUE = re.compile(r"(remote|hybrid|anywhere|global|worldwide|flexible|multiple locations|원격|재택)", re.I)


def place(raw):
    """한국이 아닌 근무지 → 「해외 Taipei, Taiwan」. 비었거나 나라를 모르면 그대로 둡니다."""
    raw = re.sub(r"\s+", " ", str(raw or "")).strip()
    if not raw or VAGUE.fullmatch(raw):
        return raw
    return f"해외 {raw}"


def body(raw, desc):
    """본문 맨 앞에 근무지 한 줄을 붙입니다. 본문이 없으면 그대로 둡니다."""
    raw = re.sub(r"\s+", " ", str(raw or "")).strip()
    if not raw or not desc:
        return desc
    return f"<p>근무지: {html.escape(raw)}</p>\n{desc}"
