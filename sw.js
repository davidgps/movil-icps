const CACHE_NAME = 'icps-terreno-v4';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
```[cite: 1]

2. **Revisa `manifest.json`:**
```json
{
  "name": "ICPS Terreno",
  "short_name": "ICPS",
  "start_url": "./index.html",
  "scope": "./",
  "display": "standalone",
  "background_color": "#0B1120",
  "theme_color": "#0B1120",
  "icons": [
    {
      "src": "icono-icps.png",
      "sizes": "192x192",
      "type": "image/png"
    },
    {
      "src": "icono-icps.png",
      "sizes": "512x512",
      "type": "image/png"
    }
  ]
}