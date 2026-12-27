// Minimal Service Worker so Android Chrome installs the site as a PWA
// and adds it directly to Android's native Share Sheet for PDFs and photos.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // Pass all requests straight to the network so private Vault data is never cached offline.
});
