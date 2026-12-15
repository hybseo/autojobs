/*
 * 알림 전용 서비스 워커
 * =====================================================================
 * 하는 일은 딱 둘입니다. 알림이 오면 보여 주고, 알림을 누르면 해당 주소를 엽니다.
 *
 * 하지 않는 일: 페이지나 공고를 저장(캐시)하지 않습니다. fetch 처리도 없습니다.
 * 그래서 예전에 서비스 워커를 넣지 않았던 이유(폰에 옛 화면이 남아 마감된
 * 공고에 지원하는 일)와 부딪히지 않습니다. 이 파일에 fetch·caches 를 더하지 마세요.
 * 알림을 켠 사람의 브라우저에만 등록됩니다(public/member.js 의 enablePush).
 */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
  var title = data.title || 'SEARCHJOB';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || '새 소식이 있습니다.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    // 「//다른사이트」 처럼 슬래시 두 개로 시작하면 바깥 사이트로 나가므로 막습니다 (2026-12-16 점검).
    data: { url: typeof data.url === 'string' && data.url.charAt(0) === '/' && data.url.charAt(1) !== '/' && data.url.charAt(1) !== '\\' ? data.url : '/my/' },
  }));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || '/my/';
  var full = new URL(url, self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    // 이미 열린 서치잡 탭이 있으면 그 탭을 앞으로 가져와 해당 주소로 보냅니다.
    // 주소 이동이 막히거나 실패하면(탭이 알림 담당이 아닐 때 등) 새 창으로 엽니다.
    for (var i = 0; i < list.length; i += 1) {
      var c = list[i];
      if (c.url.indexOf(self.location.origin) === 0 && 'focus' in c) {
        return c.focus().then(function (w) {
          return (w && 'navigate' in w) ? w.navigate(full) : self.clients.openWindow(full);
        }).catch(function () { return self.clients.openWindow(full); });
      }
    }
    return self.clients.openWindow(full);
  }).catch(function () { return self.clients.openWindow(full); }));
});
