/*
 * Service worker: приложение работает без интернета и без запущенного ноутбука.
 * После первого открытия файлы сохраняются на телефоне.
 *  - Страница: сначала сеть (чтобы получать обновления), без сети — из кеша.
 *  - Скрипты/стили/иконки: из кеша (у сборки Vite имена с хешем, они не меняются).
 * Данные расходов хранятся в localStorage и сюда не относятся.
 */
// Оба значения подставляет scripts/postbuild.mjs после сборки:
// версия кеша меняется с каждой сборкой, список — все файлы приложения (включая экраны, грузящиеся по требованию).
const CACHE = 'relocate-spend-__BUILD__';
const PRECACHE = ['./', './index.html' /* __PRECACHE__ */];

// Во время выкладки вместо файла сборки может прийти страница (HTML) — такой ответ нельзя ни отдавать, ни хранить
const isAsset = (url) => new URL(url, self.location.href).pathname.includes('/assets/');
const usable = (url, response) =>
  response.ok && !(isAsset(url) && (response.headers.get('content-type') ?? '').includes('text/html'));

async function precache(cache, url) {
  let response = await fetch(url);
  // Испорченная копия могла остаться в кеше браузера — берём файл заново, мимо него
  if (!usable(url, response)) response = await fetch(url, { cache: 'reload' });
  // Установка не удалась — работает прежний service worker, браузер попробует снова
  if (!usable(url, response)) throw new Error(`precache: ${url} (${response.status})`);
  await cache.put(url, response);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.all(PRECACHE.map((url) => precache(cache, url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Чужие адреса (Supabase, PostHog) и version.json (проверка обновлений) — всегда напрямую в сеть
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.endsWith('/version.json')) return;

  // Переходы по страницам приложения (SPA): сеть → кеш index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html')),
    );
    return;
  }

  // Ресурсы: кеш → сеть (с сохранением в кеш)
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        (cached && usable(request.url, cached) ? cached : undefined) ??
        fetch(request).then((response) => {
          if (usable(request.url, response)) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
