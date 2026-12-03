"""
사이트 전수 점검 (2026-12-01 대표님 지시 「우리 사이트 점검 한번 하자 … 전부해」)
=====================================================================

GitHub Actions 「사이트 전수 점검」(audit.yml) 이 돌립니다. 세 가지를 따로 돌릴 수 있습니다.

  python scripts/audit_site.py live    dist/ 에 있는 모든 페이지를 실제 사이트에서 열어 상태코드·응답시간
  python scripts/audit_site.py sources 공고 원문 링크(기업 공식 채용페이지) 전부를 열어 살아 있는지
  python scripts/audit_site.py screens 페이지 종류별 PC·휴대폰 화면: 자바스크립트 오류, 가로 넘침, 화면 사진

결과는 audit_out/ 에 JSON 과 사진으로 남기고, 워크플로가 내려받을 수 있게 올립니다.

원문 링크 점검은 회사 채용 사이트에 부담을 주지 않도록 같은 주소(호스트)에는 한 번에 하나씩,
요청 사이 1초를 둡니다. 서로 다른 회사는 동시에 여럿 봅니다.
"""
import asyncio, json, os, re, sys, time, collections
from urllib.parse import urlparse

OUT = 'audit_out'
BASE = 'https://searchjob.co.kr'
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 (+https://searchjob.co.kr link check)'
os.makedirs(OUT, exist_ok=True)


def dist_urls():
    urls = []
    for root, _, fs in os.walk('dist'):
        for f in fs:
            if not f.endswith('.html'):
                continue
            rel = os.path.relpath(os.path.join(root, f), 'dist').replace(os.sep, '/')
            if rel == 'index.html':
                urls.append('/')
            elif rel.endswith('/index.html'):
                urls.append('/' + rel[:-len('index.html')])
            else:
                urls.append('/' + rel)
    return sorted(urls)


async def live():
    import aiohttp
    urls = dist_urls()
    # Cloudflare 속도 제한(같은 IP 10초 60건 초과 시 차단, 2026-10-27)에 안 걸리게 초당 4건 정도로 봅니다.
    sem = asyncio.Semaphore(2)
    rows = []
    async with aiohttp.ClientSession(headers={'User-Agent': UA}) as s:
        async def one(u):
            async with sem:
                t = time.time()
                for attempt in range(2):
                    try:
                        async with s.get(BASE + u, allow_redirects=False, timeout=aiohttp.ClientTimeout(total=30)) as r:
                            await r.read()
                            rows.append({'u': u, 's': r.status, 'ms': int((time.time() - t) * 1000),
                                         'loc': r.headers.get('Location', ''), 'cache': r.headers.get('cf-cache-status', '')})
                            await asyncio.sleep(0.5)
                            return
                    except Exception as e:
                        err = type(e).__name__
                        await asyncio.sleep(2)
                rows.append({'u': u, 's': 'ERR ' + err, 'ms': int((time.time() - t) * 1000)})
        await asyncio.gather(*(one(u) for u in urls))
        # 보안 머리글·리디렉션 몇 가지
        extra = {}
        await asyncio.sleep(15)
        for u in ['/', '/jobs/', 'http://searchjob.co.kr/', 'https://www.searchjob.co.kr/jobs/', '/없는-페이지-점검/', '/sitemap.xml', '/robots.txt']:
            full = u if u.startswith('http') else BASE + u
            try:
                async with s.get(full, allow_redirects=False, timeout=aiohttp.ClientTimeout(total=30)) as r:
                    extra[u] = {'status': r.status, 'headers': {k: v for k, v in r.headers.items() if k.lower() in (
                        'location', 'strict-transport-security', 'content-security-policy', 'x-frame-options',
                        'x-content-type-options', 'referrer-policy', 'permissions-policy', 'cache-control', 'content-type')}}
            except Exception as e:
                extra[u] = {'status': 'ERR ' + type(e).__name__}
    by = collections.Counter(str(r['s']) for r in rows)
    ms = sorted(r['ms'] for r in rows)
    out = {'count': len(rows), 'byStatus': by, 'p50ms': ms[len(ms) // 2], 'p95ms': ms[int(len(ms) * .95)],
           'bad': [r for r in rows if r['s'] != 200][:300], 'slow': sorted(rows, key=lambda r: -r['ms'])[:20], 'extra': extra}
    json.dump(out, open(f'{OUT}/live.json', 'w'), ensure_ascii=False, indent=1)
    print(json.dumps({k: out[k] for k in ('count', 'byStatus', 'p50ms', 'p95ms')}, ensure_ascii=False))


async def sources():
    import aiohttp, ssl
    jobs = json.load(open('src/data/jobs.json'))
    jobs = jobs['jobs'] if isinstance(jobs, dict) else jobs
    today = time.strftime('%Y-%m-%d', time.gmtime(time.time() + 9 * 3600))
    live_jobs = [j for j in jobs if not j.get('goneAt') and (not j.get('closesAt') or j['closesAt'] >= today) and j.get('sourceUrl')]
    byhost = collections.defaultdict(list)
    for j in live_jobs:
        byhost[urlparse(j['sourceUrl']).netloc].append(j)
    ctx = ssl.create_default_context()
    ctx.options |= getattr(ssl, 'OP_LEGACY_SERVER_CONNECT', 0x4)
    rows = []
    hostsem = asyncio.Semaphore(16)
    async with aiohttp.ClientSession(headers={'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9'},
                                     connector=aiohttp.TCPConnector(ssl=ctx, limit=40)) as s:
        async def host(h, js):
            async with hostsem:
                for j in js:
                    t = time.time()
                    st, final, err = None, '', ''
                    for attempt in range(2):
                        try:
                            async with s.get(j['sourceUrl'], allow_redirects=True, timeout=aiohttp.ClientTimeout(total=25)) as r:
                                body = await r.content.read(300000)
                                st, final = r.status, str(r.url)
                                txt = body.decode('utf-8', 'replace')
                                gone = bool(re.search(r'(마감된 공고|채용이 마감|존재하지 않는 공고|삭제된 공고|공고를 찾을 수 없|This job is no longer|position has been filled|no longer accepting|job posting is closed|Page not found)', txt, re.I))
                                err = 'gone-text' if gone else ''
                                break
                        except Exception as e:
                            err = type(e).__name__
                            await asyncio.sleep(2)
                    rows.append({'id': j['id'], 'co': j['companySlug'], 'host': h, 's': st, 'err': err,
                                 'final': final if final and urlparse(final).netloc != h else '', 'ms': int((time.time() - t) * 1000)})
                    await asyncio.sleep(1)
        await asyncio.gather(*(host(h, js) for h, js in byhost.items()))
    by = collections.Counter(str(r['s']) + (' ' + r['err'] if r['err'] else '') for r in rows)
    byco = collections.defaultdict(collections.Counter)
    for r in rows:
        ok = r['s'] == 200 and not r['err']
        byco[r['co']]['ok' if ok else 'bad'] += 1
    badco = sorted([[c, v['bad'], v['ok']] for c, v in byco.items() if v['bad']], key=lambda x: -x[1])
    out = {'count': len(rows), 'hosts': len(byhost), 'byStatus': by, 'badByCompany': badco[:80],
           'samples': [r for r in rows if not (r['s'] == 200 and not r['err'])][:400]}
    json.dump(out, open(f'{OUT}/sources.json', 'w'), ensure_ascii=False, indent=1)
    print(json.dumps({k: out[k] for k in ('count', 'hosts', 'byStatus')}, ensure_ascii=False))


def screens():
    from playwright.sync_api import sync_playwright
    pages = ['/', '/jobs/', '/jobs/?q=%EB%B0%B1%EC%97%94%EB%93%9C', '/companies/', '/company/kakao/', '/industry/finance/',
             '/role/pm/', '/tech/aws/', '/my/', '/level/', '/request/', '/about/', '/scan/', '/privacy/', '/없는-페이지/']
    # 공고 상세: 글 공고·그림 공고·마감 공고 하나씩 (데이터에서 고릅니다)
    jobs = json.load(open('src/data/jobs.json'))
    jobs = jobs['jobs'] if isinstance(jobs, dict) else jobs
    pick = [j for j in jobs if not j.get('goneAt')][:1] + [j for j in jobs if j.get('multiRole') and not j.get('goneAt')][:1]
    pages += [f"/job/{j['id']}/" for j in pick]
    out = []
    with sync_playwright() as p:
        br = p.chromium.launch()
        for dev, opts in [('pc', {'viewport': {'width': 1366, 'height': 900}}),
                          ('mobile', {**p.devices['iPhone 13']})]:
            ctx = br.new_context(**opts, locale='ko-KR')
            for u in pages:
                pg = ctx.new_page()
                errs = []
                pg.on('pageerror', lambda e, errs=errs: errs.append('pageerror: ' + str(e)[:200]))
                pg.on('console', lambda m, errs=errs: m.type == 'error' and errs.append('console: ' + m.text[:200]))
                failed = []
                pg.on('requestfailed', lambda r, failed=failed: failed.append(r.url[:120]))
                t = time.time()
                try:
                    resp = pg.goto(BASE + u, wait_until='load', timeout=45000)
                    pg.wait_for_timeout(1500)
                    st = resp.status if resp else None
                    load = int((time.time() - t) * 1000)
                    over = pg.evaluate('() => document.documentElement.scrollWidth - window.innerWidth')
                    small = pg.evaluate("""() => [...document.querySelectorAll('a,button')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 24 || r.width < 24) && getComputedStyle(e).display !== 'inline'; }).length""")
                    name = re.sub(r'[^a-z0-9]+', '_', u.lower()).strip('_') or ('home' if u == '/' else 'notfound')
                    pg.screenshot(path=f'{OUT}/{dev}_{name}.png', full_page=False)
                    out.append({'dev': dev, 'u': u, 'status': st, 'loadMs': load, 'overflowPx': over, 'smallTapTargets': small,
                                'errors': errs[:8], 'failed': [f for f in failed if 'google' not in f and 'cloudflareinsights' not in f][:8]})
                except Exception as e:
                    out.append({'dev': dev, 'u': u, 'error': f'{type(e).__name__}: {str(e)[:200]}'})
                pg.close()
            ctx.close()
        br.close()
    json.dump(out, open(f'{OUT}/screens.json', 'w'), ensure_ascii=False, indent=1)
    for r in out:
        print(r['dev'], r['u'], r.get('status'), r.get('loadMs'), 'over', r.get('overflowPx'), 'err', len(r.get('errors', [])), r.get('error', ''))


GONE_RE = re.compile(r'(마감된 공고|채용이 마감|모집이 마감|존재하지 않는 공고|삭제된 공고|공고를 찾을 수 없|종료된 공고|This job is no longer|position has been filled|no longer accepting|job posting is closed|Page not found|페이지를 찾을 수 없)', re.I)
BLOCK_RE = re.compile(r'(Access Denied|Just a moment|Attention Required|보안 확인|자동화된 접근|비정상적인 접근|captcha)', re.I)


def browser():
    """실제 브라우저로 회사마다 공고 2건(가장 오래된 것·가장 새 것)을 열어 봅니다.
    sources(빠른 점검)는 데이터센터 주소라 회사 보안장치(403)에 많이 막혀서, 사람처럼 하나씩 천천히 다시 봅니다.
    화면에 실제로 보이는 글자만 보고 '마감' 문구를 찾습니다."""
    from playwright.sync_api import sync_playwright
    jobs = json.load(open('src/data/jobs.json'))
    jobs = jobs['jobs'] if isinstance(jobs, dict) else jobs
    today = time.strftime('%Y-%m-%d', time.gmtime(time.time() + 9 * 3600))
    live_jobs = [j for j in jobs if not j.get('goneAt') and (not j.get('closesAt') or j['closesAt'] >= today) and j.get('sourceUrl')]
    byco = collections.defaultdict(list)
    for j in live_jobs:
        byco[j['companySlug']].append(j)
    picks = []
    for co, js in sorted(byco.items()):
        js = sorted(js, key=lambda j: j.get('firstSeenAt') or j.get('postedAt') or '')
        picks += [js[0]] + ([js[-1]] if len(js) > 1 else [])
    out = []
    last_host_at = {}
    with sync_playwright() as p:
        br = p.chromium.launch()
        ctx = br.new_context(locale='ko-KR', viewport={'width': 1366, 'height': 900},
                             user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')
        pg = ctx.new_page()
        for i, j in enumerate(picks):
            h = urlparse(j['sourceUrl']).netloc
            wait = 3 - (time.time() - last_host_at.get(h, 0))
            if wait > 0:
                time.sleep(wait)
            last_host_at[h] = time.time()
            row = {'id': j['id'], 'co': j['companySlug'], 'host': h, 'first': j.get('firstSeenAt', '')}
            try:
                resp = pg.goto(j['sourceUrl'], wait_until='domcontentloaded', timeout=30000)
                pg.wait_for_timeout(2500)
                txt = pg.evaluate('() => document.body ? document.body.innerText : ""')[:20000]
                row['s'] = resp.status if resp else None
                row['final'] = pg.url if urlparse(pg.url).netloc != h else ''
                m = GONE_RE.search(txt)
                b = BLOCK_RE.search(txt)
                row['gone'] = m.group(0) if m else ''
                row['blocked'] = b.group(0) if b else ''
                row['len'] = len(txt.strip())
                row['hasTitle'] = (j.get('title') or '')[:12] in txt
            except Exception as e:
                row['err'] = f'{type(e).__name__}: {str(e)[:120]}'
            out.append(row)
            if i % 50 == 0:
                print(i, len(picks), flush=True)
        br.close()
    def kind(r):
        if r.get('err'): return '열기 실패'
        if r.get('blocked') or r.get('s') in (401, 403, 429): return '보안장치에 막힘'
        if r.get('s') and r['s'] >= 400: return f"오류 {r['s']}"
        if r.get('gone'): return '마감 문구'
        if r.get('len', 0) < 80: return '빈 화면'
        return '정상' if r.get('hasTitle') else '열림(제목 못 찾음)'
    for r in out:
        r['kind'] = kind(r)
    by = collections.Counter(r['kind'] for r in out)
    res = {'companies': len(byco), 'checked': len(out), 'byKind': by,
           'problems': [r for r in out if r['kind'] not in ('정상', '열림(제목 못 찾음)')],
           'noTitle': [r for r in out if r['kind'] == '열림(제목 못 찾음)'][:200]}
    json.dump(res, open(f'{OUT}/browser.json', 'w'), ensure_ascii=False, indent=1)
    print(json.dumps({'companies': res['companies'], 'checked': res['checked'], 'byKind': by}, ensure_ascii=False))


def funnel():
    """회원가입 길이 실제로 열려 있는지 사람처럼 눌러 봅니다 (2026-12-03 「며칠째 가입이 없다」 점검).
    로그인 화면 → 카카오·네이버·구글 버튼 → 각 회사 로그인 화면까지 가는지,
    공고 화면의 「알림 받기」 → 로그인 화면으로 가는지, 그 사이 자바스크립트 오류가 없는지 봅니다.
    실제 로그인(아이디·비밀번호 입력)은 하지 않습니다."""
    from playwright.sync_api import sync_playwright
    jobs = json.load(open('src/data/jobs.json'))
    jobs = jobs['jobs'] if isinstance(jobs, dict) else jobs
    today = time.strftime('%Y-%m-%d', time.gmtime(time.time() + 9 * 3600))
    live = [j for j in jobs if not j.get('goneAt') and (not j.get('closesAt') or j['closesAt'] >= today)]
    job = next((j for j in live if j['companySlug'] == 'hmc'), live[0])
    out = []
    with sync_playwright() as p:
        br = p.chromium.launch()
        for dev, opts in [('PC', {'viewport': {'width': 1366, 'height': 900}}), ('휴대폰', {**p.devices['iPhone 13']})]:
            ctx = br.new_context(**opts, locale='ko-KR')
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e, errs=errs: errs.append(str(e)[:200]))
            pg.on('console', lambda m, errs=errs: m.type == 'error' and errs.append('console: ' + m.text[:200]))
            r = pg.goto(BASE + '/my/', wait_until='load', timeout=45000); pg.wait_for_timeout(2500)
            links = pg.eval_on_selector_all('a.mem-prov', 'els => els.map(e => [e.textContent.trim(), e.getAttribute("href")])')
            out.append(f'[{dev}] /my/ {r.status} 로그인 버튼 {len(links)}개 {links} 오류 {errs[:3]}')
            for name, href in links:
                q = ctx.new_page(); t = time.time()
                try:
                    q.goto(BASE + href, wait_until='domcontentloaded', timeout=30000); q.wait_for_timeout(1500)
                    out.append(f'[{dev}]   {name} → {urlparse(q.url).netloc}{urlparse(q.url).path} · 제목 「{q.title()[:40]}」 · {time.time() - t:.1f}초')
                except Exception as e:
                    out.append(f'[{dev}]   {name} → 실패 {type(e).__name__}: {str(e)[:120]} · 지금 주소 {q.url[:120]}')
                q.close()
            errs.clear()
            pg.goto(BASE + f"/job/{job['id']}/", wait_until='load', timeout=45000); pg.wait_for_timeout(2500)
            cta = pg.query_selector('.mem-cta-b'); star = pg.query_selector('.mem-bar .mem-btn, .mbar .mstar')
            out.append(f"[{dev}] 공고 {job['id']} · 알림 받기 버튼 {'있음 「' + cta.inner_text().strip() + '」' if cta else '없음'} · 찜 버튼 {'있음' if star else '없음'} · 오류 {errs[:3]}")
            if cta:
                try:
                    cta.click(); pg.wait_for_timeout(3000)
                    n = len(pg.query_selector_all('a.mem-prov'))
                    out.append(f'[{dev}]   알림 받기 누름 → {pg.url.replace(BASE, "")[:90]} · 로그인 버튼 {n}개 · 오류 {errs[:3]}')
                except Exception as e:
                    out.append(f'[{dev}]   알림 받기 누름 실패 {type(e).__name__}: {str(e)[:120]}')
            ctx.close()
        br.close()
    open(f'{OUT}/funnel.txt', 'w').write('\n'.join(out))
    print('\n'.join(out))


if __name__ == '__main__':
    mode = sys.argv[1]
    if mode == 'live':
        asyncio.run(live())
    elif mode == 'sources':
        asyncio.run(sources())
    elif mode == 'screens':
        screens()
    elif mode == 'browser':
        browser()
    elif mode == 'funnel':
        funnel()
