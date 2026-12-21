// GRAFIS ACADEMY — офлайн-кэш: оболочка и учебные материалы при первом запуске, изображения по мере просмотра.
const V = "ga-v1";
const CORE = ["./", "index.html", "manifest.webmanifest", "content/index.json", "content/media.json", "content/quizzes.json", "content/glossary.json"];
self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    await c.addAll(CORE);
    const idx = await (await c.match("content/index.json")).json();
    await c.addAll(idx.sections.map((s) => `content/chapters/${s.id}.json`));
    self.skipWaiting();
  })());
});
self.addEventListener("activate", (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== V) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(V);
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      if (e.request.mode === "navigate") return (await c.match("index.html")) || Response.error();
      throw err;
    }
  })());
});
// Загрузить все изображения для полной офлайн-работы (по сообщению из приложения)
self.addEventListener("message", (e) => {
  if (e.data?.type !== "cache-all") return;
  e.waitUntil((async () => {
    const c = await caches.open(V);
    const media = await (await fetch("content/media.json")).json();
    const urls = Object.values(media).flatMap((m) => [`media/o/${m.id}.png`].concat(m.p ? [`media/p/${m.id}.webp`] : []));
    let n = 0;
    for (const u of urls) { if (!(await c.match(u))) { try { const r = await fetch(u); if (r.ok) await c.put(u, r); } catch {} } n++; if (n % 50 === 0) e.source?.postMessage({ type: "cache-progress", n, total: urls.length }); }
    e.source?.postMessage({ type: "cache-progress", n: urls.length, total: urls.length });
  })());
});
