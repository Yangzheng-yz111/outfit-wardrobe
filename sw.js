// 我的衣橱 service worker —— 强制清缓存版
// 目的：iPad 主屏 PWA 会缓存旧页面导致更新不生效。此版本在激活时
// 清空所有旧缓存并注销自己，之后页面始终走网络，保证永远是最新版。
// 代价：放弃离线缓存（断网时打不开）。本应用数据在云端，在线使用，无影响。
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.claim())
  );
});
