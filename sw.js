// Offline cache for the app shell (works on GitHub Pages under any sub-path).
const CACHE = 'inklab-v42';
const FILES = [
  './', 'index.html', 'css/style.css', 'manifest.webmanifest', 'icons/icon.svg',
  'js/app.js', 'js/board.js', 'js/follow.js', 'js/living.js', 'js/doodles.js',
  'js/circuit.js', 'js/numberline.js', 'js/topics.js', 'js/nets.js', 'js/sketch.js', 'js/handwriting.js', 'js/lexicon.js', 'js/mathkeys.js', 'js/quantum.js', 'js/algebra.js', 'js/chem.js', 'js/electro.js', 'js/paper.js', 'js/tools.js', 'js/fraction.js', 'js/cell.js', 'js/science.js', 'js/reveal.js',
  'models/sketchnet.json', 'models/sketchnet.bin', 'models/letternet.json', 'models/letternet.bin', 'vendor/matter.min.js', 'js/graph.js', 'js/mathparse.js', 'js/recognizer.js', 'js/shapes.js', 'js/solid.js', 'js/util.js', 'js/htr.js', 'js/trace.js', 'models/htr/config.json', 'models/symbols.json', 'models/htr/model.onnx', 'vendor/ort/ort.wasm.bundle.min.mjs',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// network first (so updates show up), cache as fallback
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== self.location.origin) return; // pictures / Wikipedia: straight to the network
  e.respondWith(
    fetch(e.request).then((r) => {
      const copy = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request))
  );
});
