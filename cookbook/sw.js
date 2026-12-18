/* Cookbook service worker, v2. A recipe shared to the installed app (Android's share sheet) arrives as a POST: its words
   go into the address and any files wait in a cache, then the app opens Add with them. Everything else is offline.js. */
const SHARED = 'tds:cookbook:shared';
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'POST' || url.pathname !== new URL(self.registration.scope).pathname || !url.searchParams.has('share-target')) return;
  event.respondWith((async () => {
    const back = new URLSearchParams();
    try {
      const data = await event.request.formData();
      for (const name of ['title', 'text', 'url']) { const value = data.get(name); if (typeof value === 'string' && value.trim()) back.set(name, value); }
      const files = data.getAll('file').filter(file => typeof file !== 'string' && file.size);
      if (files.length) {
        await caches.delete(SHARED);
        const cache = await caches.open(SHARED);
        await Promise.all(files.map((file, index) => cache.put(new URL(`shared/${index}`, self.registration.scope).href, new Response(file, { headers: { 'content-type': file.type || 'application/octet-stream', 'x-name': encodeURIComponent(file.name || `shared-${index}`) } }))));
        back.set('shared', String(files.length));
      }
    } catch { /* Nothing readable came; the app simply opens. */ }
    return Response.redirect(new URL(`./${back.size ? `?${back}` : ''}`, self.registration.scope).href, 303);
  })());
});
importScripts('../app-kit/offline.js');
