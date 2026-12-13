/* Renjana Sync — server perantara tablet <-> HP.
 * Developed by iartech
 *
 * Server ini TIDAK bisa membaca data: semua isi sudah dikunci (AES-GCM) di tablet/HP
 * dengan kata sandi pemantauan sebelum dikirim. Server hanya menyimpan data acak.
 *
 * Pengaturan di Cloudflare (Settings → Variables and Secrets / Bindings):
 *   SYNC           : KV namespace binding (wajib)
 *   ALLOWED_HASH   : Secret — "kode izin server" yang tampil di Setelan tablet (wajib)
 *   ALLOWED_ORIGIN : (opsional) alamat aplikasi, default https://iarttech.github.io
 */
const MAX_CHUNK = 5 * 1024 * 1024; // 5 MB per potongan data
const MAX_OP = 1024 * 1024;        // 1 MB per permintaan dari HP
const MAX_PENDING = 200;           // batas antrean permintaan
const OP_TTL = 60 * 60 * 24 * 30;  // permintaan yang tidak diambil tablet hilang sendiri setelah 30 hari

function hex(buf) { return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join(''); }
function b64(buf) { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
function sameStr(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
async function readLimited(req, max) {
  const len = Number(req.headers.get('Content-Length') || 0);
  if (len > max) return null;
  const buf = await req.arrayBuffer();
  return buf.byteLength > max || buf.byteLength === 0 ? null : buf;
}

export default {
  async fetch(req, env) {
    const allowOrigin = (env.ALLOWED_ORIGIN || 'https://iarttech.github.io').trim();
    const origin = req.headers.get('Origin') || '';
    const base = {
      'Access-Control-Allow-Origin': allowOrigin,
      'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    };
    const H = (body, status = 200, extra = {}) => new Response(body, { status, headers: { ...base, ...extra } });

    if (origin && origin !== allowOrigin) return H('Origin tidak diizinkan', 403);
    if (req.method === 'OPTIONS') return H(null, 204);
    if (!env.SYNC || !env.ALLOWED_HASH) return H('Server belum diatur (SYNC / ALLOWED_HASH)', 503);

    // Token wajib. Server hanya menyimpan sidik jari (SHA-256) token, bukan tokennya.
    const m = (req.headers.get('Authorization') || '').match(/^Bearer ([a-f0-9]{64})$/);
    if (!m) return H('Tidak diizinkan', 401);
    const got = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(m[1])));
    if (!sameStr(got, String(env.ALLOWED_HASH).trim().toLowerCase())) return H('Tidak diizinkan', 401);

    const url = new URL(req.url), p = url.pathname;
    let mm;

    // Potongan data dari tablet (index, master, d20261214, ...)
    if ((mm = p.match(/^\/c\/([a-z0-9-]{1,40})$/))) {
      const key = 'c:' + mm[1];
      if (req.method === 'GET') {
        const v = await env.SYNC.get(key, 'arrayBuffer');
        return v ? H(v, 200, { 'Content-Type': 'application/octet-stream' }) : H('Tidak ada', 404);
      }
      if (req.method === 'PUT') {
        const b = await readLimited(req, MAX_CHUNK);
        if (!b) return H('Ukuran tidak valid', 413);
        await env.SYNC.put(key, b);
        return H('ok');
      }
    }

    // Antrean permintaan perubahan dari HP
    if (p === '/ops') {
      if (req.method === 'GET') {
        const l = await env.SYNC.list({ prefix: 'op:', limit: MAX_PENDING });
        const out = [];
        for (const k of l.keys) {
          const v = await env.SYNC.get(k.name, 'arrayBuffer');
          if (v) out.push({ id: k.name.slice(3), data: b64(v) });
        }
        return H(JSON.stringify(out), 200, { 'Content-Type': 'application/json' });
      }
      if (req.method === 'POST') {
        const id = url.searchParams.get('id') || '';
        if (!/^[a-zA-Z0-9-]{8,64}$/.test(id)) return H('ID tidak valid', 400);
        const l = await env.SYNC.list({ prefix: 'op:', limit: MAX_PENDING });
        if (l.keys.length >= MAX_PENDING) return H('Antrean penuh. Nyalakan internet tablet dulu.', 429);
        const b = await readLimited(req, MAX_OP);
        if (!b) return H('Ukuran tidak valid', 413);
        await env.SYNC.put('op:' + id, b, { expirationTtl: OP_TTL });
        return H('ok');
      }
    }
    if ((mm = p.match(/^\/ops\/([a-zA-Z0-9-]{8,64})$/)) && req.method === 'DELETE') {
      await env.SYNC.delete('op:' + mm[1]);
      return H('ok');
    }

    // Hapus semua data di server (dari Setelan tablet)
    if (p === '/all' && req.method === 'DELETE') {
      let cursor;
      do {
        const l = await env.SYNC.list({ cursor });
        for (const k of l.keys) await env.SYNC.delete(k.name);
        cursor = l.list_complete ? undefined : l.cursor;
      } while (cursor);
      return H('ok');
    }

    return H('Tidak ditemukan', 404);
  },
};
