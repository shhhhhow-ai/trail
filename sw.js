// トレイル開拓 iPhone版: 地図タイル・写真・アプリの中身を端末から返す係
const BASE = new URL(self.registration.scope).pathname, KEY = p => location.origin + BASE + '__' + p;
const SRC = {pale: 'pale', hs: 'hillshademap', photo: 'seamlessphoto', dem5: 'dem5a_png', dem10: 'dem_png'};
const TILE = /^(pale|hs|photo|dem5|dem10)\/(\d{1,2}\/\d{1,7}\/\d{1,7}\.(?:png|jpg))$/;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const none = s => new Response('', {status: s});

let tilesP = null;
const tiles = () => tilesP || (tilesP = caches.open('tiles').catch(e => { tilesP = null; throw e; }));
async function tile(path) {
  const m = TILE.exec(path); if (!m) return none(404);
  let c = null, hit = null;
  try { c = await tiles(); hit = await c.match(KEY('gsi/' + path)); } catch (e) {}
  if (hit) return hit.headers.get('x-none') ? none(404) : hit;   // x-none は「地理院にも無い」の印
  const ab = new AbortController(), t = setTimeout(() => ab.abort(), 12000);
  try {
    const r = await fetch(`https://cyberjapandata.gsi.go.jp/xyz/${SRC[m[1]]}/${m[2]}`, {signal: ab.signal, credentials: 'omit', referrerPolicy: 'no-referrer'});
    if (r.status === 404) { if (c) await c.put(KEY('gsi/' + path), new Response('', {headers: {'x-none': '1'}})).catch(() => {}); return none(404); }
    const type = r.headers.get('content-type') || '';
    if (r.status !== 200 || !type.startsWith('image/')) return none(504);   // Wi-Fiのログイン画面などを保存しない
    const b = await r.arrayBuffer(); if (!b.byteLength) return none(504);
    const out = () => new Response(b, {headers: {'content-type': type}});
    let kept = false; if (c) try { await c.put(KEY('gsi/' + path), out()); kept = true; } catch (e) {}
    const res = out(); if (!kept) res.headers.set('x-unsaved', '1');
    return res;
  } catch (e) { return none(504); } finally { clearTimeout(t); }
}
async function appFile(req, name) {
  try {
    const on = await (await caches.open('meta')).match(KEY('active'));
    if (on) { const r = await (await caches.open(await on.text())).match(KEY('app/' + name)); if (r) return r; }
  } catch (e) {}
  return fetch(req);
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(BASE)) return;
  const p = u.pathname.slice(BASE.length);
  if (p.startsWith('gsi/')) return e.respondWith(tile(p.slice(4)));
  if (p.startsWith('photo/')) return e.respondWith(caches.open('photos').then(c => c.match(KEY(p))).then(r => r || none(404), () => none(404)));
  if (p === 'sw.js' || p === 'version.json' || p.startsWith('pack-') || u.searchParams.has('gate')) return;
  e.respondWith(appFile(e.request, p === '' || p === 'index.html' ? 'app.html' : p));
});
