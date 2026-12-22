// Сначала сеть, без сети — сохранённая копия. Работает и в метро.
const C = "salon-v6", F = ["./", "index.html", "local.js", "content.js", "cvgen.js", "app.js", "fonts.js", "pdfmake.min.js", "data.enc.json", "golos.woff2", "unbounded.woff2", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(C).then(c => c.addAll(F.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok && !e.request.url.includes("jobs.json")) { const x = r.clone(); caches.open(C).then(c => c.put(e.request, x)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("index.html"))));
});
