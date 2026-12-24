// 我的衣橱 service worker：缓存静态资源，支持离线打开
const CACHE = "wardrobe-v5";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./insights.js",
  "./fonts/cormorant-garamond-500.ttf",
  "./fonts/cormorant-garamond-600.ttf",
  "./fonts/pt-sans-400.ttf",
  "./fonts/pt-sans-700.ttf",
  "./fonts/source-code-pro-500.ttf",
  "./fonts/source-code-pro-600.ttf",
  "./images/hero_engraving_wardrobe.jpg",
  "./images/dark_plate_silhouette.jpg",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  // 网络优先：先拿最新，成功则更新缓存；断网才回退缓存
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const clone = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, clone));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
