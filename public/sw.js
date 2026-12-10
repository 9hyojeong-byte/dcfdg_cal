// 캐시 이름을 바꾸면 activate 단계에서 예전 캐시(pgal-cal-v1 등)를 모두 지운다.
const CACHE_NAME = 'pgal-cal-v2';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network-first: 항상 서버에서 최신 파일을 먼저 받고, 인터넷이 끊겼을 때만 캐시를 쓴다.
// (예전엔 stale-while-revalidate라서 앱을 열면 지난번 파일·데이터가 먼저 보였다.)
// Supabase 같은 다른 출처 요청은 아예 건드리지 않아서 일정 데이터는 늘 최신이다.
self.addEventListener('fetch', (e) => {
  const request = e.request;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;

  e.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        // 오프라인에서 페이지를 열면 마지막으로 받아둔 첫 화면이라도 보여준다.
        if (request.mode === 'navigate') {
          const home = await caches.match('/');
          if (home) return home;
        }
        return Response.error();
      })
  );
});
