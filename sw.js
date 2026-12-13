const release={"version":"8061b03d39292535c125e618","hashes":{"v-8061b03d39292535c125e618/app.js":"d807f667365dbcc1fecfc9494dee95c6b948a89aada438da0c3327ba803c1f8a","v-8061b03d39292535c125e618/boot.js":"2dcf94bdc8071e5c257b4b3b0bdd714518553aef7e36f8b82a75cc7a17a1f7ae","v-8061b03d39292535c125e618/catalog.js":"9bd199e8c644f3f167a189bf77ccfe66ef3c4b79ac8e80b3f4a68967c5c642e3","v-8061b03d39292535c125e618/db.js":"2502b5c05dac6250925e479790ad77d29990075d4f8a35d31c3d6a480c31d841","v-8061b03d39292535c125e618/fields.js":"e8f3acb5da1dfd7e89ebf6e33616988aea9cb67fbd18e5788891d5286e17bd67","v-8061b03d39292535c125e618/images.js":"39896793365c3c4abae75402c1fc40af5f7d41073c453cecb18e5abd7893b0a1","v-8061b03d39292535c125e618/provider.js":"3ed2b78b99148b0da23a34beb2c3da4028a7914649886cf6ac8f980f7370cbe2","v-8061b03d39292535c125e618/providers/mock.js":"921a8df957bfd8f6e69dd67a68bea4ebed7d2256b05e25a0fb77263ffb8b3f88","v-8061b03d39292535c125e618/providers/soft.js":"9a3efa9fc877e8db9d4b7be20e3702b4bd4f3b9f18662b9b18af4c2016b1cf9d","v-8061b03d39292535c125e618/quality.js":"a6eec3c95aab131f5c633a201c08469418a9ac31c4e9ac1c9da33a7e64dafc3b","v-8061b03d39292535c125e618/render.js":"7d72ab2e21ba113daaefa43a70d8e706971bce17f436db5c578abe58a192cb57","v-8061b03d39292535c125e618/sample.js":"c5588f939c158aa4cc6e399dfdeddc2729027f54a9a63145efa4b777c2a7fe74","v-8061b03d39292535c125e618/studio.js":"c334d33ef0541478b1737f6dac611738e90b56f207f03165558332c943dd39d2","v-8061b03d39292535c125e618/style.css":"7e18c385d75b05895a5e2d440031e97f04b527f71e3aeca9616fe0212ab1265b","v-8061b03d39292535c125e618/catalog-data.js":"57be9260dfe4c6d98492211c39e3c2750d33e964754796bbaba17f41239dda68","v-8061b03d39292535c125e618/180.png":"549bcb9c43f90976d038b783ea7ca1417a128edbf8235e44f97aacd98843b729","v-8061b03d39292535c125e618/192.png":"49ba4a8196d3cc28e1481d8d31ec070850cef56eb9e9ce2b9867d82d15c5d824","v-8061b03d39292535c125e618/512.png":"475ac415cb1c2668497ed5b1d9c6e07dfdae01da4abb4d4deb4a07efc16541d7","v-8061b03d39292535c125e618/manifest.webmanifest":"eeab6efd2c26535c28d2f7fbee29c5a02fba37e3442fb38d957378776188edd1","index.html":"8aa6295acf94cfea3dd4bbd39ea766bf7d23f04b41848af37065f8bd750172ef"}};
// Build prepends the expected bytes' SHA-256 list to this worker.
const scope = self.registration.scope;
const prefix = 'tutu-shell:' + encodeURIComponent(scope) + ':';
const current = prefix + release.version;
const metadata = prefix + 'state';
const url = (path) => new URL(path, scope).href;
const index = 'index.html';
async function verified(path) {
  const response = await fetch(url(path), { cache: 'no-store', redirect: 'error', credentials: 'omit' });
  if (response.status !== 200) throw Error('Missing shell file ' + path);
  const bytes = await response.clone().arrayBuffer();
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
  if (hash !== release.hashes[path]) throw Error('Mismatched release ' + path);
  const mime = response.headers.get('content-type') || '';
  if (
    (path.endsWith('.js') && !/javascript/i.test(mime)) ||
    (path.endsWith('.css') && !mime.includes('text/css')) ||
    (path === index && !mime.includes('text/html'))
  )
    throw Error('Invalid MIME ' + path);
  return response;
}
async function install() {
  // Each release has an isolated cache. No shared staging cache, no forced takeover.
  const existed = await caches.has(current);
  const cache = await caches.open(current);
  try {
    const page = await verified(index);
    for (const path of Object.keys(release.hashes)) {
      if (path !== index) await cache.put(url(path), await verified(path));
    }
    // Commit marker. Never insert an HTTP-cached homepage from another release.
    await cache.put(url(index), page);
  } catch (e) {
    if (!existed) await caches.delete(current);
    throw e;
  }
}
self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      const state = await caches.open(metadata);
      const previous = await (await state.match(url('active')))?.text();
      await state.put(url('active'), new Response(current));
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && ![current, previous, metadata].includes(key)) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(scope)) return;
  const path = req.url.slice(scope.length).split('?')[0] || index;
  if (!Object.hasOwn(release.hashes, path)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(current);
      const hit = await cache.match(url(path));
      if (hit) return hit;
      const response = await verified(path);
      if (path !== index) await cache.put(url(path), response.clone());
      return response;
    })(),
  );
});
