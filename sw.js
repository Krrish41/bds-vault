// Written by portal-core/portal_build.py. Do not edit here.
const KEEP = 'bds.hub';
const OLD = /^(?:surgery|medicine-pro|pathology-pro|omr_pro|omfs_pro|ortho_pro|pedo_pro|perio_pro|prosthodontics_pro)/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(names => Promise.all(names.filter(n => OLD.test(n)).map(n => caches.delete(n)))).then(() => self.clients.claim())
));

const save = (request, answer) => {
  if (answer && answer.ok) { const copy = answer.clone(); caches.open(KEEP).then(c => c.put(request, copy)).catch(() => {}); }
  return answer;
};

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), home = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || !url.href.startsWith(home.href) || /\.(pdf|md)$/.test(url.pathname)) return;
  if (e.request.mode === 'navigate') {
    const page = new Request(home.href);
    const fresh = fetch(e.request).then(a => save(page, a));
    const late = new Promise((_, no) => setTimeout(no, 5000));
    e.respondWith(Promise.race([fresh, late]).catch(() => caches.match(page).then(kept => kept || fresh)));
    return;
  }
  if (url.search.startsWith('?v=') || /\.(woff2|png|jpe?g|webp|svg)$/.test(url.pathname)) {
    e.respondWith(caches.match(e.request).then(kept => kept || fetch(e.request).then(a => save(e.request, a))));
  }
});
