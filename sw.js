// Всё нужное лежит в телефоне: запуск мгновенный и без интернета. Чтобы выпустить версию, меняй V здесь и ?v= в index.html и manifest.
const V = "23", C = "salon-v" + V, Q = "?v=" + V;
const SHELL = ["./", "index.html", "local.js" + Q, "content.js" + Q, "cvgen.js" + Q, "salons.js" + Q, "braid.js" + Q, "app.js" + Q, "manifest.webmanifest" + Q, "data.enc.json"];
const BIG = ["pdfmake.min.js?v=1", "roboto.js?v=1", "icon-192.png?v=10", "icon-512.png?v=10"]; // переходят из прошлой версии без новой загрузки
self.addEventListener("install", e => e.waitUntil((async () => {
  const c = await caches.open(C); await c.addAll(SHELL.map(f => new Request(f, { cache: "reload" })));
  await Promise.all(BIG.map(async f => { const old = await caches.match(f, { ignoreSearch: true }); return old ? c.put(f, old) : c.add(f); }));
  await self.skipWaiting();
})()));
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== C) await caches.delete(k);
  await self.clients.claim(); for (const w of await self.clients.matchAll()) w.postMessage({ v: V });
})()));
const put = (r, x) => { if (x.ok) { const y = x.clone(); caches.open(C).then(c => c.put(r, y)); } return x; };
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url); if (r.method !== "GET" || u.origin !== location.origin || u.pathname.endsWith("jobs.json")) return;
  if (r.mode !== "navigate" && u.searchParams.has("v")) return e.respondWith(caches.match(r).then(x => x || fetch(r).then(y => put(r, y)).catch(() => caches.match(r, { ignoreSearch: true }))));
  // Страница открывается сразу с телефона. Новая версия приходит вместе с новым sw.js, он сам перезапустит приложение
  if (r.mode === "navigate") return e.respondWith(caches.match("index.html").then(x => x || fetch(r.url, { cache: "no-cache" })));
  e.respondWith(fetch(r, { cache: "no-cache" }).then(x => put(r, x)).catch(() => caches.match(r, { ignoreSearch: true })));
});
