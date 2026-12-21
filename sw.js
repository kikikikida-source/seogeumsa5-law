/* 서금사5구역 법전 서비스워커 — 오프라인에서도 법전이 열리도록 자산·데이터를 캐시 */
const VERSION = 'sg5law-v1-529';
const CACHE = VERSION;
const DATA_URL = './data/charter-law.json?v=527';
const ASSETS = [
  './',
  './index.html',
  './css/app.css?v=10',
  './js/app.js?v=9',
  './manifest.json',
  DATA_URL,
  './assets/icon-64.png',
  './assets/icon-192.png?v=3',
  './assets/icon-512.png?v=3',
  './assets/icon-maskable-192.png?v=3',
  './assets/icon-maskable-512.png?v=3',
  './assets/apple-touch-icon.png?v=3'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(ASSETS.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.indexOf('sg5law-') === 0 && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 법전 데이터: 버전 쿼리를 붙인 캐시 키로 캐시 우선
  if (url.pathname.endsWith('/data/charter-law.json')) {
    event.respondWith(
      caches.match(DATA_URL).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(DATA_URL, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // 페이지 이동: 네트워크 우선, 오프라인이면 캐시된 index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // 앱 설치 안내(네비게이션·매니페스트는 항상 최신 확인)
  if (url.pathname.endsWith('/manifest.json')) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // 정적 자산: 캐시 우선 + 뒤에서 갱신
  event.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
