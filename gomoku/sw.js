const CACHE_NAME = 'naiwa-gomoku-v3';
const ASSETS = [
    './',
    './index.html',
    './styles.css',
    './game.js',
    './ai.js',
    './app.js',
    './manifest.json',
    './icon.svg',
    './icon-192.png',
    './icon-512.png',
    './pieces/black.png',
    './pieces/white.png',
    './pieces/face-1-black.png',
    './pieces/face-1-white.png',
    './pieces/face-2-black.png',
    './pieces/face-2-white.png',
    './pieces/face-3-black.png',
    './pieces/face-3-white.png'
];

// 安装Service Worker
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                console.log('Caching app assets');
                return cache.addAll(ASSETS);
            })
            .then(() => {
                return self.skipWaiting();
            })
    );
});

// 激活Service Worker
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((cacheNames) => {
                return Promise.all(
                    cacheNames
                        .filter((name) => name !== CACHE_NAME)
                        .map((name) => caches.delete(name))
                );
            })
            .then(() => {
                return self.clients.claim();
            })
    );
});

// 拦截网络请求：只管 /gomoku/ 自己这一层
//  /api/online、../cloud/name-bind.js、../site-adapt.* 一律放行，不缓存、不串主站
const SCOPE = '/gomoku/';
self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    let url;
    try { url = new URL(req.url); } catch (e) { return; }
    if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;

    // 棋子图片走「网络优先」：以后把 pieces/ 下任意一张换成别的东西，
    // 刷新一次就生效，不用手动清 Service Worker；断网时回落到旧缓存。
    if (url.pathname.indexOf('/pieces/') >= 0) {
        event.respondWith(
            fetch(req).then((res) => {
                if (res && res.ok) {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
                }
                return res;
            }).catch(() => caches.match(req))
        );
        return;
    }

    event.respondWith(
        caches.match(req).then((response) => response || fetch(req).then((res) => {
            if (!res || res.status !== 200 || res.type !== 'basic') return res;
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
            return res;
        }).catch(() => caches.match('./index.html')))
    );
});
