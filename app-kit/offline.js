/* Shared by each app's sw.js. The newest files always win. The kept copy is used only when there is no internet or it is very slow. */
const APP = new URL(self.registration.scope).pathname;
const CACHE = `tds:${APP}`;
const SLOW = 4000;
const ours = address => { const url = new URL(address); return url.origin === location.origin && (url.pathname.startsWith(APP) || url.pathname.includes('/app-kit/') || url.pathname.endsWith('/tds-storage.js')); };

const fresh = async url => {
  const response = await fetch(url, { cache: 'no-cache', credentials: 'same-origin' });
  if (response.ok && !response.redirected) (await caches.open(CACHE)).put(url, response.clone()).catch(() => {});
  return response;
};
const kept = async url => (await caches.open(CACHE)).match(url, { ignoreSearch: true });

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
  event.waitUntil(Promise.allSettled((event.data?.keep ?? []).filter(ours).map(async url => (await kept(url)) || fresh(url))));
});
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !ours(request.url)) return;
  const url = request.url.split('#')[0];
  const network = fresh(url);
  event.waitUntil(network.catch(() => {}));
  event.respondWith((async () => {
    const slow = new Promise(resolve => { setTimeout(resolve, SLOW); }).then(() => kept(url));
    const first = await Promise.race([network.catch(() => null), slow]);
    return first ?? await kept(url) ?? network;
  })());
});
