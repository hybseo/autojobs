#!/usr/bin/env python3
"""
IndexNow 알림 (2026-12-17 대표님 승인 「추천 4개 묶음」)
=====================================================================

무엇을 하나
  사이트가 새로 배포되면, 새로 생기거나 바뀐 주소를 IndexNow 로 알립니다.
  IndexNow 는 빙·네이버·얀덱스 등이 같이 쓰는 「이 주소가 바뀌었다」 알림 창구입니다.
  한 곳(api.indexnow.org)에 보내면 참여 검색엔진 전부에 나눠 줍니다
  (www.indexnow.org/faq, 2026-12-17 확인 — 네이버 searchadvisor.naver.com 포함).
  빙은 ChatGPT 검색의 바탕이기도 해서, 빙에 빨리 실리면 그쪽 유입에도 도움이 됩니다.

어떻게 하나
  1. 실제 사이트의 /sitemap.xml(구글용)과 /sitemap-naver.xml 을 받습니다.
  2. 지난번에 보낸 목록(주소 → lastmod)과 비교해 새 주소이거나 lastmod 가 바뀐 주소만 고릅니다.
     모음 페이지의 lastmod 는 수집한 날짜라, 하루 두 번 수집해도 하루 한 번만 다시 보냅니다.
  3. api.indexnow.org 로 보냅니다(한 번에 최대 10,000개).
  4. 이번 목록을 상태 파일로 남깁니다(워크플로가 Actions 캐시에 보관).

배포 기다리기
  공고 갱신 커밋이 올라간 뒤 Cloudflare 가 새로 짓는 데 몇 분 걸립니다.
  그래서 사이트맵이 지난번과 달라질 때까지 1분마다 다시 봅니다(최대 --wait 분).
  그 안에 안 바뀌면 보낼 것이 없는 것으로 보고 조용히 끝냅니다.
  처음 실행(상태 파일 없음)은 인증 키 파일이 실제 사이트에 뜰 때까지 기다렸다가 전부 한 번 보냅니다.

검색 로봇인 척하지 않습니다. 사이트맵은 평범한 요청으로 받습니다.
"""
import argparse, json, os, sys, time, urllib.request, urllib.error
import xml.etree.ElementTree as ET

HOST = 'searchjob.co.kr'
BASE = f'https://{HOST}'
KEY = '332fbc95285fdd8a9ea7deab8bef9378'   # public/<KEY>.txt 와 같아야 합니다.
KEY_URL = f'{BASE}/{KEY}.txt'
SITEMAPS = [f'{BASE}/sitemap.xml', f'{BASE}/sitemap-naver.xml']
ENDPOINT = 'https://api.indexnow.org/indexnow'
UA = 'searchjob-indexnow/1.0 (+https://searchjob.co.kr/)'
NS = '{http://www.sitemaps.org/schemas/sitemap/0.9}'
MAX_PER_POST = 10000


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Cache-Control': 'no-cache'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.status, r.read()


def read_sitemaps():
    cur = {}
    for sm in SITEMAPS:
        status, body = get(sm)
        if status != 200:
            raise RuntimeError(f'{sm} → {status}')
        root = ET.fromstring(body)
        for u in root.iter(f'{NS}url'):
            loc = (u.findtext(f'{NS}loc') or '').strip()
            mod = (u.findtext(f'{NS}lastmod') or '').strip()
            if loc.startswith(BASE + '/'):
                # 두 사이트맵에 같은 주소가 있으면 더 최근 날짜를 씁니다.
                cur[loc] = max(cur.get(loc, ''), mod)
    return cur


def key_live():
    try:
        status, body = get(KEY_URL)
        return status == 200 and body.decode('utf-8', 'replace').strip() == KEY
    except Exception:
        return False


def changed(cur, prev):
    return sorted(loc for loc, mod in cur.items() if prev.get(loc) != mod)


def post(urls):
    data = json.dumps({'host': HOST, 'key': KEY, 'keyLocation': KEY_URL, 'urlList': urls}).encode()
    req = urllib.request.Request(ENDPOINT, data=data, method='POST',
                                 headers={'Content-Type': 'application/json; charset=utf-8', 'User-Agent': UA})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, r.read()[:300].decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:300].decode('utf-8', 'replace')


def summary(lines):
    p = os.environ.get('GITHUB_STEP_SUMMARY')
    text = '\n'.join(lines) + '\n'
    print(text)
    if p:
        with open(p, 'a', encoding='utf-8') as f:
            f.write(text)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--state', default='.indexnow/state.json')
    ap.add_argument('--wait', type=int, default=30, help='배포를 기다리는 최대 분')
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()

    prev = {}
    if os.path.exists(a.state):
        with open(a.state, encoding='utf-8') as f:
            prev = json.load(f)
    first = not prev

    deadline = time.time() + a.wait * 60
    cur, todo = {}, []
    while True:
        ok_key = key_live()
        try:
            cur = read_sitemaps()
        except Exception as e:
            print(f'사이트맵을 못 받았습니다: {e}')
            cur = {}
        todo = changed(cur, prev) if cur else []
        if ok_key and cur and todo:
            break
        if time.time() > deadline:
            break
        print(f'기다리는 중 — 키 파일 {"있음" if ok_key else "아직 없음"}, 바뀐 주소 {len(todo)}개')
        time.sleep(60)

    if not ok_key:
        summary(['## IndexNow', f'키 파일({KEY_URL})이 {a.wait}분 안에 사이트에 뜨지 않아 보내지 않았습니다.'])
        return 1
    if not cur:
        summary(['## IndexNow', '사이트맵을 받지 못해 보내지 않았습니다.'])
        return 1
    if not todo:
        summary(['## IndexNow', f'바뀐 주소가 없습니다(사이트맵 {len(cur)}개). 보내지 않았습니다.'])
        return 0

    if a.dry_run:
        summary(['## IndexNow (시험)', f'보낼 주소 {len(todo)}개', *[f'- {u}' for u in todo[:20]]])
        return 0

    results = []
    for i in range(0, len(todo), MAX_PER_POST):
        part = todo[i:i + MAX_PER_POST]
        status, body = post(part)
        # 처음 며칠은 키 파일 확인이 늦어 403 SiteVerificationNotCompleted 가 올 수 있습니다
        # (2026-12-17 첫 실행). 5분 간격으로 세 번까지 다시 보냅니다.
        for _ in range(3):
            if status != 403 or 'SiteVerification' not in body:
                break
            print('키 확인이 아직 안 끝났다는 응답입니다. 5분 뒤 다시 보냅니다.')
            time.sleep(300)
            status, body = post(part)
        results.append((len(part), status, body))
    # 200·202 는 받음. 그 밖은 실패로 보고 상태를 저장하지 않아 다음에 다시 보냅니다.
    ok = all(s in (200, 202) for _, s, _ in results)
    lines = ['## IndexNow', f'{"처음 실행 — 전부" if first else "새로 생기거나 바뀐 주소"} {len(todo)}개를 보냈습니다(사이트맵 {len(cur)}개).']
    for n, s, b in results:
        lines.append(f'- {n}개 → 응답 {s} {b.strip()}')
    jobs = sum(1 for u in todo if '/job/' in u)
    lines.append(f'- 공고 상세 {jobs}개, 그 밖의 페이지 {len(todo) - jobs}개')
    summary(lines)
    if ok:
        os.makedirs(os.path.dirname(a.state) or '.', exist_ok=True)
        with open(a.state, 'w', encoding='utf-8') as f:
            json.dump(cur, f, ensure_ascii=False)
        return 0
    return 1


if __name__ == '__main__':
    sys.exit(main())
