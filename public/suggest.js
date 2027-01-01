/*
 * 검색창 추천어 (2027-01-01 대표님 승인)
 * ------------------------------------------------------------
 * 글자를 치는 동안 완성된 낱말을 아래에 보여 줍니다. 고르면 그 낱말로 검색합니다.
 * 고르지 않고 Enter 를 치면 전과 똑같이 친 글자 그대로 검색합니다.
 * 목록(/suggest.json)은 사이트를 지을 때 지금 진행중인 공고에서 뽑습니다 (src/suggest.js).
 *
 *   · 목록은 검색창을 처음 누를 때 받습니다. 못 받으면 추천어만 안 뜨고 검색은 그대로 됩니다.
 *   · 한글은 자모로 풀어 견줍니다. 「해외여」(해외영을 치는 중)·「해외ㅇ」 에도 「해외영업」이 뜹니다.
 *   · 공고 목록(/jobs/)에서 조건을 고른 상태면, 그 조건에서도 나오는 말만 보여 줍니다(window.sjHits).
 *   · 기업 목록(/companies/)에서는 회사 이름만 보여 주고, 고르면 그 자리에서 기업을 거릅니다.
 */
(function (root) {
  'use strict';
  /* ── 견주기 (화면 없이도 돕니다: scripts/test_suggest.mjs) ── */
  var CHO = 'ㄱ ㄱㄱ ㄴ ㄷ ㄷㄷ ㄹ ㅁ ㅂ ㅂㅂ ㅅ ㅅㅅ ㅇ ㅈ ㅈㅈ ㅊ ㅋ ㅌ ㅍ ㅎ'.split(' ');
  var JUNG = 'ㅏ ㅐ ㅑ ㅒ ㅓ ㅔ ㅕ ㅖ ㅗ ㅗㅏ ㅗㅐ ㅗㅣ ㅛ ㅜ ㅜㅓ ㅜㅔ ㅜㅣ ㅠ ㅡ ㅡㅣ ㅣ'.split(' ');
  var JONG = ' ㄱ ㄱㄱ ㄱㅅ ㄴ ㄴㅈ ㄴㅎ ㄷ ㄹ ㄹㄱ ㄹㅁ ㄹㅂ ㄹㅅ ㄹㅌ ㄹㅍ ㄹㅎ ㅁ ㅂ ㅂㅅ ㅅ ㅅㅅ ㅇ ㅈ ㅊ ㅋ ㅌ ㅍ ㅎ'.split(' ');
  var LONE = { 'ㄲ': 'ㄱㄱ', 'ㄸ': 'ㄷㄷ', 'ㅃ': 'ㅂㅂ', 'ㅆ': 'ㅅㅅ', 'ㅉ': 'ㅈㅈ', 'ㄳ': 'ㄱㅅ', 'ㄵ': 'ㄴㅈ', 'ㄶ': 'ㄴㅎ', 'ㄺ': 'ㄹㄱ', 'ㄻ': 'ㄹㅁ', 'ㄼ': 'ㄹㅂ', 'ㄽ': 'ㄹㅅ', 'ㄾ': 'ㄹㅌ', 'ㄿ': 'ㄹㅍ', 'ㅀ': 'ㄹㅎ', 'ㅄ': 'ㅂㅅ',
    'ㅘ': 'ㅗㅏ', 'ㅙ': 'ㅗㅐ', 'ㅚ': 'ㅗㅣ', 'ㅝ': 'ㅜㅓ', 'ㅞ': 'ㅜㅔ', 'ㅟ': 'ㅜㅣ', 'ㅢ': 'ㅡㅣ' };
  function flat(s) { return String(s || '').normalize('NFC').toLowerCase().replace(/[\s·]+/g, ''); }
  function jamo(ch) {
    var c = ch.charCodeAt(0) - 0xac00;
    if (c < 0 || c > 11171) return LONE[ch] || ch;
    return CHO[Math.floor(c / 588)] + JUNG[Math.floor((c % 588) / 28)] + JONG[c % 28];
  }
  function spell(s) { return Array.from(s).map(jamo); }

  /* 추천어 하나를 견주기 좋게: f 붙여 쓴 글자, j 글자마다의 자모, h 띄어 쓴 낱말이 시작하는 자리 */
  function prepare(list) {
    return list.map(function (x) {
      var f = flat(x[0]); var heads = { 0: 1 }; var at = 0;
      String(x[0]).split(/[\s·]+/).forEach(function (w) { heads[at] = 1; at += flat(w).length; });
      return { w: x[0], n: x[1], k: x[2] || '', f: f, j: spell(f), h: heads,
        a: (x[3] || '').split(' ').filter(Boolean).map(function (y) { return spell(flat(y)).join(''); }) };
    });
  }
  /*
   * 친 글자에 맞는 추천어를 좋은 순서로.
   *   0 그 글자로 시작   1 다른 이름으로 시작(네이버 → NAVER)   2 뒤 낱말이 그 글자로 시작(영업 → B2B 영업)   3 가운데에 있음
   * 같은 자리면 공고에 많이 나오는 순서입니다. 친 글자와 똑같은 말은 보여 줄 까닭이 없어 뺍니다.
   */
  function rank(items, q, max, only) {
    var f = flat(q); if (!f) return [];
    var key = spell(f).join(''); var long = Array.from(f).length;
    var latin = /^[\x00-\x7f]+$/.test(f);   // 영문은 낱말 첫머리에서만 (「sk」에 Risk 가 뜨지 않게)
    var hits = [];
    items.forEach(function (o) {
      if (o.f === f || (only && o.k !== only)) return;
      var g = -1;
      for (var i = 0; i < o.j.length && g < 0; i += 1) {
        if (i && long < 2) break;
        if (o.j.slice(i, i + long + 1).join('').indexOf(key) === 0) g = i === 0 ? 0 : o.h[i] ? 2 : latin ? -1 : 3;
      }
      if (g !== 0 && o.a.some(function (a) { return a.indexOf(key) === 0; })) g = 1;
      if (g < 0) return;
      /* 「가」를 친 사람에게 「강남」보다 「가산」이 먼저: 글자까지 똑같이 시작하는 쪽을 앞에 둡니다 */
      hits.push({ o: o, g: g + (g === 1 || o.f.indexOf(f) >= 0 ? 0 : 0.5) });
    });
    hits.sort(function (x, y) { return x.g - y.g || y.o.n - x.o.n || x.o.f.length - y.o.f.length; });
    return hits.slice(0, max).map(function (x) { return x.o; });
  }
  root.sjSuggest = { prepare: prepare, rank: rank, flat: flat };
  if (typeof document === 'undefined') return;

  /* ── 화면 ─────────────────────────────────────────── */
  var q = document.getElementById('q');
  var top = document.querySelector('header.top');
  if (!q || !q.form || !top) return;
  /* 시험 중: 주소에 sugg=test 를 붙여 연 창에서만 켜집니다 (화면을 확인한 뒤 이 세 줄을 지웁니다) */
  try { if (/[?&]sugg=test/.test(location.search)) sessionStorage.setItem('sj_sugg', '1'); } catch (e) { /* 무시 */ }
  try { if (!sessionStorage.getItem('sj_sugg')) return; } catch (e) { return; }
  var companies = location.pathname.indexOf('/companies') === 0;
  var items = null; var loading = false; var box = null; var shown = []; var on = -1; var timer = null;

  function load() {
    if (items || loading) return;
    loading = true;
    fetch('/suggest.json').then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(function (d) { items = prepare(d); loading = false; if (document.activeElement === q && typed) show(); })
      .catch(function () { loading = false; });   // 다음에 검색창을 누르면 다시 받습니다
  }
  var typed = false;
  q.setAttribute('role', 'combobox');
  q.setAttribute('aria-autocomplete', 'list');
  q.setAttribute('aria-expanded', 'false');
  q.setAttribute('aria-controls', 'sugg');

  function isOpen() { return Boolean(box && !box.hidden); }
  function close() {
    clearTimeout(timer);
    if (box) box.hidden = true;
    on = -1; shown = [];
    q.setAttribute('aria-expanded', 'false');
    q.removeAttribute('aria-activedescendant');
  }
  /* 「서울 해외영」처럼 여러 낱말이면 먼저 전체로 찾고, 없으면 마지막 낱말만 완성합니다.
     그때는 앞 낱말과 함께 찾아도 나오는지 봐야 하므로 공고를 다 받아 둔 공고 목록에서만 합니다. */
  function pickWords(v) {
    var max = matchMedia('(max-width:560px)').matches ? 6 : 8;
    var hits = !companies && typeof root.sjHits === 'function' ? root.sjHits : null;
    var need = hits && hits('') ;          // 조건을 골랐으면 true
    var list = rank(items, v, need ? 30 : max, companies ? 'c' : '').map(function (o) { return o.w; });
    var m = /^(.*\S)\s+(\S+)$/.exec(v);
    if (!list.length && m && hits && hits('ready')) { need = true; list = rank(items, m[2], 16, '').filter(function (o) { return o.k !== 'c'; }).map(function (o) { return m[1] + ' ' + o.w; }); }
    if (!need) return list;
    var out = []; var t0 = Date.now();
    for (var i = 0; i < list.length && out.length < max && Date.now() - t0 < 120; i += 1) if (hits(list[i])) out.push(list[i]);
    return out;
  }
  /* 친 글자를 굵게 */
  function label(w, v) {
    var li = document.createDocumentFragment();
    var at = w.toLowerCase().indexOf(v.trim().toLowerCase());
    if (at < 0) { li.appendChild(document.createTextNode(w)); return li; }
    var end = at + v.trim().length; var b = document.createElement('b');
    b.textContent = w.slice(at, end);
    li.appendChild(document.createTextNode(w.slice(0, at))); li.appendChild(b); li.appendChild(document.createTextNode(w.slice(end)));
    return li;
  }
  /* 검색창 바로 아래. 폰에서는 칸이 좁아 화면 폭에 맞춰 넓힙니다 */
  function place() {
    var t = top.getBoundingClientRect(); var r = q.getBoundingClientRect(); var vw = document.documentElement.clientWidth;
    var w = Math.min(Math.max(r.width, 320), vw - 32);
    var left = Math.max(16, Math.min(r.left, vw - 16 - w));
    box.style.width = w + 'px'; box.style.left = (left - t.left) + 'px'; box.style.top = (r.bottom - t.top + 4) + 'px';
    var vv = window.visualViewport; var h = (vv ? vv.height + vv.offsetTop : window.innerHeight) - r.bottom - 12;
    box.style.maxHeight = Math.max(120, h) + 'px';
  }
  function show() {
    var v = q.value;
    if (!items || !v.trim()) { close(); return; }
    var list = pickWords(v);
    if (!list.length) { close(); return; }
    if (!box) {
      box = document.createElement('ul');
      box.id = 'sugg'; box.className = 'sugg'; box.setAttribute('role', 'listbox'); box.setAttribute('aria-label', '추천 검색어');
      box.addEventListener('mousedown', function (e) { e.preventDefault(); });   // 누르는 동안 검색창에서 벗어나지 않게
      box.addEventListener('click', function (e) { var li = e.target.closest('li'); if (li) choose(Number(li.getAttribute('data-i'))); });
      top.appendChild(box);
    }
    box.textContent = '';
    list.forEach(function (w, i) {
      var li = document.createElement('li');
      li.id = 'sugg-' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false'); li.setAttribute('data-i', i);
      li.appendChild(label(w, v)); box.appendChild(li);
    });
    shown = list; on = -1; box.hidden = false; box.scrollTop = 0;
    q.removeAttribute('aria-activedescendant'); q.setAttribute('aria-expanded', 'true');
    place();
  }
  function move(step) {
    var n = shown.length; var li = box.children;
    if (on >= 0) li[on].setAttribute('aria-selected', 'false');
    on = on < 0 ? (step > 0 ? 0 : n - 1) : on + step;
    if (on < 0 || on >= n) { on = -1; q.removeAttribute('aria-activedescendant'); return; }   // 끝을 넘으면 친 글자로 돌아갑니다
    li[on].setAttribute('aria-selected', 'true');
    q.setAttribute('aria-activedescendant', li[on].id);
    var r = li[on]; if (r.offsetTop < box.scrollTop) box.scrollTop = r.offsetTop; else if (r.offsetTop + r.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = r.offsetTop + r.offsetHeight - box.clientHeight;
  }
  function choose(i) {
    var w = shown[i]; if (!w) return;
    q.value = w; typed = false; close();
    if (companies) { q.dispatchEvent(new Event('input', { bubbles: true })); typed = false; close(); return; }
    q.form.querySelector('button[type=submit]').click();   // 돋보기를 누른 것과 똑같이
  }

  q.addEventListener('focus', load);
  q.addEventListener('input', function (e) {
    if (companies && !e.isTrusted) return;   // 위 choose 가 낸 신호
    typed = true; load(); clearTimeout(timer);
    if (!q.value.trim()) { close(); return; }
    timer = setTimeout(show, 60);
  });
  q.addEventListener('keydown', function (e) {
    /* 한글을 조합하는 중의 화살표·Enter 는 글자를 끝맺는 데 쓰입니다. 곧이어 한 번 더 들어오는 것만 봅니다 */
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!isOpen()) { if (e.key === 'ArrowDown' && q.value.trim()) { show(); if (isOpen()) e.preventDefault(); } return; }
      e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Enter') {
      if (isOpen() && on >= 0) { e.preventDefault(); choose(on); } else close();
    } else if (e.key === 'Escape' && isOpen()) { e.preventDefault(); e.stopPropagation(); close(); }   // 첫 Esc 는 추천어만 닫습니다
    else if (e.key === 'Tab') close();
  });
  q.form.addEventListener('submit', function () { typed = false; close(); }, true);
  q.addEventListener('blur', function () { typed = false; close(); });
  document.addEventListener('pointerdown', function (e) { if (isOpen() && e.target !== q && !box.contains(e.target)) close(); });
  window.addEventListener('resize', function () { if (isOpen()) place(); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { if (isOpen()) place(); });
  if (document.activeElement === q) load();
})(typeof window === 'undefined' ? globalThis : window);
