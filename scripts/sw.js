// Service worker template. `npm run build` (scripts/build-sw.mjs) fills in
// VERSION, OCR_VERSION and FILES and writes it to dist/sw.js. Not used by `npm run dev`.
//
// Cache-first: the whole app is precached on install, so it opens instantly
// and works with no signal. A new deploy changes VERSION, the browser installs
// the new worker in the background, and it takes over on the next launch.
// The label reader (ocr/, about 8 MB) is cached on first use instead, in its own
// cache that survives app updates until the reader's files change.
const VERSION = '__VERSION__'
const FILES = __FILES__
const CACHE = `calorie-log-${VERSION}`
const OCR_CACHE = 'calorie-log-ocr-__OCR_VERSION__'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k.startsWith('calorie-log-') && k !== CACHE && k !== OCR_CACHE).map((k) => caches.delete(k)),
      ),
    ),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return
  if (url.pathname.includes('/ocr/')) {
    event.respondWith(
      caches.open(OCR_CACHE).then(async (cache) => {
        const hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true })
        if (hit) return hit
        const res = await fetch(req)
        if (res.ok) await cache.put(req, res.clone())
        return res
      }),
    )
    return
  }
  // Every page load is the single-page app (routing is in the #hash).
  const key = req.mode === 'navigate' ? './' : req
  event.respondWith(
    caches.open(CACHE).then((cache) => cache.match(key, { ignoreSearch: true, ignoreVary: true })).then((hit) => hit || fetch(req)),
  )
})
