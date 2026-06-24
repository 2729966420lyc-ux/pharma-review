const CACHE_VERSION = 'pharma-review-v3';

const PRECACHE_URLS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './data.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './第04章-中枢神经-交互复习.html',
  './lib/smiles-drawer/smiles-drawer.min.js',
  './lib/rdkit/RDKit_minimal.js',
  './lib/rdkit/RDKit_minimal.wasm',
  './chapters/第04章-中枢神经系统药物.html',
  './chapters/第04章-中枢神经系统药物.pdf',
  './chapters/第05章-外周神经系统药物.html',
  './chapters/第05章-外周神经系统药物.pdf',
  './chapters/第06章-循环系统药物.html',
  './chapters/第06章-循环系统药物.pdf',
  './chapters/第07章-消化系统药物.html',
  './chapters/第07章-消化系统药物.pdf',
  './chapters/第08章-解热镇痛非甾体抗炎抗痛风药.html',
  './chapters/第08章-解热镇痛非甾体抗炎抗痛风药.pdf',
  './chapters/第09章-抗肿瘤药.html',
  './chapters/第09章-抗肿瘤药.pdf',
  './chapters/第10章-抗生素.html',
  './chapters/第10章-抗生素.pdf',
  './chapters/第11章-合成抗菌药及其他抗感染药.html',
  './chapters/第11章-合成抗菌药及其他抗感染药.pdf',
  './chapters/第12章-降血糖药骨质疏松症治疗药物及利尿药.html',
  './chapters/第12章-降血糖药骨质疏松症治疗药物及利尿药.pdf',
  './chapters/第13章-激素类药物.html',
  './chapters/第13章-激素类药物.pdf',
  './chapters/第14章-维生素.html',
  './chapters/第14章-维生素.pdf'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const network = fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
