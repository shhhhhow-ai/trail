// アプリの中身(暗号化した1ファイル)を取ってきて、合言葉で開き、端末に入れる。最初の画面と更新ボタンの両方が使う
window.TrailPack = (() => {
  const BASE = new URL('./', location.href).pathname, KEY = p => location.origin + BASE + '__' + p;
  const clean = s => String(s).normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
  const latest = async () => { const r = await fetch('version.json', {cache: 'no-store'}); if (!r.ok) throw new Error('net'); return r.json(); };
  async function read(r, size, cb) {
    if (!r.body) return new Uint8Array(await r.arrayBuffer());
    const rd = r.body.getReader(), parts = []; let n = 0;
    for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); n += value.length; if (cb && size) cb(Math.min(99, Math.floor(n / size * 100))); }
    const a = new Uint8Array(n); let o = 0; for (const p of parts) { a.set(p, o); o += p.length; } return a;
  }
  async function install(v, code, cb) {
    const r = await fetch(v.file, {cache: 'no-store'}); if (!r.ok) throw new Error('net');
    const d = await read(r, v.size, cb); if (d.length !== v.size) throw new Error('net');
    const k0 = await crypto.subtle.importKey('raw', new TextEncoder().encode(clean(code)), 'PBKDF2', false, ['deriveKey']);
    const k = await crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: d.slice(0, 16), iterations: 600000}, k0, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
    let z; try { z = await crypto.subtle.decrypt({name: 'AES-GCM', iv: d.slice(16, 28)}, k, d.slice(28)); } catch (e) { throw new Error('code'); }
    const b = await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = new DataView(b).getUint32(0), list = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
    const name = 'app-' + v.v + '-' + Date.now(), c = await caches.open(name); let o = 4 + n;
    for (const f of list) { await c.put(KEY('app/' + f.n), new Response(new Uint8Array(b, o, f.l), {headers: {'content-type': f.t}})); o += f.l; }
    await (await caches.open('meta')).put(KEY('active'), new Response(name));   // 全部入ってから切り替える
    localStorage.setItem('trail-code', clean(code));
    for (const q of await caches.keys()) if (q.startsWith('app-') && q !== name) await caches.delete(q);
  }
  const active = async () => { const r = await (await caches.open('meta')).match(KEY('active')); return !!r && (await caches.has(await r.text())); };
  return {KEY, clean, latest, install, active};
})();
