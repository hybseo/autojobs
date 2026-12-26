/*
 * 공고별 조회·원문 이동 횟수 (2026-12-26 대표님 승인)
 * ------------------------------------------------------------
 * 「어느 회사 공고를 몇 번 보고, 몇 번 회사 채용페이지로 넘어갔나」를 날짜별 합계로만 셉니다.
 * 보내는 것: 종류(v 조회 · c 원문 이동), 공고 번호, 회사 코드. 그 밖에는 아무것도 보내지 않습니다.
 * 회원 번호·접속 주소·브라우저 정보는 저장하지 않습니다(worker/index.js hit).
 *
 * 같은 창에서 같은 공고는 한 번만 셉니다. 새로고침·뒤로가기로 숫자가 부풀지 않게 하려는 것입니다.
 * 화면을 자동으로 도는 프로그램(webdriver)은 세지 않습니다.
 */
(function () {
  if (navigator.webdriver || !navigator.sendBeacon) return;
  function once(t, j) {
    var k = 'sj_h_' + t + '_' + j;
    try { if (sessionStorage.getItem(k)) return false; sessionStorage.setItem(k, '1'); } catch (e) { /* 저장 못 하면 그냥 셉니다 */ }
    return true;
  }
  function send(t, j, c) {
    if (!j || !c || !once(t, j)) return;
    try { navigator.sendBeacon('/api/hit', new Blob([JSON.stringify({ t: t, j: j, c: c })], { type: 'application/json' })); } catch (e) { /* 무시 */ }
  }
  var page = document.querySelector('main.jobpage[data-j]');
  if (page) {
    // 1.5초 이상 화면에 떠 있어야 조회로 칩니다.
    var timer = null;
    var arm = function () {
      if (document.visibilityState === 'visible') {
        if (!timer) timer = setTimeout(function () { send('v', page.getAttribute('data-j'), page.getAttribute('data-c')); }, 1500);
      } else if (timer) { clearTimeout(timer); timer = null; }
    };
    document.addEventListener('visibilitychange', arm);
    arm();
  }
  function onClick(e) {
    if (e.type === 'auxclick' && e.button !== 1) return;
    var a = e.target && e.target.closest ? e.target.closest('a') : null;
    if (!a) return;
    if (a.classList.contains('bare') && a.getAttribute('data-j')) send('c', a.getAttribute('data-j'), a.getAttribute('data-c'));
    else if (page && a.classList.contains('go') && page.contains(a)) send('c', page.getAttribute('data-j'), page.getAttribute('data-c'));
  }
  document.addEventListener('click', onClick, true);
  document.addEventListener('auxclick', onClick, true);
})();
