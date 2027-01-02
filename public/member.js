/*
 * 서치잡 회원 기능 — 브라우저 쪽 (모든 페이지에서 불러옴)
 * =====================================================================
 * 하는 일
 *   1) 머리줄의 「로그인」을 로그인한 사람에게는 「마이페이지」로 바꿈
 *   2) 기업 페이지에 「팔로우」, 공고 페이지에 「찜」, 공고 목록에 「이 검색 알림」 단추를 붙임
 *   3) /my/ 페이지(마이페이지) 전체를 그림
 *
 * 로그인하지 않은 방문자는 서버에 아무 요청도 보내지 않습니다(무료 한도 보호).
 * 로그인하면 이 브라우저에 sj_member=1 표시를 남기고, 그 표시가 있을 때만
 * /api/me 를 부릅니다. 단추를 눌렀을 때 로그인이 안 되어 있으면 /my/ 로 보냅니다.
 *
 * 화면 글자는 모두 textContent 로 넣습니다(회원이 저장한 제목이 코드로 실행되는 것을 막음).
 */
(function () {
  'use strict';

  var path = location.pathname;
  var FLAG = 'sj_member';
  var state = null; // /api/me 응답

  function flagged() { try { return localStorage.getItem(FLAG) === '1'; } catch (e) { return false; } }
  function setFlag(on) { try { if (on) localStorage.setItem(FLAG, '1'); else localStorage.removeItem(FLAG); } catch (e) { /* 무시 */ } }

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') n.className = attrs[k]; else n.setAttribute(k, attrs[k]);
    });
    if (text != null) n.textContent = text;
    return n;
  }

  /* 구글 애널리틱스 이벤트 (2026-11-09).
     누가 했는지는 보내지 않습니다. 무엇을 했는지만 셉니다. 개인을 알아볼 수
     있는 값(회원번호·별명·검색어·공고 제목)은 넣지 않고, 기업 slug·종류처럼
     공개된 값만 넣습니다. gtag 가 없으면(차단 등) 조용히 넘어갑니다. */
  function track(name, params) {
    try { if (typeof window.gtag === 'function') window.gtag('event', name, Object.assign({ transport_type: 'beacon' }, params || {})); } catch (e) { /* 무시 */ }
  }
  function trackApi(url, body, r) {
    if (!r || !r.ok || !body) return;
    if (url === '/api/follow' && body.on) track('follow_company', { company: String(body.slug || '') });
    else if (url === '/api/bookmark' && body.on) track('bookmark_job');
    else if (url === '/api/search' && body.on) track('save_search');
    else if (url === '/api/keyword' && body.on) track('add_keyword', { kind: String(body.kind || '') });
    else if (url === '/api/consent') track('sign_up');
  }

  function api(url, body) {
    var opt = body === undefined
      ? { credentials: 'same-origin' }
      : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    return fetch(url, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        var res = { ok: r.ok, status: r.status, data: j };
        trackApi(url, body, res);
        return res;
      });
    });
  }

  function toast(msg) {
    var t = el('div', { class: 'mem-toast', role: 'status' }, msg);
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('on'); }, 10);
    setTimeout(function () { t.classList.remove('on'); setTimeout(function () { t.remove(); }, 300); }, 2600);
  }

  function toLogin() { location.href = '/my/?next=' + encodeURIComponent(location.pathname + location.search); }

  /* 로그인 후 하려던 일 이어서 하기 (2026-11-25)
     로그인 안 한 사람이 「팔로우」「찜」을 누르면 무엇을 하려던 것인지 이 탭에 적어 두고 로그인으로 보냅니다.
     로그인을 마치고 같은 페이지로 돌아오면 그 일을 자동으로 마칩니다(다시 누를 필요 없음). 30분 지나면 버립니다. */
  var PEND = 'sj_pending';
  function setPending(o) { try { o.path = path; o.at = Date.now(); sessionStorage.setItem(PEND, JSON.stringify(o)); } catch (e) { /* 무시 */ } }
  function takePending() {
    try {
      var o = JSON.parse(sessionStorage.getItem(PEND) || 'null');
      if (!o) return null;
      if (o.path !== path || Date.now() - o.at > 30 * 60 * 1000) { if (o.path === path) sessionStorage.removeItem(PEND); return null; }
      sessionStorage.removeItem(PEND);
      return o;
    } catch (e) { return null; }
  }
  var pending = takePending();

  /* 방금 로그인하고 돌아왔는가 (2026-12-16 점검).
     전에는 「찜·팔로우」를 누르지 않고 로그인한 사람은 돌아와도 머리줄이 「로그인」 그대로였고,
     공고 목록의 「이 검색 알림 받기」를 누르면 로그인 화면으로 또 보냈습니다.
     로그인을 마친 서버가 sj_in=1 (표시용, 5분) 을 남깁니다. 읽으면 바로 지웁니다. */
  (function () {
    if (!/(?:^|;\s*)sj_in=1/.test(document.cookie || '')) return;
    document.cookie = 'sj_in=; Max-Age=0; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
    setFlag(true); // 아래 loadMe 가 서버에 다시 확인합니다. 로그인이 아니면 바로 지웁니다.
  })();

  var meP = null;
  function loadMe() {
    if (meP) return meP; // 한 페이지에서 여러 곳이 불러도 서버에는 한 번만 묻습니다.
    meP = api('/api/me').then(function (r) {
      state = r.ok ? r.data : null;
      /* 서버가 정상으로 답했을 때만 로그인 표시를 고칩니다. 잠깐의 서버 오류(500·503)로
         로그인한 사람의 표시를 지우면 로그아웃된 것처럼 보였습니다 (2026-12-16 점검). */
      if (r.ok) setFlag(!!(state && state.user));
      headerLink();
      return state;
    }).catch(function () { meP = null; return null; });
    return meP;
  }

  /* 로그인했고 약관 동의까지 마친 회원인가. 동의 전에는 알림·찜이 거절되므로 자동 실행하지 않고
     동의 화면으로 보냅니다(하려던 일은 다시 적어 둡니다). */
  function ready(st) { return !!(st && st.user && st.user.consented); }
  function needConsent(st, pd) {
    if (!(st && st.user && !st.user.consented && pd)) return false;
    setPending(pd);
    location.href = '/my/?next=' + encodeURIComponent(location.pathname + location.search);
    return true;
  }

  /* ── 머리줄 로그인 링크 ── */
  function headerLink() {
    var a = document.getElementById('login-link');
    if (a && flagged()) { a.textContent = '마이페이지'; a.classList.add('in'); }

  }

  /* ── 기업 페이지: 새 공고 알림 받기 ──
     2026-12-03 시안. 전에는 제목 밑에 「＋ 팔로우」 버튼 하나뿐이라 무엇을 해 주는 버튼인지
     알 수 없었습니다(24일간 5번 눌림, 실제 이용 1명). 공고 상세와 같은 안내 상자로 바꿉니다. */
  function companyButton() {
    var m = path.match(/^\/company\/([^/]+)\/?$/);
    if (!m) return;
    var slug = decodeURIComponent(m[1]);
    var h1 = document.querySelector('main h1');
    if (!h1) return;
    var coName = (h1.textContent || '').trim();
    var c = ctaBox({
      title: coName + ' 새 공고 알림 받기',
      name: coName,
      desc: '이 회사 공식 채용페이지에 새 공고가 올라오면 알려 드립니다.',
      descOn: '새 공고가 올라오면 알려 드립니다. 누르면 알림을 끕니다.',
      doneToast: coName + ' 새 공고가 올라오면 알려 드립니다.',
      offToast: coName + ' 알림을 껐습니다.',
      after: h1,
      send: function (on) { return api('/api/follow', { slug: slug, name: coName, on: on }); },
      onClick: function () { track('cta_follow_click', { company: slug, member: flagged() ? 'yes' : 'no' }); },
      pending: { t: 'follow', slug: slug },
    });
    if (flagged() || pending) loadMe().then(function (st) {
      if (st && st.follows) c.set(st.follows.some(function (x) { return x.slug === slug; }));
      if (pending && pending.t === 'follow' && pending.slug === slug && !needConsent(st, pending) && ready(st) && !c.on()) { pending = null; c.click(); }
    });
  }

  /* ── 산업·직무·기술 페이지: 이 조건 새 공고 알림 받기 ──
     2026-12-03 시안. 방문의 17%가 이 세 종류로 들어오는데 8,000픽셀 길이의 화면에
     가입을 권하는 말이 한 줄도 없었습니다. 「내 키워드」(최대 3개)로 저장합니다.
     어떤 키워드인지는 화면(views.js)이 h1 에 data-kw-* 로 적어 둡니다. */
  function scopeCta() {
    if (!/^\/(industry|role|tech)\/[^/]+\/?$/.test(path)) return;
    var h1 = document.querySelector('main h1[data-kw-kind]');
    if (!h1) return;
    var kind = h1.getAttribute('data-kw-kind');
    var value = h1.getAttribute('data-kw-value');
    var label = h1.getAttribute('data-kw-label') || value;
    if (!kind || !value) return;
    var c = ctaBox({
      title: value + ' 새 공고 알림 받기',
      name: value,
      desc: label + ' 새 공고가 올라오면 알려 드립니다.',
      descOn: '받는 중입니다. 누르면 알림을 끕니다. (마이페이지 「내 키워드」)',
      doneToast: value + ' 새 공고가 올라오면 알려 드립니다.',
      offToast: value + ' 알림을 껐습니다.',
      after: document.querySelector('main .statrow') || h1,
      send: function (on) { return api('/api/keyword', { kind: kind, value: value, on: on }); },
      onClick: function () { track('cta_kw_click', { kind: kind, member: flagged() ? 'yes' : 'no' }); },
      pending: { t: 'kw', kind: kind, value: value },
    });
    if (flagged() || pending) loadMe().then(function (st) {
      if (st && st.keywords) c.set(st.keywords.some(function (k) { return k.kind === kind && k.value === value; }));
      if (pending && pending.t === 'kw' && pending.kind === kind && pending.value === value && !needConsent(st, pending) && ready(st) && !c.on()) { pending = null; c.click(); }
    });
  }

  /* 「○○ 새 공고 알림 받기」 상자 한 벌. 공고 상세·기업·산업·직무·기술이 같이 씁니다. */
  function ctaBox(o) {
    var mob = window.matchMedia && window.matchMedia('(max-width:1039px)').matches;
    var on = false;
    var box = el('div', { class: 'mem-cta' + (mob ? ' mem-cta-m' : '') });
    var t = el('p', { class: 'mem-cta-t' }, o.title);
    var d = el('p', { class: 'mem-cta-d' }, '');
    var b = el('button', { type: 'button', class: 'mem-btn mem-cta-b' }, '');
    box.appendChild(t); box.appendChild(d); box.appendChild(b);
    if (o.after) o.after.insertAdjacentElement('afterend', box);
    function paint() {
      b.textContent = mob
        ? (on ? '✓ 받는 중' : '＋ 알림 받기')
        : (on ? '✓ ' + o.name + ' 새 공고 알림 받는 중' : '＋ ' + o.name + ' 새 공고 알림 받기');
      b.classList.toggle('on', on);
      d.textContent = on ? onText(o.descOn) : o.desc + (flagged() ? '' : mob ? ' 간편로그인 10초' : ' SNS 간편로그인 10초 · 이메일·전화번호는 받지 않습니다.');
    }
    paint();
    document.addEventListener('sj-push', paint);
    function go() {
      o.send(!on).then(function (r) {
        if (r.status === 401) return toLogin();
        if (!r.ok) return toast((r.data && r.data.error) || '저장하지 못했습니다.');
        on = !on; paint();
        if (on) savedToast(o.doneToast, '저장했습니다.'); else toast(o.offToast);
      });
    }
    b.addEventListener('click', function () {
      if (o.onClick) o.onClick();
      if (!flagged()) { setPending(o.pending); return toLogin(); }
      if (!on) nudgePush();
      go();
    });
    return { set: function (v) { on = !!v; paint(); }, on: function () { return on; }, click: function () { b.click(); } };
  }

  /* ── 공고 페이지: 찜 ── */
  function jobButton() {
    var m = path.match(/^\/job\/([^/]+)\/?$/);
    if (!m) return;
    var id = decodeURIComponent(m[1]);
    var h1 = document.querySelector('main h1');
    if (!h1) return;
    var title = (h1.textContent || '').trim();
    var co = document.querySelector('main a[href^="/company/"]');
    var company = co ? (co.textContent || '').trim() : '';
    var b = el('button', { type: 'button', class: 'mem-btn' }, '♡ 찜');
    var wrap = el('div', { class: 'mem-bar' });
    wrap.appendChild(b);
    h1.insertAdjacentElement('afterend', wrap);
    var on = false;
    // 마감일이 있는 공고만 마감 전에 알립니다(scripts/notify_delta.mjs closing). 상시 공고에는 그렇게 말하지 않습니다 (2027-01-02).
    var dated = h1.hasAttribute('data-closes');
    // 폰: 아래 고정 줄의 ♡ 도 같은 찜 버튼입니다 (2026-12-02 시안).
    var mstar = document.querySelector('.mbar .mstar');
    if (mstar) mstar.addEventListener('click', function () { b.click(); });
    function paint() {
      b.textContent = on ? '♥ 찜한 공고' : '♡ 찜'; b.classList.toggle('on', on);
      if (mstar) { mstar.textContent = on ? '♥' : '♡'; mstar.classList.toggle('on', on); }
    }
    var cta = followCta(co);
    if (flagged() || pending) loadMe().then(function (s) {
      if (s && s.bookmarks) { on = s.bookmarks.some(function (x) { return x.id === id; }); paint(); }
      if (cta) cta.sync(s);
      if (pending && !needConsent(s, pending) && ready(s)) {
        var pd = pending; pending = null;
        if (pd.t === 'bookmark' && pd.id === id && !on) b.click();
        else if (pd.t === 'follow' && cta) cta.auto(pd.slug);
      }
    });
    b.addEventListener('click', function () {
      if (!flagged()) { setPending({ t: 'bookmark', id: id }); return toLogin(); }
      if (!on && dated) nudgePush();
      api('/api/bookmark', { id: id, title: title, company: company, on: !on }).then(function (r) {
        if (r.status === 401) return toLogin();
        if (!r.ok) return toast((r.data && r.data.error) || '저장하지 못했습니다.');
        on = !on; paint();
        if (!on) toast('찜을 해제했습니다.');
        else if (dated) savedToast('찜했습니다. 마감이 가까워지면 알려 드립니다.', '찜했습니다.');
        else toast('찜했습니다. 마감일이 없는 공고라 마감 알림은 없고, 마이페이지에서 다시 볼 수 있습니다.');
      });
    });
  }

  /* ── 공고 페이지: 「○○ 새 공고 알림 받기」 (2026-11-25) ──
     ChatGPT 등으로 공고 하나만 보러 온 사람에게 가입할 이유를 보여 줍니다. 「지원하기」 아래에 둡니다.
     누르면 그 기업을 팔로우합니다(기업 페이지의 「팔로우」와 같은 기능). 로그인 전이면 로그인 후 자동으로 마칩니다. */
  function followCta(coLink) {
    if (!coLink) return null;
    var mm = (coLink.getAttribute('href') || '').match(/^\/company\/([^/?#]+)/);
    if (!mm) return null;
    var slug = decodeURIComponent(mm[1]);
    var name = (coLink.textContent || '').trim();
    if (!name) return null;
    var box = el('div', { class: 'mem-cta' });
    var t = el('p', { class: 'mem-cta-t' }, name + ' 새 공고 알림 받기');
    var mobQ = window.matchMedia && window.matchMedia('(max-width:1039px)').matches;
    function desc(isOn) {
      if (isOn) return onText('새 공고가 올라오면 알려 드립니다. 누르면 알림을 끕니다.');
      return mobQ ? '새 공고가 올라오면 바로 알려 드립니다' + (flagged() ? '' : ' · 간편로그인 10초')
        : '이 회사 공식 채용페이지에 새 공고가 올라오면 알려 드립니다.' + (flagged() ? '' : ' · SNS 간편로그인 10초');
    }
    var d = el('p', { class: 'mem-cta-d' }, desc(false));
    var mob = window.matchMedia && window.matchMedia('(max-width:1039px)').matches;
    function label() { return mob ? (on ? '✓ 받는 중' : '＋ 알림 받기') : (on ? '✓ ' + name + ' 새 공고 알림 받는 중' : '＋ ' + name + ' 새 공고 알림 받기'); }
    var on = false;
    var b = el('button', { type: 'button', class: 'mem-btn mem-cta-b' }, label());
    box.appendChild(t); box.appendChild(d); box.appendChild(b);
    // 폰: 주요 업무보다 먼저 나와 본문을 밀어내므로, 본문이 끝난 자리(「비슷한 공고」 바로 위)로
    // 내렸습니다 (2026-12-26 대표님 승인. 12-02 시안에서는 한 줄 요약 바로 밑이었음).
    var sim = document.querySelector('main .sim');
    var anchor = mob ? (document.querySelector('main .fromsrc') || document.querySelector('main .jhead'))
      : document.querySelector('main .rail .dbox');
    if (mob) box.classList.add('mem-cta-m');
    if (mob && !document.querySelector('main .fromsrc') && sim) sim.insertAdjacentElement('beforebegin', box);
    else if (anchor) anchor.insertAdjacentElement('afterend', box);
    else { var h = document.querySelector('main h1'); if (!h) return null; h.insertAdjacentElement('afterend', box); }
    function paint() {
      b.textContent = label();
      b.classList.toggle('on', on);
      d.textContent = desc(on);
    }
    document.addEventListener('sj-push', paint);
    function go(auto) {
      api('/api/follow', { slug: slug, name: name, on: !on }).then(function (r) {
        if (r.status === 401) return toLogin();
        if (!r.ok) return toast((r.data && r.data.error) || '저장하지 못했습니다.');
        on = !on; paint();
        if (auto) track('cta_follow_done', { company: slug, after_login: true });
        if (on) savedToast(name + ' 새 공고가 올라오면 알려 드립니다.', '저장했습니다.'); else toast(name + ' 알림을 껐습니다.');
      });
    }
    b.addEventListener('click', function () {
      track('cta_follow_click', { company: slug, member: flagged() ? 'yes' : 'no' });
      if (!flagged()) { setPending({ t: 'follow', slug: slug }); return toLogin(); }
      if (!on) nudgePush();
      go(false);
    });
    return {
      sync: function (s) { if (s && s.follows) { on = s.follows.some(function (x) { return x.slug === slug; }); paint(); } },
      auto: function (sl) { if (sl === slug && !on) go(true); },
    };
  }

  /* ── 공고 목록: 이 검색 알림 ── */
  function searchButton() {
    if (!/^\/jobs\/?$/.test(path)) return;
    var app = document.getElementById('app');
    if (!app) return;
    var wrap = el('div', { class: 'mem-bar mem-search', hidden: '' });
    var b = el('button', { type: 'button', class: 'mem-btn' }, '🔔 이 검색 알림 받기');
    var hint = el('span', { class: 'mem-hint' }, '');
    var link = el('a', { class: 'mem-btn', href: '/my/#kw', hidden: '' }, '🔔 내 키워드로 새 공고 알림 받기');
    wrap.appendChild(b); wrap.appendChild(link); wrap.appendChild(hint);
    var saved = [];
    var wide = window.matchMedia ? window.matchMedia('(min-width:960px)') : { matches: false };
    function cur() {
      var p = new URLSearchParams(location.search);
      /* 검색 알림은 산업을 하나만 저장할 수 있습니다. 여럿 고르면(쉼표) 검색어만 반영합니다 (2026-12-27 조건 검색). */
      var ind = p.get('ind') || '';
      return { q: (p.get('q') || '').trim(), ind: ind.indexOf(',') < 0 ? ind : '' };
    }
    /* PC: 제목 줄 오른쪽 칸(#mem-slot)에 붙입니다. 글이 다시 그려질 때마다 칸이 새로 생기므로 그때마다 옮깁니다.
       모바일: 검색 결과 건수 아래 칸(#mem-slot-m) (2026-12-27 — 전에는 결과보다 위에, 왼쪽 여백 없이 붙었습니다). */
    function place() {
      var slot = document.getElementById(wide.matches ? 'mem-slot' : 'mem-slot-m');
      if (slot) { if (wrap.parentNode !== slot) slot.appendChild(wrap); }
      else if (wrap.parentNode !== app.parentNode || wrap.nextSibling !== app) app.parentNode.insertBefore(wrap, app);
    }
    function paint() {
      place();
      var c = cur();
      var empty = !c.q && !c.ind;
      /* 2026-12-03 시안: 검색어가 없으면 PC 는 빈 「이 검색 알림 받기」가, 폰은 아무것도 없었습니다.
         양쪽 모두 「내 키워드로 알림 받기」 한 줄을 보여 줍니다. */
      if (empty) {
        wrap.hidden = false;
        b.hidden = true; link.hidden = false; hint.textContent = '';
        return;
      }
      b.hidden = false; link.hidden = true;
      wrap.hidden = false;
      var on = !empty && saved.some(function (s) { return s.q === c.q && s.ind === c.ind; });
      b.textContent = on ? '🔔 알림 받는 중 ✓ (누르면 해제)' : '🔔 이 검색 알림 받기';
      b.classList.toggle('on', on);
      b.classList.toggle('off', empty);
      hint.textContent = empty
        ? '검색어를 입력하거나 산업을 고르면 켤 수 있습니다.'
        : '검색어「' + [c.q, c.ind].filter(Boolean).join(' · ') + '」에 맞는 새 공고를 알려 드립니다. (검색어와 산업 한 개만 반영)';
      b.dataset.on = on ? '1' : '';
    }
    if (flagged() || pending) loadMe().then(function (s) {
      if (s && s.searches) { saved = s.searches; }
      paint();
      var c0 = cur();
      if (pending && pending.t === 'search' && pending.q === c0.q && pending.ind === c0.ind && !needConsent(s, pending) && ready(s)) {
        pending = null;
        if (b.dataset.on !== '1') b.click();
      }
    });
    var tm = null;
    function later() { clearTimeout(tm); tm = setTimeout(paint, 350); }
    new MutationObserver(function () { place(); later(); }).observe(app, { childList: true });
    document.addEventListener('input', later);
    if (wide.addEventListener) wide.addEventListener('change', paint);
    paint();
    b.addEventListener('click', function () {
      var c = cur();
      if (!c.q && !c.ind) return toast('먼저 위 검색창에 검색어를 입력하거나 산업을 골라 주세요.');
      if (!flagged()) { setPending({ t: 'search', q: c.q, ind: c.ind }); return toLogin(); }
      var on = b.dataset.on === '1';
      if (!on) nudgePush();
      api('/api/search', { q: c.q, ind: c.ind, on: !on }).then(function (r) {
        if (r.status === 401) return toLogin();
        if (!r.ok) return toast((r.data && r.data.error) || '저장하지 못했습니다.');
        if (on) saved = saved.filter(function (s) { return !(s.q === c.q && s.ind === c.ind); });
        else saved.push({ q: c.q, ind: c.ind });
        paint();
        if (on) toast('검색 알림을 해제했습니다.'); else savedToast('저장했습니다. 맞는 새 공고가 올라오면 알려 드립니다.', '저장했습니다.');
      });
    });
  }

  /* ── 웹푸시 ── */
  function urlB64ToUint8(s) {
    var p = (s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    var raw = atob(p); var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
    return out;
  }
  function pushSupported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }

  function enablePush(vapid) {
    if (!pushSupported()) return Promise.reject(new Error('unsupported'));
    return Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') throw new Error('denied');
      return navigator.serviceWorker.register('/sw.js');
    }).then(function () { return navigator.serviceWorker.ready; }).then(function (reg) {
      return reg.pushManager.getSubscription().then(function (sub) {
        return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(vapid) });
      });
    }).then(function (sub) {
      var j = sub.toJSON();
      return api('/api/push/subscribe', { endpoint: j.endpoint, keys: j.keys }).then(function (r) { if (r && r.ok) track('enable_push'); return r; });
    });
  }
  function disablePush() {
    if (!pushSupported()) return Promise.resolve();
    return navigator.serviceWorker.getRegistration('/sw.js').then(function (reg) {
      if (!reg) return null;
      return reg.pushManager.getSubscription().then(function (sub) {
        if (!sub) return null;
        var ep = sub.endpoint;
        return sub.unsubscribe().then(function () { return api('/api/push/unsubscribe', { endpoint: ep }); });
      });
    });
  }

  /* ── 알림 켜기 권유 (2026-12-01 대표님 「설정을 하면 자동으로 알림이 켜지게」) ──
     찜·팔로우·키워드·검색 알림을 켜는 바로 그 순간(누른 손가락 그대로) 브라우저의 「알림 허용」 창을 띄웁니다.
     휴대폰·브라우저 규칙상 본인이 「허용」을 한 번 눌러야 하며, 사이트가 몰래 켤 수는 없습니다.
     · 이미 켜져 있거나, 마이페이지에서 일부러 끈 사람(sj_push_off), 허용을 거절한 사람에게는 다시 묻지 않습니다.
     · 아이폰 사파리(홈 화면에 추가 안 함)는 알림 자체가 안 되므로 설치 방법 안내만 띄웁니다. */
  var PUSH_OFF = 'sj_push_off';
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* 무시 */ } }
  function isIOS() { return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function standalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function pushOn(s) { return !!(s && s.pushDevices > 0 && pushSupported() && Notification.permission === 'granted'); }

  /* ── 저장한 뒤의 안내 (2027-01-02) ──
     전에는 알림이 꺼져 있어도 「알려 드립니다」라고만 해서, 휴대폰으로 올 줄 알고 기다리게 됐습니다.
     이 계정으로 알림을 받는 기기가 하나라도 있으면 전처럼 「알려 드립니다」라고 하고,
     하나도 없으면 저장된 것과 어디서 보는지만 말하고 켜는 방법을 띄웁니다. */
  var INBOX = '마이페이지 「새 소식」';
  function accountPush() { return !!(state && state.pushDevices > 0); }
  function pushUsable() { return !!(state && state.push && state.vapid); }
  function savedToast(msg, saved) {
    if (accountPush()) return toast(msg);
    var told = false;
    function off() { if (told) return; told = true; if (!accountPush()) offNotice(saved); }
    if (!nudging) { told = true; return offNotice(saved); }
    toast(saved);                       // 「알림 허용」 창이 떠 있는 동안
    nudging.then(off);                  // 허용하면 nudgePush 가 「켰습니다」를 띄웁니다
    setTimeout(off, 8000);              // 창에 답하지 않으면 그래도 안내합니다
  }
  function offNotice(saved) {
    if (path === '/my/' || path === '/my') return toast(saved + ' 휴대폰으로도 받으시려면 맨 위의 「알림 켜기」를 눌러 주세요.');
    toast(saved + ' 알림이 꺼져 있어 ' + INBOX + '에만 모입니다.');
    // 마이페이지에서 일부러 끈 사람에게는 켜라는 띠를 띄우지 않습니다
    if (!pushUsable() || lsGet(PUSH_OFF) === '1' || document.querySelector('.mem-off-note')) return;
    try { if (sessionStorage.getItem('sj_off_note') === '1') return; sessionStorage.setItem('sj_off_note', '1'); } catch (e) { /* 무시 */ }
    var ios = isIOS() && !standalone();
    var blocked = pushSupported() && Notification.permission === 'denied';
    var bar = el('div', { class: 'mem-nudge mem-off-note', role: 'status' });
    var a = null;
    if (ios) {
      bar.appendChild(el('p', null, '휴대폰 알림이 꺼져 있습니다. 아이폰은 사파리에서 「홈 화면에 추가」로 설치한 뒤 그 아이콘으로 열어야 알림을 켤 수 있습니다.'));
      a = el('a', { href: '/app/', class: 'mem-btn on' }, '설치 방법 보기');
    } else if (blocked) {
      bar.appendChild(el('p', null, '이 브라우저에서 서치잡 알림이 차단되어 있습니다. 브라우저의 사이트 설정에서 알림을 「허용」으로 바꾸면 켤 수 있습니다.'));
      a = el('a', { href: '/my/', class: 'mem-btn on' }, '마이페이지에서 보기');
    } else if (!pushSupported()) {
      bar.appendChild(el('p', null, '이 브라우저는 알림을 받을 수 없습니다. 새 소식은 ' + INBOX + '에서 볼 수 있습니다.'));
      a = el('a', { href: '/my/', class: 'mem-btn on' }, '마이페이지에서 보기');
    } else {
      bar.appendChild(el('p', null, '휴대폰·PC 알림이 꺼져 있습니다. 켜 두시면 새 소식이 있을 때 바로 알려 드립니다.'));
      a = el('button', { type: 'button', class: 'mem-btn on' }, '🔔 알림 켜기');
      a.addEventListener('click', function () {
        enablePush(state.vapid).then(function (r) {
          if (!(r && r.ok)) return toast('알림을 켜지 못했습니다. 마이페이지에서 다시 시도해 주세요.');
          pushTurnedOn(); lsSet(PUSH_OFF, null); bar.remove();
          toast('알림을 켰습니다. 새 소식이 있으면 바로 알려 드립니다.');
        }).catch(function () { toast('알림을 켜지 못했습니다. 브라우저의 알림 허용 창에서 「허용」을 눌러 주세요.'); });
      });
    }
    var x = el('button', { type: 'button', class: 'mem-btn' }, '닫기');
    x.addEventListener('click', function () { bar.remove(); });
    bar.appendChild(a); bar.appendChild(x);
    document.body.appendChild(bar);
    track('push_off_notice');
  }
  /* 알림을 켜 둔 단추 밑 설명. 알림이 꺼져 있으면 「알려 드립니다」 대신 어디에 모이는지 적습니다. */
  function onText(msg) { return !state || accountPush() ? msg : '새 공고가 올라오면 ' + INBOX + '에 모아 둡니다. 휴대폰 알림은 꺼져 있습니다. 단추를 누르면 그만 받습니다.'; }
  function pushTurnedOn() { state.pushDevices = 1; document.dispatchEvent(new Event('sj-push')); } // 단추 밑 설명도 바로 바꿉니다

  var nudging = null; // 지금 떠 있는 「알림 허용」 창의 결과
  /* 설정을 켜는 클릭 안에서 부릅니다(허용 창은 클릭 직후에만 뜰 수 있어서 서버 응답을 기다리지 않습니다). */
  function nudgePush() {
    var s = state;
    if (!s || !s.push || !s.vapid || pushOn(s) || lsGet(PUSH_OFF) === '1') return;
    if (!pushSupported()) return; // 아이폰 설치 안내는 저장한 뒤 offNotice 가 띄웁니다
    if (Notification.permission === 'denied') return;
    track('push_nudge_prompt');
    nudging = enablePush(s.vapid).then(function (r) {
      if (r && r.ok) {
        pushTurnedOn();
        setTimeout(function () { toast('알림을 켰습니다. 맞는 새 공고가 올라오면 바로 알려 드립니다.'); }, 2800);
      }
    }).catch(function () { /* 거절·실패 — 알림함에는 그대로 쌓입니다 */ }).then(function () { nudging = null; });
  }

  /* 알림을 안 켠 회원에게, 쌓인 새 소식 수와 함께 「알림 켜기」를 하루 한 번 보여 줍니다(마이페이지 제외). */
  function pushBanner(s) {
    if (path === '/my/' || path === '/my') return;
    if (!s || !s.user || !s.user.consented || !s.push || !s.vapid || pushOn(s)) return;
    if (lsGet(PUSH_OFF) === '1' || !(s.alertCount > 0)) return;
    var ios = isIOS() && !standalone();
    if (!ios && (!pushSupported() || Notification.permission === 'denied')) return;
    var today = new Date().toDateString();
    if (lsGet('sj_push_banner') === today) return;
    var main = document.querySelector('main');
    if (!main) return;
    var bar = el('div', { class: 'mem-nudge mem-nudge-top', role: 'region', 'aria-label': '알림 켜기 안내' });
    bar.appendChild(el('p', null, '등록하신 키워드·찜·팔로우에 맞는 새 소식이 ' + Number(s.alertCount).toLocaleString('ko-KR') + '건 쌓여 있습니다. 알림을 켜면 새 공고가 올라올 때 바로 받아 보실 수 있습니다.'));
    var go = ios ? el('a', { href: '/app/', class: 'mem-btn on' }, '아이폰 알림 켜는 법')
      : el('button', { type: 'button', class: 'mem-btn on' }, '🔔 알림 켜기');
    var see = el('a', { href: '/my/', class: 'mem-btn' }, '쌓인 소식 보기');
    var x = el('button', { type: 'button', class: 'mem-btn', 'aria-label': '닫기' }, '닫기');
    function close() { lsSet('sj_push_banner', today); bar.remove(); }
    x.addEventListener('click', close);
    if (!ios) go.addEventListener('click', function () {
      go.disabled = true;
      enablePush(s.vapid).then(function (r) {
        if (r && r.ok) { s.pushDevices = 1; close(); toast('알림을 켰습니다. 맞는 새 공고가 올라오면 바로 알려 드립니다.'); }
        else { go.disabled = false; toast('알림을 켜지 못했습니다. 마이페이지에서 다시 시도해 주세요.'); }
      }).catch(function () { close(); });
    });
    bar.appendChild(go); bar.appendChild(see); bar.appendChild(x);
    main.insertBefore(bar, main.firstChild);
    track('push_banner_view', { ios: ios ? 'yes' : 'no' });
  }

  /* ── 마이페이지 ── */
  var ERR = {
    not_ready: '이 로그인은 아직 준비 중입니다. 다른 방법으로 로그인해 주세요.',
    denied: '로그인을 취소하셨습니다.',
    state: '로그인 확인에 실패했습니다. 다시 시도해 주세요.',
    token: '로그인 처리에 실패했습니다. 잠시 뒤 다시 시도해 주세요.',
    slow: '로그인 업체(카카오·네이버·구글)의 응답이 늦어 중단했습니다. 잠시 뒤 다시 시도해 주세요.',
    profile: '프로필을 가져오지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    bad_provider: '알 수 없는 로그인 방식입니다.',
  };

  function section(root, title) {
    var s = el('section', { class: 'mem-sec' });
    s.appendChild(el('h2', null, title));
    root.appendChild(s);
    return s;
  }
  // 목록에서 한 줄을 지운 뒤 제목의 개수(「찜한 공고 3」)를 하나 줄입니다.
  function dropCount(sec) {
    var h = sec && sec.querySelector('h2');
    if (!h) return;
    h.textContent = h.textContent.replace(/(\d+)\s*$/, function (m, n) { return String(Math.max(0, +n - 1)); });
  }

  function listRow(parent, linkText, href, sub, onRemove) {
    var row = el('div', { class: 'mem-row' });
    var left = el('div', { class: 'mem-rl' });
    if (href) { var a = el('a', { href: href }, linkText); left.appendChild(a); } else left.appendChild(el('span', null, linkText));
    if (sub) left.appendChild(el('small', null, sub));
    row.appendChild(left);
    if (onRemove) {
      var x = el('button', { type: 'button', class: 'mem-x', 'aria-label': '삭제' }, '삭제');
      x.addEventListener('click', function () { onRemove(row, x); });
      row.appendChild(x);
    }
    parent.appendChild(row);
  }

  function renderLogin(root, s) {
    var p = new URLSearchParams(location.search);
    var next = p.get('next') || '/my/';
    var err = p.get('err');
    root.appendChild(el('h1', { class: 'h1' }, '로그인'));
    root.appendChild(el('p', { class: 'mem-lede' }, '관심 기업을 팔로우하고 공고를 찜하면, 새 공고와 마감 임박 소식을 알려 드립니다. 이메일·전화번호는 받지 않습니다.'));
    // 2026-12-17 홈 알림 상자를 한 줄 띠로 줄이면서, 그 상자의 설명을 여기로 옮겼습니다.
    var why = el('ul', { class: 'mem-promo-list' });
    ['관심기업을 팔로우하면 그 회사에 새 공고가 올라올 때 알려 드립니다',
      '산업·직무·기술 키워드(최대 3개)로 내 조건에 맞는 공고만 받습니다',
      '찜한 공고에 마감일이 있으면 마감이 가까워질 때 다시 한 번 알려 드립니다'].forEach(function (t) { why.appendChild(el('li', null, t)); });
    root.appendChild(why);
    if (err && ERR[err]) root.appendChild(el('p', { class: 'mem-err' }, ERR[err]));
    // 2026-11-23 앱 안 브라우저(링크드인·인스타·카카오톡 등)면 바깥 브라우저로 안내 — public/inapp.js
    var IA = window.SJInApp && window.SJInApp.inApp ? window.SJInApp : null;
    if (IA) {
      root.appendChild(IA.banner());
      track('inapp_login_view', { app: IA.id });
      IA.autoOpen();
    }
    var box = el('div', { class: 'mem-login' });
    var all = [['kakao', '카카오'], ['naver', '네이버'], ['google', '구글']];
    // 2026-12-01 대표님: 「최근 사용」 표시. 카카오·네이버·구글은 서로 다른 회원이라,
    // 지난번에 쓴 방법을 이 기기에 기억해 두었다가 그 버튼에 표시합니다(로그인에 성공했을 때만 기억).
    var last = lastProv();
    var lastName = '';
    var on = {};
    var pre = {};
    ((s && s.providers) || []).forEach(function (x) { on[x.id] = true; });
    ((s && s.preview) || []).forEach(function (id) { pre[id] = true; });
    all.forEach(function (x) {
      var id = x[0];
      if (IA && id === 'google' && on[id]) {
        box.appendChild(el('span', { class: 'mem-prov mem-off', title: '구글은 앱 안 브라우저에서 로그인을 막습니다' }, '구글 (브라우저에서 열면 쓸 수 있습니다)'));
      } else if (on[id] && pre[id]) {
        box.appendChild(el('span', { class: 'mem-prov mem-off', title: '업체의 승인 심사가 끝나면 열립니다' }, x[1] + ' (심사 중 · 곧 열립니다)'));
      } else if (on[id]) {
        var la = el('a', { class: 'mem-prov mem-' + id, href: '/auth/' + id + '/start?next=' + encodeURIComponent(next) }, x[1] + '로 시작하기');
        if (last === id) { la.appendChild(el('span', { class: 'mem-last' }, '최근 사용')); lastName = x[1]; }
        la.addEventListener('click', function () { track('login_click', { provider: id }); });
        box.appendChild(la);
      } else {
        box.appendChild(el('span', { class: 'mem-prov mem-off' }, x[1] + ' (준비 중)'));
      }
    });
    root.appendChild(box);
    root.appendChild(el('p', { class: 'mem-fine mem-same' }, lastName
      ? '이 기기에서는 지난번에 ' + lastName + '로 로그인하셨습니다. 카카오·네이버·구글은 서로 다른 계정이라, 처음 가입한 방법으로 로그인해야 찜·팔로우·알림 설정이 그대로 보입니다.'
      : '카카오·네이버·구글은 서로 다른 계정입니다. 처음 가입한 방법으로 로그인해야 찜·팔로우·알림 설정이 그대로 보입니다.'));
    root.appendChild(el('p', { class: 'mem-privacy' }, '로그인할 때 이메일·전화번호는 받지 않습니다.'));
    // 2026-11-20 레벨 진단: 진단 입력 내용은 처음 진단할 때 따로 동의를 받아 저장, 이메일은 「결과를 이메일로 받기」를 신청한 경우에만.
    root.appendChild(el('p', { class: 'mem-fine' }, '레벨 진단을 이용하시면 처음 진단할 때 따로 동의를 받아 입력 내용과 결과를 계정에 저장합니다. 이메일은 진단 결과를 메일로 받겠다고 신청하신 경우에만 받습니다.'));
    root.appendChild(el('p', { class: 'mem-fine' }, '카카오·네이버·구글이 알려 주는 회원번호와 별명만 씁니다. 로그인하면 다음 화면에서 이용약관과 개인정보 수집·이용에 동의하는지 확인합니다. 동의하기 전에는 회원번호와 별명만 잠시 두며, 「동의하지 않고 로그아웃」을 누르면 바로, 누르지 않아도 하루 뒤에 지웁니다.'));
    var links = el('p', { class: 'mem-fine' });
    links.appendChild(el('a', { href: '/terms/' }, '이용약관'));
    links.appendChild(document.createTextNode(' · '));
    links.appendChild(el('a', { href: '/privacy/' }, '개인정보처리방침'));
    root.appendChild(links);
  }

  function renderConsent(root, s) {
    root.appendChild(el('h1', { class: 'h1' }, (s.user.nickname || '회원') + '님, 환영합니다'));
    root.appendChild(el('p', { class: 'mem-lede' }, '서비스를 쓰시려면 아래 내용에 동의해 주세요. 동의하지 않고 나가시면 회원번호와 별명을 바로 지웁니다.'));
    var form = el('form', { class: 'mem-consent' });
    function check(id, html, hrefText, href) {
      var lab = el('label', { class: 'mem-chk' });
      var inp = el('input', { type: 'checkbox', id: id });
      lab.appendChild(inp);
      lab.appendChild(document.createTextNode(' ' + html + ' '));
      if (href) lab.appendChild(el('a', { href: href, target: '_blank', rel: 'noopener' }, hrefText));
      form.appendChild(lab);
      return inp;
    }
    // 2026-12-01 대표님 지시: 「전체 동의」 하나로 세 칸을 한 번에 체크. 세 칸은 그대로 따로 보이고 따로 풀 수도 있습니다.
    var all = check('c-all', '전체 동의 (아래 필수 항목 모두)');
    all.parentNode.className = 'mem-chk mem-chk-all';
    var a = check('c-age', '(필수) 만 14세 이상입니다.');
    var b = check('c-terms', '(필수) 이용약관에 동의합니다.', '[보기]', '/terms/');
    var c = check('c-priv', '(필수) 개인정보 수집·이용에 동의합니다.', '[보기]', '/privacy/');
    var each = [a, b, c];
    all.addEventListener('change', function () { each.forEach(function (x) { x.checked = all.checked; }); });
    each.forEach(function (x) {
      x.addEventListener('change', function () { all.checked = each.every(function (y) { return y.checked; }); });
    });
    var go = el('button', { type: 'submit', class: 'mem-btn on' }, '동의하고 시작하기');
    var no = el('button', { type: 'button', class: 'mem-btn' }, '동의하지 않고 로그아웃');
    var acts = el('div', { class: 'mem-acts' });
    acts.appendChild(go); acts.appendChild(no);
    form.appendChild(acts);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!(a.checked && b.checked && c.checked)) return toast('필수 항목에 모두 동의해 주세요.');
      api('/api/consent', {}).then(function (r) {
        if (!r.ok) return toast('저장하지 못했습니다. 다시 시도해 주세요.');
        root.textContent = '';
        renderOnboarding(root, s);
      });
    });
    no.addEventListener('click', function () {
      api('/auth/logout', {}).then(function () { setFlag(false); location.href = '/'; });
    });
    root.appendChild(form);
  }

  function finishSignup() {
    var next = new URLSearchParams(location.search).get('next');
    if (next && next.charAt(0) === '/' && next.charAt(1) !== '/') location.href = next; else location.reload();
  }

  /* 가입 직후 선호 설정 (2026-12-03 시안) ─────────────────────────────
     전에는 동의만 하면 바로 텅 빈 마이페이지("아직 소식이 없습니다" 여섯 줄)로 보냈습니다.
     그 자리에서 바로 관심 산업·직무·기술을 고르게 하면, 그 걸음에서 「내 키워드」가 채워진
     채로 마이페이지를 처음 봅니다. 건너뛰어도 되고, 나중에 마이페이지에서 또 바꿀 수 있습니다. */
  function renderOnboarding(root, s) {
    var KW_MAX = 3;
    var KW_LABEL = { ind: '산업', role: '직무', tag: '기술' };
    root.appendChild(el('h1', { class: 'h1' }, '가입이 끝났습니다 🎉'));
    root.appendChild(el('p', { class: 'mem-lede' },
      '관심 있는 산업·직무·기술을 ' + KW_MAX + '개까지 골라 두시면, 그중 하나라도 맞는 새 공고가 올라올 때 알려 드립니다. 건너뛰어도 되고, 나중에 마이페이지에서 언제든 바꿀 수 있습니다.'));
    var kws = [];
    var chips = el('div', { class: 'mem-kw-sel' });
    var panel = el('div', { class: 'mem-kw-panel' });
    root.appendChild(chips); root.appendChild(panel);
    var kwData = null, kwFilter = '';
    var acts = el('div', { class: 'mem-acts' });
    var go = el('button', { type: 'button', class: 'mem-btn on' }, '건너뛰기');
    acts.appendChild(go);
    function has(kind, value) { return kws.some(function (k) { return k.kind === kind && k.value === value; }); }
    function toggle(kind, value, on) {
      if (on && kws.length >= KW_MAX) return toast('최대 ' + KW_MAX + '개까지 고를 수 있습니다. 하나를 빼 주세요.');
      if (on) kws.push({ kind: kind, value: value });
      else kws = kws.filter(function (k) { return !(k.kind === kind && k.value === value); });
      paint();
    }
    function paint() {
      chips.textContent = '';
      kws.forEach(function (k) {
        var c = el('button', { type: 'button', class: 'chip', 'aria-pressed': 'true', title: '누르면 뺍니다' }, KW_LABEL[k.kind] + ' · ' + k.value + ' ✕');
        c.addEventListener('click', function () { toggle(k.kind, k.value, false); });
        chips.appendChild(c);
      });
      go.textContent = kws.length ? ('이 ' + kws.length + '개로 알림 받기') : '건너뛰기';
      paintPanel();
    }
    function paintPanel() {
      panel.textContent = '';
      if (!kwData) { panel.appendChild(el('p', { class: 'mem-fine' }, '불러오는 중…')); return; }
      var find = el('input', { type: 'search', class: 'mem-kw-find', placeholder: '키워드 찾기 (예: 영업, Python)', value: kwFilter });
      find.addEventListener('input', function () { kwFilter = find.value.trim(); paintList(); });
      panel.appendChild(find);
      var list = el('div', { class: 'mem-kw-list' });
      panel.appendChild(list);
      function group(title, items) {
        var shown = items.filter(function (x) { return !kwFilter || x[0].toLowerCase().indexOf(kwFilter.toLowerCase()) >= 0; });
        if (!shown.length) return;
        list.appendChild(el('h3', null, title));
        var box = el('div', { class: 'chips' });
        shown.forEach(function (x) {
          var on = has(x.kind, x[0]);
          var c = el('button', { type: 'button', class: 'chip', 'aria-pressed': on ? 'true' : 'false' }, x[0]);
          c.appendChild(el('span', { class: 'n' }, String(x.n)));
          c.addEventListener('click', function () { toggle(x.kind, x[0], !on); });
          box.appendChild(c);
        });
        list.appendChild(box);
      }
      function paintList() {
        list.textContent = '';
        group('산업', kwData.ind.map(function (x) { return Object.assign([x[0]], { kind: 'ind', n: x[1] }); }));
        group('직무', kwData.role.map(function (x) { return Object.assign([x[0]], { kind: 'role', n: x[1] }); }));
        var cats = [];
        kwData.tag.forEach(function (x) { if (cats.indexOf(x[1]) < 0) cats.push(x[1]); });
        cats.forEach(function (cat) {
          group('기술 · ' + cat, kwData.tag.filter(function (x) { return x[1] === cat; })
            .map(function (x) { return Object.assign([x[0]], { kind: 'tag', n: x[2] }); }));
        });
        if (!list.firstChild) list.appendChild(el('p', { class: 'mem-fine' }, '찾는 키워드가 없습니다.'));
      }
      paintList();
    }
    paint();
    fetch('/keywords.json').then(function (r) { return r.json(); }).then(function (d) { kwData = d; paintPanel(); })
      .catch(function () { panel.textContent = ''; panel.appendChild(el('p', { class: 'mem-fine' }, '목록을 불러오지 못했습니다. 건너뛰어도 됩니다.')); });
    root.appendChild(acts);
    go.addEventListener('click', function () {
      go.disabled = true;
      var jobs = kws.map(function (k) { return api('/api/keyword', { kind: k.kind, value: k.value, on: true }); });
      if (!jobs.length) return finishSignup();
      if (kws.length) nudgePush();
      // 망이 끊겨도 버튼이 멈춰 있지 않게, 실패해도 다음 화면으로 넘어갑니다. 키워드는 마이페이지에서 다시 고를 수 있습니다.
      Promise.all(jobs).then(finishSignup, function () { toast('키워드 일부를 저장하지 못했습니다. 마이페이지에서 다시 골라 주세요.'); setTimeout(finishSignup, 1500); });
    });
  }

  function dateOf(sec) {
    var d = new Date(sec * 1000);
    return (d.getMonth() + 1) + '/' + d.getDate();
  }

  function lastProv() { try { return localStorage.getItem('sj_last_prov') || ''; } catch (e) { return ''; } }

  function renderHome(root, s) {
    try { if (s.user && s.user.provider) localStorage.setItem('sj_last_prov', s.user.provider); } catch (e) { /* 저장 못 하면 표시만 안 함 */ }
    root.appendChild(el('h1', { class: 'h1' }, (s.user.nickname || '회원') + '님의 마이페이지'));

    // 알림
    var sp = section(root, '알림 설정');
    var info = el('p', { class: 'mem-lede' }, '');
    var pbtn = el('button', { type: 'button', class: 'mem-btn' }, '');
    sp.appendChild(info); sp.appendChild(pbtn);
    var sw = el('p', { class: 'mem-fine' }, '아이폰은 먼저 사파리에서 「홈 화면에 추가」로 설치한 뒤, 설치된 아이콘으로 열어야 알림을 켤 수 있습니다. ');
    sw.appendChild(el('a', { href: '/app/' }, '설치 방법 보기'));
    sp.appendChild(sw);
    function paintPush(devices) {
      if (!s.push) { info.textContent = '알림은 준비 중입니다.'; pbtn.hidden = true; return; }
      if (!pushSupported()) { info.textContent = '이 브라우저에서는 알림을 지원하지 않습니다. 아래 알림함에서 새 소식을 볼 수 있습니다.'; pbtn.hidden = true; return; }
      var on = devices > 0 && Notification.permission === 'granted';
      info.textContent = on ? '이 계정으로 알림을 받는 기기가 있습니다.' : '새 공고와 마감 임박을 폰·PC 알림으로 받으려면 켜 주세요.';
      pbtn.textContent = on ? '알림 끄기' : '알림 켜기';
      pbtn.classList.toggle('on', !on);
      pbtn.dataset.on = on ? '1' : '';
    }
    paintPush(s.pushDevices);
    pbtn.addEventListener('click', function () {
      var on = pbtn.dataset.on === '1';
      pbtn.disabled = true;
      var p = on ? disablePush() : enablePush(s.vapid);
      p.then(function (r) {
        /* 2026-12-16 점검: 브라우저 허용은 됐는데 서버 저장이 실패해도 「켰습니다」가 떴습니다.
           켜기는 서버 응답(r.ok)을 보고 판단합니다. 끄기는 기기 구독을 이미 풀었으므로 그대로 둡니다. */
        if (!on && !(r && r.ok)) { toast('알림을 켜지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); return; }
        lsSet(PUSH_OFF, on ? '1' : null); s.pushDevices = on ? 0 : 1; paintPush(s.pushDevices); toast(on ? '알림을 껐습니다.' : '알림을 켰습니다.');
      })
        .catch(function (e) { toast(e && e.message === 'denied' ? '브라우저에서 알림을 허용해 주세요.' : '알림을 켜지 못했습니다.'); })
        .then(function () { pbtn.disabled = false; });
    });

    // 내 키워드 (산업·직무·기술 태그 중 3개까지 — 하나라도 맞는 새 공고가 올라오면 알림)
    var KW_MAX = 3;
    var KW_LABEL = { ind: '산업', role: '직무', tag: '기술' };
    var kws = (s.keywords || []).slice();
    var sk = section(root, '내 키워드');
    sk.id = 'kw'; // 공고 목록의 「내 키워드로 새 공고 알림 받기」(/my/#kw) 가 여기로 옵니다
    var kwTitle = sk.querySelector('h2');
    var kwLede = el('p', { class: 'mem-lede' }, '관심 있는 산업·직무·기술을 3개까지 골라 두세요. 그중 하나라도 맞는 새 공고가 올라오면 알려 드립니다.');
    var kwChips = el('div', { class: 'mem-kw-sel' });
    var kwOpen = el('button', { type: 'button', class: 'mem-btn on' }, '＋ 키워드 고르기');
    var kwPanel = el('div', { class: 'mem-kw-panel', hidden: '' });
    var kwCond = el('div', { class: 'mem-cond', hidden: '' });
    sk.appendChild(kwLede); sk.appendChild(kwChips); sk.appendChild(kwOpen); sk.appendChild(kwPanel); sk.appendChild(kwCond);
    var kwData = null;
    function kwHas(kind, value) { return kws.some(function (k) { return k.kind === kind && k.value === value; }); }
    function kwToggle(kind, value, on) {
      if (on && kws.length >= KW_MAX) return toast('내 키워드는 ' + KW_MAX + '개까지 고를 수 있습니다. 하나를 빼 주세요.');
      if (on) nudgePush();
      return api('/api/keyword', { kind: kind, value: value, on: on }).then(function (r) {
        if (r.status === 401) return toLogin();
        if (!r.ok) return toast((r.data && r.data.error) || '저장하지 못했습니다.');
        if (on) kws.push({ kind: kind, value: value });
        else kws = kws.filter(function (k) { return !(k.kind === kind && k.value === value); });
        paintKw();
        if (on && pushUsable() && !accountPush()) savedToast('', '저장했습니다.');
      });
    }
    function paintKw() {
      kwTitle.textContent = '내 키워드 ' + kws.length + '/' + KW_MAX;
      kwChips.textContent = '';
      kws.forEach(function (k) {
        var c = el('button', { type: 'button', class: 'chip', 'aria-pressed': 'true', title: '누르면 뺍니다' }, KW_LABEL[k.kind] + ' · ' + k.value + ' ✕');
        c.addEventListener('click', function () { kwToggle(k.kind, k.value, false); });
        kwChips.appendChild(c);
      });
      kwOpen.hidden = kws.length >= KW_MAX;
      if (kws.length >= KW_MAX) kwPanel.hidden = true;
      if (!kwPanel.hidden) paintPanel();
      paintCond();
    }

    /* 알림 조건 — 지역·경력 (2026-12-26 대표님 결정). 누르는 대로 저장합니다.
       지역을 모르는 공고는 기본으로 함께 받고, 원하는 분만 뺍니다. 규칙은 worker/prefs.js. */
    var pref = Object.assign({ regions: [], career: '', skipUnset: false }, s.prefs || {});
    var REGS = ['서울', '경기', '인천', '부산', '대구', '광주', '대전', '울산', '세종', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주', '해외'];
    var prefWait = Promise.resolve();
    function savePref(next) {
      var before = pref;
      pref = next; paintCond();
      // 잇달아 누르면 누른 순서대로 저장합니다. 마지막에 누른 것이 남아야 합니다.
      prefWait = prefWait.then(function () { return api('/api/alert-prefs', next); }).then(function (r) {
        if (r.status === 401) return toLogin();
        if (r.ok) return;
        if (pref === next) { pref = before; paintCond(); }
        toast('조건을 저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.');
      }).catch(function () {
        if (pref === next) { pref = before; paintCond(); }
        toast('조건을 저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.');
      });
    }
    function condRow(title, items) {
      var row = el('div', { class: 'mem-cond-r' });
      row.appendChild(el('h3', null, title));
      var box = el('div', { class: 'chips' });
      items.forEach(function (x) {
        var c = el('button', { type: 'button', class: 'chip', 'aria-pressed': x.on ? 'true' : 'false' }, x.t);
        c.addEventListener('click', function () { savePref(Object.assign({}, pref, x.set())); });
        box.appendChild(c);
      });
      row.appendChild(box);
      return row;
    }
    function paintCond() {
      kwCond.hidden = !kws.length;
      if (!kws.length) return;
      kwCond.textContent = '';
      kwCond.appendChild(condRow('지역 — ' + (pref.regions.length ? pref.regions.join(', ') : '전체'),
        [{ t: '전체', on: !pref.regions.length, set: function () { return { regions: [], skipUnset: false }; } }].concat(REGS.map(function (r) {
          var on = pref.regions.indexOf(r) >= 0;
          return { t: r, on: on, set: function () {
            var next = on ? pref.regions.filter(function (z) { return z !== r; }) : pref.regions.concat(r);
            return { regions: next, skipUnset: next.length ? pref.skipUnset : false };
          } };
        }))));
      if (pref.regions.length) {
        var lab = el('label', { class: 'mem-cond-u' });
        var chk = el('input', { type: 'checkbox' });
        chk.checked = pref.skipUnset;
        chk.addEventListener('change', function () { savePref(Object.assign({}, pref, { skipUnset: chk.checked })); });
        lab.appendChild(chk);
        lab.appendChild(document.createTextNode(' 지역 미표기 공고는 빼기'));
        kwCond.appendChild(lab);
      }
      kwCond.appendChild(condRow('경력', [['전체', ''], ['신입', '신입'], ['경력', '경력']].map(function (x) {
        return { t: x[0], on: pref.career === x[1], set: function () { return { career: x[1] }; } };
      })));
      kwCond.appendChild(el('p', { class: 'mem-fine' }, (pref.regions.length && !pref.skipUnset
        ? '회사가 근무지를 적지 않은 공고는 「지역 미표기」로 표시해 함께 알려 드립니다. ' : '')
        + '이 조건은 내 키워드 알림에만 쓰고, 팔로우한 기업과 저장한 검색 알림에는 쓰지 않습니다.'));
    }
    var kwFilter = '';
    function paintPanel() {
      kwPanel.textContent = '';
      if (!kwData) { kwPanel.appendChild(el('p', { class: 'mem-fine' }, '불러오는 중…')); return; }
      var find = el('input', { type: 'search', class: 'mem-kw-find', placeholder: '키워드 찾기 (예: 영업, Python)', value: kwFilter });
      find.addEventListener('input', function () { kwFilter = find.value.trim(); paintList(); });
      kwPanel.appendChild(find);
      var list = el('div', { class: 'mem-kw-list' });
      kwPanel.appendChild(list);
      function group(title, items) {
        var shown = items.filter(function (x) { return !kwFilter || x[0].toLowerCase().indexOf(kwFilter.toLowerCase()) >= 0; });
        if (!shown.length) return;
        list.appendChild(el('h3', null, title));
        var box = el('div', { class: 'chips' });
        shown.forEach(function (x) {
          var on = kwHas(x.kind, x[0]);
          var c = el('button', { type: 'button', class: 'chip', 'aria-pressed': on ? 'true' : 'false' }, x[0]);
          c.appendChild(el('span', { class: 'n' }, String(x.n)));
          c.addEventListener('click', function () { kwToggle(x.kind, x[0], !on); });
          box.appendChild(c);
        });
        list.appendChild(box);
      }
      function paintList() {
        list.textContent = '';
        group('산업', kwData.ind.map(function (x) { return Object.assign([x[0]], { kind: 'ind', n: x[1] }); }));
        group('직무', kwData.role.map(function (x) { return Object.assign([x[0]], { kind: 'role', n: x[1] }); }));
        var cats = [];
        kwData.tag.forEach(function (x) { if (cats.indexOf(x[1]) < 0) cats.push(x[1]); });
        cats.forEach(function (cat) {
          group('기술 · ' + cat, kwData.tag.filter(function (x) { return x[1] === cat; })
            .map(function (x) { return Object.assign([x[0]], { kind: 'tag', n: x[2] }); }));
        });
        if (!list.firstChild) list.appendChild(el('p', { class: 'mem-fine' }, '찾는 키워드가 없습니다.'));
      }
      paintList();
    }
    kwOpen.addEventListener('click', function () {
      kwPanel.hidden = !kwPanel.hidden;
      kwOpen.textContent = kwPanel.hidden ? '＋ 키워드 고르기' : '닫기';
      if (kwPanel.hidden) return;
      paintPanel();
      if (!kwData) fetch('/keywords.json').then(function (r) { return r.json(); }).then(function (d) { kwData = d; paintPanel(); })
        .catch(function () { kwPanel.textContent = ''; kwPanel.appendChild(el('p', { class: 'mem-fine' }, '목록을 불러오지 못했습니다. 새로고침해 주세요.')); });
    });
    paintKw();

    // 알림함
    var sa = section(root, '새 소식');
    if (!s.alerts.length) sa.appendChild(el('p', { class: 'mem-empty' }, '아직 소식이 없습니다. 기업을 팔로우하거나 공고를 찜해 보세요.'));
    s.alerts.forEach(function (a) {
      listRow(sa, (a.company ? a.company + ' · ' : '') + a.title, '/job/' + encodeURIComponent(a.id) + '/',
        (a.kind === 'close' ? '마감 임박' : '새 공고') + ' · ' + (a.reason || '') + ' · ' + dateOf(a.at));
    });
    if (s.alerts.length) {
      var clr = el('button', { type: 'button', class: 'mem-btn' }, '알림함 비우기');
      clr.addEventListener('click', function () { api('/api/alerts/read', {}).then(function () { location.reload(); }); });
      sa.appendChild(clr);
    }

    // 팔로우
    var sf = section(root, '팔로우한 기업 ' + s.follows.length);
    if (!s.follows.length) sf.appendChild(el('p', { class: 'mem-empty' }, '기업 페이지에서 「알림 받기」 단추를 누르면 여기에 모입니다.'));
    s.follows.forEach(function (f) {
      listRow(sf, f.name || f.slug, '/company/' + encodeURIComponent(f.slug) + '/', '', function (row) {
        api('/api/follow', { slug: f.slug, on: false }).then(function (r) { if (r.ok) { row.remove(); dropCount(sf); } });
      });
    });

    // 찜 — 마감됐거나 내려간 공고는 「(마감된 공고입니다.)」로 표시하고 링크를 걸지 않습니다.
    // 지금 열려 있는 공고 번호 목록(/open-jobs.json)과 맞춰 봅니다. 찜 자체는 지우지 않습니다(사용자가 직접 삭제).
    var sb = section(root, '찜한 공고 ' + s.bookmarks.length);
    if (!s.bookmarks.length) sb.appendChild(el('p', { class: 'mem-empty' }, '공고 페이지에서 「찜」을 누르면 여기에 모입니다.'));
    var bkBox = el('div', { class: 'mem-bk' });
    sb.appendChild(bkBox);
    /* 마감일과 남은 날 (2027-01-02). 날짜는 /open-jobs.json 의 dl 에서 오고, 남은 날은 한국시간 오늘로 셉니다. */
    function dayNo(ymd) { var p = String(ymd).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }
    function todayNo() { return Math.floor((Date.now() + 9 * 3600000) / 86400000); }
    function dueText(ymd) {
      if (!ymd) return '상시 채용 · 마감일 없음';
      var p = ymd.split('-'), n = dayNo(ymd) - todayNo();
      return (+p[1]) + '월 ' + (+p[2]) + '일 마감 · ' + (n === 0 ? '오늘 마감' : 'D-' + n);
    }
    function paintBookmarks(openSet, due) {
      bkBox.textContent = '';
      var list = s.bookmarks.map(function (b) { return { b: b, closed: !!openSet && (!openSet[b.id] || !!(due && due[b.id] && dayNo(due[b.id]) < todayNo())) }; });
      if (openSet) list.sort(function (x, y) { return (x.closed ? 1 : 0) - (y.closed ? 1 : 0); }); // 진행 중인 공고가 먼저
      list.forEach(function (x) {
        var b = x.b;
        var text = (b.company ? b.company + ' · ' : '') + (b.title || b.id);
        var remove = function (row) {
          api('/api/bookmark', { id: b.id, on: false }).then(function (r) { if (r.ok) { row.remove(); s.bookmarks = s.bookmarks.filter(function (z) { return z.id !== b.id; }); dropCount(sb); } });
        };
        if (x.closed) listRow(bkBox, text, null, '(마감된 공고입니다.)', remove);
        else listRow(bkBox, text, '/job/' + encodeURIComponent(b.id) + '/', !openSet ? '마감이 지났거나 내려간 공고는 열리지 않을 수 있습니다' : due ? dueText(due[b.id]) : '', remove);
      });
    }
    paintBookmarks(null);
    if (s.bookmarks.length) {
      fetch('/open-jobs.json').then(function (r) { return r.json(); }).then(function (d) {
        var set = {};
        (d.ids || []).forEach(function (id) { set[id] = true; });
        paintBookmarks(set, d.dl);
      }).catch(function () { /* 목록을 못 받으면 예전처럼 링크로 둡니다 */ });
    }

    // 저장 검색
    var ss = section(root, '알림 받는 검색 ' + s.searches.length);
    if (!s.searches.length) ss.appendChild(el('p', { class: 'mem-empty' }, '공고 메뉴에서 검색한 뒤 「🔔 이 검색 알림 받기」를 누르면 여기에 모입니다.'));
    s.searches.forEach(function (x) {
      var href = '/jobs/?' + new URLSearchParams(Object.assign({}, x.q ? { q: x.q } : {}, x.ind ? { ind: x.ind } : {})).toString();
      listRow(ss, [x.q, x.ind].filter(Boolean).join(' · '), href, '', function (row) {
        api('/api/search', { q: x.q, ind: x.ind, on: false }).then(function (r) { if (r.ok) { row.remove(); dropCount(ss); } });
      });
    });

    // 레벨 진단 (2026-11-20) — 기록은 이 화면을 열 때 /api/level 에서 따로 받습니다.
    var lv = section(root, '내 레벨 진단');
    lv.appendChild(el('p', { class: 'mem-empty' }, '불러오는 중…'));
    function paintLevel() {
      api('/api/level').then(function (r) {
        var d = r.data || {};
        while (lv.childNodes.length > 1) lv.removeChild(lv.lastChild);
        var hist = (r.ok && d.history) || [];
        if (!hist.length) {
          var p = el('p', { class: 'mem-empty' }, '아직 진단 기록이 없습니다. ');
          p.appendChild(el('a', { href: '/level/' }, '내 경력 레벨 진단 하러 가기 →'));
          lv.appendChild(p);
        }
        hist.forEach(function (h) {
          listRow(lv, '레벨 ' + h.level + ' · ' + (h.duty || ''), '/level/?run=' + h.id, dateOf(h.at) + ' 진단 · ' + (h.rank || '') + ' 기준', function (row) {
            api('/api/level/delete', { id: h.id }).then(function (x) { if (x.ok) row.remove(); });
          });
        });
        if (d.email) lv.appendChild(el('p', { class: 'mem-empty' }, '결과 받는 이메일: ' + d.email.addr));
        if (hist.length || d.levelConsent || d.email) {
          var acts = el('div', { class: 'mem-acts' });
          var again = el('a', { class: 'mem-btn on', href: '/level/?go=1' }, '다시 진단하기');
          var wipe = el('button', { type: 'button', class: 'mem-btn mem-danger' }, '진단 기록·이메일 모두 지우기');
          wipe.addEventListener('click', function () {
            if (!window.confirm('레벨 진단 기록과 결과 받는 이메일을 모두 지웁니다. 되돌릴 수 없습니다. 지울까요?')) return;
            api('/api/level/delete', {}).then(function (x) { if (x.ok) paintLevel(); else toast('지우지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); });
          });
          if (hist.length) acts.appendChild(again); // 기록이 없으면 위의 「진단 하러 가기」만
          acts.appendChild(wipe);
          lv.appendChild(acts);
        }
      });
    }
    paintLevel();

    // 계정
    var sc = section(root, '계정');
    var out = el('button', { type: 'button', class: 'mem-btn' }, '로그아웃');
    out.addEventListener('click', function () {
      api('/auth/logout', {}).then(function () { setFlag(false); location.href = '/'; });
    });
    var del = el('button', { type: 'button', class: 'mem-btn mem-danger' }, '회원 탈퇴');
    del.addEventListener('click', function () {
      if (!window.confirm('탈퇴하면 팔로우·찜·저장 검색·알림·레벨 진단 정보가 모두 즉시 삭제되며 되돌릴 수 없습니다. 탈퇴할까요?')) return;
      disablePush().catch(function () {}).then(function () { return api('/api/account/delete', {}); }).then(function (r) {
        if (!r.ok) return toast('탈퇴 처리에 실패했습니다. 잠시 뒤 다시 시도해 주세요.');
        setFlag(false); location.href = '/?bye=1';
      });
    });
    var acts = el('div', { class: 'mem-acts' });
    acts.appendChild(out); acts.appendChild(del);
    sc.appendChild(acts);
  }

  function myPage() {
    var root = document.getElementById('my');
    if (!root) return;
    root.textContent = '불러오는 중…';
    loadMe().then(function (s) {
      root.textContent = '';
      if (!s) { root.appendChild(el('p', { class: 'mem-err' }, '회원 서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.')); return; }
      if (!s.user) return renderLogin(root, s);
      if (!s.user.consented) return renderConsent(root, s);
      renderHome(root, s);
      if (location.hash === '#kw') { var k = document.getElementById('kw'); if (k) k.scrollIntoView(); } // 화면을 나중에 그려 브라우저가 스스로 찾아가지 못합니다
    });
  }

  /* 홈의 간편로그인 안내: 로그인한 회원에게는 숨깁니다. 표시만 믿지 않고 서버에 한 번 확인합니다
     (로그인이 풀린 브라우저에 표시만 남았을 때 안내가 계속 숨지 않도록). */
  function homePromo() {
    var box = document.getElementById('home-promo');
    if (!box) return;
    var off = false;
    try { off = Number(localStorage.getItem('sj_promo_off') || 0) > Date.now(); } catch (e) { /* 무시 */ }
    // 닫기(×)를 누른 뒤 7일 동안은 로그인이 풀려도 다시 띄우지 않습니다 (2026-12-17).
    if (flagged()) loadMe().then(function (s) { box.hidden = !!(s && s.user) || off; });
  }

  headerLink();
  homePromo();
  // 회원 표시가 있으면 페이지마다 한 번 서버에 확인합니다(로그인 기간 늘리기 + 알림 켜기 안내). 2026-12-01
  if (flagged()) loadMe().then(pushBanner);
  if (path === '/my/' || path === '/my') myPage();
  else { companyButton(); jobButton(); searchButton(); scopeCta(); }
})();
