// GRAFIS ACADEMY — офлайн-кэш.
// Оболочка (страница, настройки, тексты уроков) — сначала из сети, чтобы обновления приходили сразу; без сети — из кэша.
// Скрипты со хешем в имени и изображения — из кэша (они не меняются).
const SHELL = "ga-shell-v2";
const STATIC = "ga-static-v2";
const CORE = ["./", "index.html", "config.json", "manifest.webmanifest", "content/index.json", "content/media.json", "content/quizzes.json", "content/glossary.json", "content/videos.json"];
self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await c.addAll(CORE);
    try {
      const idx = await (await c.match("content/index.json")).json();
      await c.addAll(idx.sections.map((s) => `content/chapters/${s.id}.json`));
    } catch {}
    self.skipWaiting();
  })());
});
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== SHELL && k !== STATIC) await caches.delete(k);
  await self.clients.claim();
})()));
const isStatic = (u) => u.pathname.includes("/assets/") || u.pathname.includes("/media/") || u.pathname.includes("/icons/");
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  // Ролики видеотеки браузер загружает сам: Safari запрашивает их частями (Range), кэш такие ответы не хранит.
  if (e.request.headers.has("range") || u.pathname.includes("/video/")) return;
  if (isStatic(u)) {
    e.respondWith((async () => {
      const c = await caches.open(STATIC);
      const hit = await c.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(SHELL);
    try {
      const r = await fetch(e.request, { cache: "no-cache" });
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      const hit = await c.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      if (e.request.mode === "navigate") return (await c.match("index.html")) || Response.error();
      throw err;
    }
  })());
});
// Загрузить все изображения для полной офлайн-работы (по сообщению из приложения)
self.addEventListener("message", (e) => {
  if (e.data?.type !== "cache-all") return;
  e.waitUntil((async () => {
    const c = await caches.open(STATIC);
    const media = await (await fetch("content/media.json")).json();
    const urls = Object.values(media).flatMap((m) => [`media/o/${m.id}.png`].concat(m.p ? [`media/p/${m.id}.webp`] : []));
    let n = 0;
    for (const u of urls) { if (!(await c.match(u))) { try { const r = await fetch(u); if (r.ok) await c.put(u, r); } catch {} } n++; if (n % 50 === 0) e.source?.postMessage({ type: "cache-progress", n, total: urls.length }); }
    e.source?.postMessage({ type: "cache-progress", n: urls.length, total: urls.length });
  })());
});
