/* Renjana Coffee — Kasir Offline
 * Developed by iartech
 * Semua data tersimpan di tablet (IndexedDB). Hanya bila owner mengaktifkan "Pantau dari HP",
 * data dikirim ke server Cloudflare milik owner dalam keadaan terkunci (AES-GCM) — server tidak bisa membacanya.
 */
'use strict';
(function () {
  const APP_VER = '1.14.0';
  let DB_NAME = 'renjana-kasir'; const DB_VER = 3; // di HP pemantau memakai 'renjana-pantau' (salinan)
  const STORES = ['meta', 'users', 'bahan', 'menu', 'trx', 'kas', 'mutasi', 'shift', 'pelanggan'];
  const MEM = ['meta', 'users', 'bahan', 'menu', 'shift', 'pelanggan']; // data kecil, disimpan di memori. trx/kas/mutasi dibaca dari database sesuai kebutuhan.
  const IDX = { trx: ['ts', 'shiftId'], kas: ['ts', 'shiftId'], mutasi: ['ts', 'bahanId', 'ref'] };
  const IDLE_MS = 15 * 60 * 1000;
  const KAS_MASUK = ['Modal Tambahan', 'Pendapatan Lain', 'Lainnya'];
  const KAS_KELUAR = ['Belanja Bahan', 'Bayar Penitip', 'Gaji / Upah', 'Makan Karyawan', 'Listrik & Air', 'Sewa', 'Gas', 'Perlengkapan', 'Peralatan / Aset', 'Operasional Lain', 'Prive / Ambil Owner'];
  const NON_OPEX = ['Belanja Bahan', 'Bayar Penitip', 'Peralatan / Aset', 'Prive / Ambil Owner'];
  const PINDAH = 'Pindah Dana'; // perpindahan uang antar akun (tunai <-> rekening), bukan pemasukan/biaya
  const KELUAR_RUGI = ['opname', 'rusak', 'pakai']; // jenis mutasi yang dihitung sebagai selisih/rugi stok; 'retur' tidak
  const NAV = [
    ['kasir', 'Kasir', 'cup', 'all'], ['trx', 'Transaksi', 'receipt', 'all'], ['member', 'Pelanggan', 'users', 'all'], ['kas', 'Kas', 'cash', 'all'], ['stok', 'Stok', 'box', 'all'],
    ['menu', 'Menu', 'list', 'owner'], ['laporan', 'Laporan', 'chart', 'owner'], ['setelan', 'Setelan', 'sliders', 'owner'],
  ];
  const NUM_KEYS = ['ts', 'utang', 'dibayar', 'stok', 'min', 'harga', 'qty', 'subtotal', 'diskon', 'total', 'hpp', 'bayar', 'kembali', 'jumlah', 'nilai', 'modalAwal', 'openTs', 'closeTs',
    'expected', 'fisik', 'selisih', 'cups', 'vUsed', 'visits', 'lastTs', 'cupMember', 'diskonMember', 'stampAfter', 'vAvailAfter', 'target', 'pct', 'prevHarga', 'n', 'tunai', 'non', 'masuk', 'keluar', 'fails', 'until', 'setAt', 'voidTs', 'batalTs', 'maxDiskon', 'val', 'approvedPct', 'urut'];

  const ICONS = {
    cup: '<path d="M5 9h11v4.5A5.5 5.5 0 0 1 10.5 19h0A5.5 5.5 0 0 1 5 13.5z"/><path d="M16 10.5h1.2a2.6 2.6 0 0 1 0 5.2H15.6"/><path d="M8.5 3.5c0 1.6 1.2 1.6 1.2 3.2M12 3.5c0 1.6 1.2 1.6 1.2 3.2"/><path d="M4 21.5h14"/>',
    receipt: '<path d="M6 2.5h12v19l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z"/><path d="M9 7.5h6M9 11.5h6M9 15.5h3.5"/>',
    cash: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v.01M18 14.5v.01"/>',
    box: '<path d="M3.5 7.5 12 3.2l8.5 4.3v9L12 20.8l-8.5-4.3z"/><path d="M3.5 7.5 12 11.8l8.5-4.3M12 11.8v9"/>',
    list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
    chart: '<path d="M3 20.5h18"/><path d="M6.5 16.5v-5M11 16.5V5.5M15.5 16.5v-8M20 16.5V12"/>',
    sliders: '<path d="M4 6.5h9M17 6.5h3M4 12h3M11 12h9M4 17.5h11M19 17.5h1"/><circle cx="15" cy="6.5" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17.5" r="2"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10.5" rx="2.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.6c2.6.2 4.4 1.9 5 4.9"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.6-4.6"/>',
    leaf: '<path class="fill" d="M20 3.5C11 3.6 4.6 8.8 4.6 15.8c0 1.7.4 3.1 1 4.2 1.2-6 5.2-10.4 10.4-12.6-4.4 3.1-7.4 7.2-8.6 12.3C15.6 20 20.8 13 20 3.5z"/>',
  };
  function ic(n) { return '<svg class="i i-' + n + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (ICONS[n] || '') + '</svg>'; }

  /* ---------- helper ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.from((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"'`]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c])); }
  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
  function str(v, max) { return String(v == null ? '' : v).trim().slice(0, max || 100); }
  function r3(n) { return Math.round(n * 1000) / 1000; }
  function rp(n) { const v = Math.round(num(n)); return (v < 0 ? '-Rp' : 'Rp') + Math.abs(v).toLocaleString('id-ID'); }
  function fq(n) { return (Math.round(num(n) * 100) / 100).toLocaleString('id-ID'); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function dkey(ts) { const d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayKey() { return dkey(Date.now()); }
  function rangeTs(a, b) { return [new Date(a + 'T00:00:00').getTime(), new Date(b + 'T23:59:59.999').getTime()]; }
  function fdt(ts) { return new Date(ts).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function fdts(ts) { const d = new Date(ts); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function ftime(ts) { return new Date(ts).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); }
  function fdate(k) { return new Date(k + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  function sum(arr, key) { return arr.reduce((a, x) => a + num(x[key]), 0); }
  function uid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
  }
  function byName(a, b) { return String(a.nama).localeCompare(String(b.nama), 'id'); }
  function b64e(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  function b64d(s) { return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
  function okTrx(t) { return t.status === 'ok'; }
  function okKas(k) { return k.status !== 'batal'; }
  function toast(msg, type) {
    const t = document.createElement('div');
    t.className = 'toast ' + (type || ''); t.textContent = msg;
    $('#toasts').appendChild(t); setTimeout(() => t.remove(), 3800);
  }

  /* ---------- state ---------- */
  const S = { meta: {}, users: [], bahan: [], menu: [], shift: [], pelanggan: [] };
  let db = null, session = null, page = 'kasir';
  let cart = [], disc = { type: 'rp', val: 0 }, orderName = '', member = null, useVoucher = false, memSearch = '', obId = null; // obId = open bill yang sedang dibuka
  let catSel = 'Semua', search = '';
  let trxDate = todayKey(), kasFrom = todayKey().slice(0, 8) + '01', kasTo = todayKey(), rFrom = todayKey(), rTo = todayKey();
  let loginUser = null, pinBuf = '', busy = false, idleTimer = null, draftTimer = null, pendingRestore = null, renderSeq = 0;

  /* ---------- database ---------- */
  function openDB() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, DB_VER);
      r.onupgradeneeded = () => {
        const d = r.result, tx = r.transaction;
        STORES.forEach(s => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); });
        Object.keys(IDX).forEach(s => { const st = tx.objectStore(s); IDX[s].forEach(i => { if (!st.indexNames.contains(i)) st.createIndex(i, i); }); });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('Tutup tab aplikasi lain yang masih terbuka, lalu buka ulang.'));
    });
  }
  function idbAll(store, index, range) {
    return new Promise((res, rej) => {
      const os = db.transaction(store).objectStore(store);
      const g = (index ? os.index(index) : os).getAll(range);
      g.onsuccess = () => res(g.result); g.onerror = () => rej(g.error);
    });
  }
  function byRange(store, from, to) { const [a, b] = rangeTs(from, to); return idbAll(store, 'ts', IDBKeyRange.bound(a, b)); }
  function byKey(store, index, v) { return idbAll(store, index, IDBKeyRange.only(v)); }
  function getOne(store, id) {
    return new Promise((res, rej) => { const g = db.transaction(store).objectStore(store).get(id); g.onsuccess = () => res(g.result); g.onerror = () => rej(g.error); });
  }
  function loadAll() {
    return Promise.all(MEM.map(s => idbAll(s).then(rows => {
      if (s === 'meta') { S.meta = {}; rows.forEach(m => { S.meta[m.id] = m; }); } else S[s] = rows;
    })));
  }
  // Di HP pemantau, perubahan dikirim sebagai permintaan ke tablet (lihat hpCommit).
  function commit(ops) { return isHp() ? hpCommit(ops) : commitLocal(ops); }
  // Semua perubahan dalam satu commit bersifat atomik: berhasil semua atau gagal semua.
  function commitLocal(ops) {
    return new Promise((res, rej) => {
      const t = db.transaction(Array.from(new Set(ops.map(o => o[0]))), 'readwrite');
      ops.forEach(([s, o, del]) => { const st = t.objectStore(s); if (del) st.delete(o.id); else st.put(o); });
      t.oncomplete = () => { ops.forEach(([s, o, del]) => applyMem(s, o, del)); res(); };
      t.onerror = () => rej(t.error || new Error('Gagal menyimpan'));
      t.onabort = () => rej(t.error || new Error('Penyimpanan dibatalkan'));
    });
  }
  function applyMem(s, o, del) {
    if (MEM.indexOf(s) < 0) return;
    if (s === 'meta') { if (del) delete S.meta[o.id]; else S.meta[o.id] = o; return; }
    const arr = S[s], i = arr.findIndex(x => x.id === o.id);
    if (del) { if (i >= 0) arr.splice(i, 1); } else if (i >= 0) arr[i] = o; else arr.push(o);
  }

  /* ---------- keamanan: PIN & kunci ---------- */
  async function hashPin(pin, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64d(salt), iterations: 150000 }, key, 256);
    return b64e(new Uint8Array(bits));
  }
  function newSalt() { return b64e(crypto.getRandomValues(new Uint8Array(16))); }
  function validPin(p) { return /^\d{6}$/.test(p); }
  function weakPin(p) { return /^(\d)\1{5}$/.test(p) || '0123456789'.indexOf(p) >= 0 || '9876543210'.indexOf(p) >= 0; }
  // Penghitung salah PIN dipisah: per pengguna untuk login, dan sendiri untuk persetujuan owner.
  function lockGet(key) { return S.meta[key] || { id: key, fails: 0, until: 0, setAt: 0 }; }
  function lockedMsg(key) {
    const l = lockGet(key), now = Date.now();
    if ((l.fails || 0) < 5) return '';
    if (now < l.setAt - 60000) return 'Jam/tanggal tablet mundur. Perbaiki jam tablet lalu coba lagi.';
    if (now < l.until) return 'Terlalu banyak PIN salah. Coba lagi dalam ' + Math.ceil((l.until - now) / 1000) + ' detik.';
    return '';
  }
  async function registerFail(key) {
    const fails = (lockGet(key).fails || 0) + 1, now = Date.now();
    await commit([['meta', { id: key, fails, until: fails >= 5 ? now + Math.min(60000 * Math.pow(2, fails - 5), 15 * 60000) : 0, setAt: now }]]);
    return fails;
  }
  async function clearFail(key) { if (lockGet(key).fails) await commit([['meta', { id: key, fails: 0, until: 0, setAt: Date.now() }]]); }
  async function checkOwnerPin(pin) {
    const K = 'lock:owner', lm = lockedMsg(K); if (lm) throw new Error(lm);
    for (const u of S.users.filter(x => x.role === 'owner' && x.aktif !== false)) {
      if (await hashPin(pin, u.salt) === u.pinHash) { await clearFail(K); return u; }
    }
    const f = await registerFail(K);
    throw new Error('PIN owner salah' + (f < 5 ? ' (' + f + '/5).' : '. Persetujuan owner dikunci sementara.'));
  }
  function isOwner() { return !!session && session.role === 'owner'; }
  function requireOwner() { if (!isOwner()) throw new Error('Hanya owner yang boleh melakukan ini.'); }
  function canSee(p) { if (isHp() && p === 'kasir') return false; const n = NAV.find(x => x[0] === p); return !!n && (n[3] === 'all' || isOwner()); }

  /* ---------- enkripsi backup (AES-GCM, kunci dari kata sandi) ---------- */
  async function aesKey(pass, salt, iter) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function encryptJson(obj, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), iter = 310000;
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(pass, salt, iter), new TextEncoder().encode(JSON.stringify(obj)));
    return { kdf: { alg: 'PBKDF2-SHA256', iter, salt: b64e(salt) }, iv: b64e(iv), ct: b64e(new Uint8Array(ct)) };
  }
  async function decryptJson(env, pass) {
    try {
      const key = await aesKey(pass, b64d(env.kdf.salt), Math.min(Math.max(num(env.kdf.iter), 100000), 2000000));
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(env.iv) }, key, b64d(env.ct));
      return JSON.parse(new TextDecoder().decode(pt));
    } catch (e) { throw new Error('Kata sandi backup salah atau file rusak.'); }
  }

  /* ---------- data helper ---------- */
  function cfg() { return S.meta.config || { usaha: 'Renjana Coffee' }; }
  // Dua akun kas: 'Tunai' (laci) dan rekening bank (QRIS & transfer masuk ke sini). Nama rekening diatur di Setelan, disimpan di tablet saja.
  function bankNama() { return cfg().bank || 'Rekening BRI'; }
  function akunLbl(m) { return m === 'Tunai' ? 'Tunai' : bankNama(); }
  function akunOpts(sel) { return '<option value="Tunai"' + (sel === 'Tunai' ? ' selected' : '') + '>Tunai (laci kasir)</option><option value="Non-tunai"' + (sel !== 'Tunai' ? ' selected' : '') + '>' + esc(bankNama()) + ' (QRIS / transfer)</option>'; }
  function isPindah(k) { return k.kategori === PINDAH; }
  // Makan karyawan: kategori "Makan Karyawan", atau keterangan berisi makan/mkn (singkatan juga dikenali).
  const MKN_RE = /(^|[^a-z])(makan|mkn|mkan|maem|mam)([^a-z]|$)/i;
  function isMakan(k) { return k.jenis === 'keluar' && !isPindah(k) && (k.kategori === 'Makan Karyawan' || (MKN_RE.test(String(k.ket || '')) && ['Belanja Bahan', 'Bayar Penitip', 'Peralatan / Aset', 'Prive / Ambil Owner'].indexOf(k.kategori) < 0)); }
  function waktuMakan(k) {
    const t = ' ' + String(k.ket || '').toLowerCase() + ' ';
    if (/[^a-z](malam|mlm|mlam)[^a-z]/.test(t)) return 'Malam';
    if (/[^a-z](siang|sing|sg|syg)[^a-z]/.test(t)) return 'Siang';
    if (/[^a-z](pagi|pg|sarapan)[^a-z]/.test(t)) return 'Pagi';
    if (/[^a-z](sore|sr)[^a-z]/.test(t)) return 'Sore';
    const h = new Date(k.ts).getHours(); return h < 4 ? 'Malam' : h < 10 ? 'Pagi' : h < 15 ? 'Siang' : h < 18 ? 'Sore' : 'Malam';
  }
  function maxDisc() { const v = cfg().maxDiskon; return v == null ? 10 : num(v); }
  function bahanById(id) { return S.bahan.find(b => b.id === id); }
  function bahanSorted() { return S.bahan.slice().sort(byName); }
  function menuHpp(m) { return ((m && m.resep) || []).reduce((a, r) => { const b = bahanById(r.bahanId); return a + (b ? num(b.harga) * num(r.qty) : 0); }, 0); }
  function maxPorsi(m) {
    if (!m.resep || !m.resep.length) return Infinity;
    let mx = Infinity;
    m.resep.forEach(r => { const b = bahanById(r.bahanId); if (b && !b.noStok && r.qty > 0) mx = Math.min(mx, Math.floor(b.stok / r.qty)); });
    return mx;
  }
  function lowStock() { return S.bahan.filter(b => !b.noStok && num(b.stok) <= num(b.min)); }
  function openShift() { return isHp() ? null : S.shift.find(s => s.status === 'open'); }
  /* ---------- program stamp pelanggan ---------- */
  function memberCfg() { const c = cfg().member || {}; return { aktif: c.aktif !== false, target: Math.max(1, Math.round(num(c.target) || 5)), pct: Math.min(100, Math.max(1, num(c.pct) || 50)), cupKats: Array.isArray(c.cupKats) ? c.cupKats.map(String) : null }; }
  function isCupKatDefault(k) { return !isAddon(k) && !/^(snack|makanan|food|waffle|cemilan|camilan|roti|dessert|makanan ringan)$/i.test(String(k || '').trim()); }
  // Kategori yang dihitung sebagai "cup" (dapat stamp, ikut "Cup terjual"): dipilih owner di Setelan.
  function isCupKat(k) { const ck = memberCfg().cupKats; return ck ? ck.indexOf(String(k || 'Lainnya')) >= 0 : isCupKatDefault(k); }
  function cupKatList() { return catOrder().filter(isCupKat); }
  function menuKat(id) { const m = S.menu.find(x => x.id === id); return m ? (m.kategori || 'Lainnya') : 'Lainnya'; }
  function pelById(id) { return id ? S.pelanggan.find(p => p.id === id) : null; }
  function vAvail(p) { return p ? Math.max(0, Math.floor(num(p.cups) / memberCfg().target) - num(p.vUsed)) : 0; }
  function voucherItem() { let best = null; cart.forEach(c => { if (isCupKat(menuKat(c.menuId)) && (!best || c.harga > best.harga)) best = c; }); return best; } // cup termahal
  function maskHp(h) { h = String(h || ''); return isOwner() || h.length < 7 ? h : h.slice(0, 4) + '••••' + h.slice(-3); }
  function stampDots(n, t) { let s = '<div class="stamps" aria-label="Stamp ' + n + ' dari ' + t + '">'; for (let i = 0; i < t; i++) s += '<i class="' + (i < n ? 'f' : '') + '"></i>'; return s + '</div>'; }
  function calc() {
    const sub = cart.reduce((a, c) => a + c.harga * c.qty, 0);
    let d = disc.type === 'pct' ? Math.round(sub * disc.val / 100) : disc.val;
    d = Math.max(0, Math.min(d, sub));
    let mem = 0, memItem = '';
    const p = pelById(member), mc = memberCfg();
    if (p && useVoucher && mc.aktif && vAvail(p) > 0) { const it = voucherItem(); if (it) { mem = Math.round(it.harga * mc.pct / 100); memItem = it.nama; } }
    mem = Math.max(0, Math.min(mem, sub - d));
    return { sub, disc: d, mem, memItem, total: sub - d - mem, pct: sub ? d / sub * 100 : 0 };
  }
  function discAllowed() {
    if (isOwner()) return true;
    const t = calc();
    return t.pct <= Math.max(maxDisc(), num(disc.approvedPct)) + 0.01;
  }
  function nextNo(now) {
    const day = dkey(now), c = S.meta.counter, n = (c && c.day === day ? c.n : 0) + 1;
    return { no: 'RJ' + day.slice(2).replace(/-/g, '') + '-' + String(n).padStart(3, '0'), counter: { id: 'counter', day, n } };
  }
  async function shiftSummary(sh) {
    const tx = (await byKey('trx', 'shiftId', sh.id)).filter(okTrx);
    const kas = (await byKey('kas', 'shiftId', sh.id)).filter(k => okKas(k) && k.metode === 'Tunai');
    const tunai = sum(tx.filter(t => t.metode === 'Tunai'), 'total'), non = sum(tx.filter(t => t.metode !== 'Tunai'), 'total');
    const masuk = sum(kas.filter(k => k.jenis === 'masuk'), 'jumlah'), keluar = sum(kas.filter(k => k.jenis === 'keluar'), 'jumlah');
    return { n: tx.length, tunai, non, masuk, keluar, expected: num(sh.modalAwal) + tunai + masuk - keluar };
  }
  function saveDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => { commit([['meta', { id: 'draft', cart: cart.map(c => Object.assign({}, c)), disc: Object.assign({}, disc), orderName, member, useVoucher, obId }]]).catch(() => {}); }, 300);
  }
  // Membersihkan data dari file backup: angka dipaksa jadi angka, tipe aneh dibuang.
  function sanitize(v, key) {
    if (NUM_KEYS.indexOf(key) >= 0) return (v === null && /Ts$|^until$/.test(key)) ? null : num(v);
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return typeof v === 'string' ? v.slice(0, 500) : v;
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    if (Array.isArray(v)) return v.map(x => sanitize(x, ''));
    if (typeof v === 'object') { const o = {}; Object.keys(v).forEach(k => { if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') o[k] = sanitize(v[k], k); }); return o; }
    return null;
  }

  /* ---------- struk (teks 32 kolom, dipakai untuk layar, WA, gambar & cetak) ---------- */
  const W = 32, HR = '-'.repeat(W);
  function center(s) { s = String(s); if (s.length >= W) return s.slice(0, W); return ' '.repeat(Math.floor((W - s.length) / 2)) + s; }
  function lr(a, b) { a = String(a); b = String(b); const sp = W - a.length - b.length; return sp >= 1 ? a + ' '.repeat(sp) + b : a.slice(0, Math.max(0, W - b.length - 1)) + ' ' + b; }
  function lrs(a, b) {
    a = String(a); b = String(b);
    if (a.length + b.length + 1 <= W) return [lr(a, b)];
    const out = [a]; wrap(b).forEach(x => out.push(' '.repeat(Math.max(0, W - x.length)) + x)); return out;
  }
  function wrap(s) { const out = []; s = String(s); while (s.length > W) { let i = s.lastIndexOf(' ', W); if (i <= 0) i = W; out.push(s.slice(0, i)); s = s.slice(i).trim(); } out.push(s); return out; }
  function headLines() {
    const c = cfg(), L = [];
    wrap(String(c.usaha).toUpperCase()).forEach(x => L.push(center(x)));
    if (c.alamat) wrap(c.alamat).forEach(x => L.push(center(x)));
    if (c.telp) L.push(center(c.telp));
    return L;
  }
  function receiptLines(t) {
    const L = headLines();
    L.push(HR, lr('No', t.no), lr('Tanggal', fdts(t.ts)), ...lrs('Kasir', t.userNama));
    if (t.memberNama) L.push(...lrs('Member', t.memberNama));
    if (t.pelanggan && t.pelanggan !== t.memberNama) L.push(...lrs('Pelanggan', t.pelanggan));
    L.push(HR);
    t.items.forEach(i => { wrap(i.nama).forEach(x => L.push(x)); L.push(lr(' ' + i.qty + ' x ' + rp(i.harga), rp(i.qty * i.harga))); if (i.catatan) wrap(' * ' + i.catatan).forEach(x => L.push(x)); });
    L.push(HR, lr('Subtotal', rp(t.subtotal)));
    if (t.diskon) L.push(lr('Diskon', '-' + rp(t.diskon)));
    if (t.diskonMember) L.push(lr('Voucher member ' + (t.pct || 50) + '%', '-' + rp(t.diskonMember)));
    L.push(lr('TOTAL', rp(t.total)), lr('Bayar (' + t.metode + ')', rp(t.bayar)));
    if (t.metode === 'Tunai') L.push(lr('Kembali', rp(t.kembali)));
    if (t.status === 'void') L.push(HR, center('*** DIBATALKAN ***'));
    if (t.memberNama && t.target) { L.push(HR, center('Stamp kopi: ' + t.stampAfter + '/' + t.target)); if (t.vAvailAfter > 0) L.push(center('Voucher ' + (t.pct || 50) + '% siap dipakai: ' + t.vAvailAfter)); }
    L.push(HR);
    wrap(cfg().footer || 'Good Coffee, Good Mood').forEach(x => L.push(center(x)));
    return L;
  }
  function shiftLines(sh) {
    const L = headLines(), r = sh.ringkas || {};
    L.push(center('LAPORAN SHIFT'), HR, lr('Buka', fdts(sh.openTs)), ...lrs('Oleh', sh.userNama), lr('Tutup', fdts(sh.closeTs)), ...lrs('Oleh', sh.closedBy), HR,
      lr('Jumlah transaksi', r.n), lr('Modal awal', rp(sh.modalAwal)), lr('Jual tunai', rp(r.tunai)), lr('Jual non-tunai', rp(r.non)),
      lr('Kas masuk tunai', rp(r.masuk)), lr('Kas keluar tunai', '-' + rp(r.keluar)), HR, lr('Seharusnya', rp(sh.expected)), lr('Uang fisik', rp(sh.fisik)), lr('SELISIH', rp(sh.selisih)));
    if (sh.ket) wrap('Catatan: ' + sh.ket).forEach(x => L.push(x));
    return L;
  }
  function waClean(s) { return String(s == null ? '' : s).replace(/[*~`]/g, ''); }
  function waHead() {
    const c = cfg(), L = ['*' + waClean(c.usaha).toUpperCase() + '*'];
    if (c.alamat) L.push(waClean(c.alamat));
    if (c.telp) L.push('WA ' + waClean(c.telp));
    return L;
  }
  function receiptWa(t) {
    const c = cfg(), L = waHead();
    L.push('', 'No: ' + t.no, 'Tanggal: ' + fdts(t.ts), 'Kasir: ' + waClean(t.userNama));
    if (t.memberNama) L.push('Member: ' + waClean(t.memberNama));
    if (t.pelanggan && t.pelanggan !== t.memberNama) L.push('Pelanggan: ' + waClean(t.pelanggan));
    L.push('', '*Pesanan*');
    t.items.forEach(i => {
      L.push(i.qty + 'x ' + waClean(i.nama) + (i.qty > 1 ? ' (@' + rp(i.harga) + ')' : '') + ' — ' + rp(i.qty * i.harga));
      if (i.catatan) L.push('     _' + waClean(i.catatan) + '_');
    });
    L.push('', 'Subtotal: ' + rp(t.subtotal));
    if (t.diskon) L.push('Diskon: -' + rp(t.diskon));
    if (t.diskonMember) L.push('Voucher member ' + (t.pct || 50) + '% (' + waClean(t.vItem) + '): -' + rp(t.diskonMember));
    L.push('*Total: ' + rp(t.total) + '*', 'Bayar (' + t.metode + '): ' + rp(t.bayar));
    if (t.metode === 'Tunai') L.push('Kembali: ' + rp(t.kembali));
    if (t.status === 'void') L.push('', '*TRANSAKSI DIBATALKAN*');
    if (t.memberNama && t.target && t.status !== 'void') {
      L.push('', '☕ Stamp kopi kamu: *' + t.stampAfter + '/' + t.target + '*');
      L.push(t.vAvailAfter > 0 ? 'Kamu punya *' + t.vAvailAfter + ' voucher ' + (t.pct || 50) + '%* untuk 1 cup di kunjungan berikutnya 🎉' : 'Kumpulkan ' + (t.target - t.stampAfter) + ' cup lagi untuk voucher ' + (t.pct || 50) + '% 🎉');
    }
    if (c.footer) L.push('', waClean(c.footer));
    return L.join('\n');
  }
  function shiftWa(sh) {
    const r = sh.ringkas || {}, L = waHead();
    L.push('', '*Laporan Shift*', 'Buka: ' + fdts(sh.openTs) + ' (' + waClean(sh.userNama) + ')', 'Tutup: ' + fdts(sh.closeTs) + ' (' + waClean(sh.closedBy) + ')', '',
      'Jumlah transaksi: ' + r.n, 'Modal awal: ' + rp(sh.modalAwal), 'Jual tunai: ' + rp(r.tunai), 'Jual non-tunai: ' + rp(r.non),
      'Kas masuk tunai: ' + rp(r.masuk), 'Kas keluar tunai: -' + rp(r.keluar), '',
      'Seharusnya di laci: ' + rp(sh.expected), 'Uang fisik: ' + rp(sh.fisik), '*Selisih: ' + rp(sh.selisih) + '*');
    if (sh.ket) L.push('', 'Catatan: ' + waClean(sh.ket));
    return L.join('\n');
  }
  function rcptBox(lines) { return '<div class="rcpt"><img class="rcpt-logo" src="icons/logo.png" alt=""><pre>' + esc(lines.join('\n')) + '</pre></div>'; }
  function printLines(lines) { $('#print-area').innerHTML = rcptBox(lines); setTimeout(() => window.print(), 50); }
  function waNumber(raw) {
    let d = String(raw || '').replace(/\D/g, '');
    if (!d) return '';
    if (d[0] === '0') d = '62' + d.slice(1); else if (d[0] === '8') d = '62' + d;
    if (!/^62\d{8,13}$/.test(d)) throw new Error('Nomor WA tidak valid. Contoh: 081234567890');
    return d;
  }
  function sendWa(text, phoneRaw) {
    const phone = waNumber(phoneRaw); // nomor tidak disimpan
    if (!navigator.onLine) toast('Tablet sedang offline. Pesan terkirim setelah WhatsApp tersambung internet.');
    window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(text), '_blank', 'noopener,noreferrer');
  }
  function loadImg(src) { return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
  async function linesPng(lines) {
    const fs = 22, lh = 30, px = 18, font = fs + 'px "Courier New", "Droid Sans Mono", monospace';
    const cv = document.createElement('canvas'), x = cv.getContext('2d');
    x.font = font;
    const w = Math.ceil(x.measureText('M'.repeat(W)).width) + px * 2, logo = await loadImg('icons/logo.png'), top = logo ? 140 : 24;
    cv.width = w; cv.height = top + lines.length * lh + 24;
    x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);
    if (logo) x.drawImage(logo, (w - 116) / 2, 14, 116, 116);
    x.fillStyle = '#1b1b1b'; x.font = font; x.textBaseline = 'top';
    lines.forEach((l, i) => x.fillText(l, px, top + i * lh));
    return new Promise(r => cv.toBlob(r, 'image/png'));
  }
  // Gambar ditampilkan dulu: tekan-tahan → "Simpan gambar" masuk Galeri di semua browser (termasuk Huawei).
  let imgShare = null;
  async function shareImage(lines, name) {
    const blob = await linesPng(lines);
    const file = new File([blob], name + '.png', { type: 'image/png' });
    const canFile = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const dataUrl = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
    imgShare = { file, blob, name };
    openModal('<h3>Gambar struk</h3><p class="note">Simpan ke Galeri: <b>tekan dan tahan gambar di bawah</b>, lalu pilih <b>Simpan gambar</b> / <b>Download gambar</b>.</p>' +
      '<div class="img-prev"><img src="' + dataUrl + '" alt="' + esc(name) + '"></div>' +
      '<div class="modal-actions">' + (canFile ? '<button class="btn primary" data-act="img-share">Bagikan ke aplikasi lain</button>' : '') +
      '<button class="btn" data-act="img-dl">Download file</button><button class="btn" data-act="close">Selesai</button></div>');
  }
  function shareBlock(kind, id) {
    return '<div class="share"><label class="lbl">Kirim ke WhatsApp (perlu internet) — nomor tidak disimpan</label><div class="share-row">' +
      '<input class="inp" id="wa-no" type="tel" inputmode="tel" maxlength="16" placeholder="No. WA pelanggan, cth 0812…">' +
      '<button class="btn wa" data-act="wa-send" data-k="' + kind + '" data-id="' + esc(id) + '">Kirim WA</button></div>' +
      '<button class="btn block mt" data-act="share-img" data-k="' + kind + '" data-id="' + esc(id) + '">Bagikan sebagai gambar</button></div>';
  }
  async function linesFor(kind, id) {
    if (kind === 'shift') { const s = S.shift.find(x => x.id === id); if (!s) throw new Error('Shift tidak ditemukan.'); return { lines: shiftLines(s), text: shiftWa(s), name: 'Shift-' + dkey(s.openTs) }; }
    const t = await getOne('trx', id); if (!t) throw new Error('Transaksi tidak ditemukan.');
    return { lines: receiptLines(t), text: receiptWa(t), name: 'Struk-' + t.no };
  }

  /* ---------- modal ---------- */
  function openModal(html, wide) {
    const m = $('#modal');
    m.innerHTML = '<div class="modal-box' + (wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    m.hidden = false;
    const f = m.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 30);
  }
  function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }

  /* ---------- render ---------- */
  function render() {
    const root = $('#app');
    if (!S.users.length) { root.innerHTML = isHp() ? viewHpWait() : viewSetup(); return; }
    if (!session) { root.innerHTML = viewLogin(); return; }
    if (!canSee(page)) page = isHp() ? 'laporan' : 'kasir';
    root.innerHTML = '<div class="shell"><nav class="side">' + navHTML() + '</nav><main class="main" id="main"></main></div>';
    renderMain();
  }
  async function renderMain() {
    const seq = ++renderSeq, m = $('#main'); if (!m) return render();
    let html;
    try { html = await pageHTML(); } catch (e) { html = '<p class="pad err-text">Gagal memuat: ' + esc(e.message) + '</p>'; }
    if (seq !== renderSeq || !$('#main')) return;
    $('#main').innerHTML = (isHp() ? hpBar() : '') + html; $('.side').innerHTML = navHTML();
    if (page === 'setelan') persistInfo();
  }
  function pageHTML() {
    switch (page) {
      case 'trx': return pageTrx(); case 'kas': return pageKas(); case 'stok': return pageStok(); case 'menu': return pageMenu();
      case 'member': return pagePelanggan(); case 'laporan': return pageLaporan(); case 'setelan': return pageSetelan(); default: return pageKasir();
    }
  }
  function navHTML() {
    const low = lowStock().length;
    return '<div class="brand"><img src="icons/logo.png" alt="' + esc(cfg().usaha) + '"></div>' +
      NAV.filter(n => canSee(n[0])).map(n => '<button class="nav-btn' + (page === n[0] ? ' on' : '') + '" data-act="nav" data-p="' + n[0] + '"><span class="ic">' + ic(n[2]) + '</span>' + n[1] +
        (n[0] === 'stok' && low ? '<span class="nav-badge">' + low + '</span>' : '') + '</button>').join('') +
      '<div class="spacer"></div><div class="who">' + esc(session.nama) + '<br><small>' + (isOwner() ? 'Owner' : 'Kasir') + '</small></div>' +
      '<button class="nav-btn" data-act="lock"><span class="ic">' + ic('lock') + '</span>Kunci</button>';
  }

  /* ---------- setup awal ---------- */
  function viewSetup() {
    return '<div class="auth"><form class="auth-box" data-form="setup" autocomplete="off">' +
      '<img class="logo" src="icons/logo.png" alt=""><h1 class="wordmark">Selamat datang</h1>' +
      '<p class="muted center">Pengaturan awal aplikasi kasir. Semua data disimpan di tablet ini saja.</p>' +
      '<label class="lbl">Nama usaha</label><input class="inp" name="usaha" required maxlength="50" value="Renjana Coffee">' +
      '<label class="lbl">Alamat (untuk struk)</label><input class="inp" name="alamat" maxlength="80" value="Depan Polda Papua Barat, Jln. Trikora Maripi, Anday">' +
      '<label class="lbl">No. telepon / WA (opsional)</label><input class="inp" name="telp" maxlength="20" inputmode="tel" value="0822 7159 3156">' +
      '<label class="lbl">Nama owner</label><input class="inp" name="owner" required maxlength="40">' +
      '<div class="grid2"><div><label class="lbl">PIN owner (6 angka)</label><input class="inp" name="pin" type="password" inputmode="numeric" pattern="\\d{6}" maxlength="6" required></div>' +
      '<div><label class="lbl">Ulangi PIN</label><input class="inp" name="pin2" type="password" inputmode="numeric" pattern="\\d{6}" maxlength="6" required></div></div>' +
      '<label class="check"><input type="checkbox" name="contoh"> Isi dengan contoh menu (hanya untuk latihan, jangan dicentang kalau mau import data asli)</label>' +
      '<button class="btn primary lg block mt">Mulai</button>' +
      '<button type="button" class="btn block mt" data-act="hp-setup">Ini HP pemantau (lihat data tablet dari jauh)</button><p class="muted center small">Developed by iartech · v' + APP_VER + '</p></form></div>';
  }
  function seedOps() {
    const B = (nama, satuan, stok, min, harga) => ({ id: uid(), nama, satuan, stok, min, harga, ts: Date.now() });
    const b = {
      kopi: B('Biji Kopi Espresso', 'gram', 2000, 500, 250), susu: B('Susu Fresh / UHT', 'ml', 10000, 2000, 20), aren: B('Gula Aren Cair', 'ml', 2000, 400, 40),
      vanila: B('Sirup Vanilla', 'ml', 750, 150, 160), coklat: B('Bubuk Coklat', 'gram', 1000, 200, 120), teh: B('Teh Celup', 'pcs', 100, 20, 600),
      cup: B('Cup 16oz + Tutup', 'pcs', 200, 50, 1200), roti: B('Roti Tawar', 'lembar', 40, 10, 800), selai: B('Selai / Topping', 'gram', 1000, 200, 60), pisang: B('Pisang', 'pcs', 20, 6, 1500),
    };
    let ur = 0;
    const M = (nama, kategori, harga, resep) => ({ id: uid(), nama, kategori, harga, urut: ++ur, aktif: true, resep: resep.map(([k, qty]) => ({ bahanId: b[k].id, qty })), ts: Date.now() });
    const menus = [
      M('Espresso', 'Kopi', 15000, [['kopi', 18]]), M('Americano', 'Kopi', 18000, [['kopi', 18], ['cup', 1]]),
      M('Kopi Susu Gula Aren', 'Kopi', 22000, [['kopi', 18], ['susu', 150], ['aren', 25], ['cup', 1]]), M('Cafe Latte', 'Kopi', 25000, [['kopi', 18], ['susu', 200], ['cup', 1]]),
      M('Vanilla Latte', 'Kopi', 27000, [['kopi', 18], ['susu', 180], ['vanila', 20], ['cup', 1]]), M('Coklat Susu', 'Non-Kopi', 22000, [['coklat', 30], ['susu', 180], ['cup', 1]]),
      M('Es Teh Manis', 'Non-Kopi', 10000, [['teh', 1], ['aren', 20], ['cup', 1]]), M('Roti Bakar', 'Makanan', 18000, [['roti', 2], ['selai', 30]]), M('Pisang Goreng', 'Makanan', 15000, [['pisang', 2]]),
    ];
    return Object.values(b).map(x => ['bahan', x]).concat(menus.map(x => ['menu', x]));
  }

  /* ---------- login ---------- */
  function viewLogin() {
    if (!loginUser) {
      const us = S.users.filter(u => u.aktif !== false && (!isHp() || u.role === 'owner')).sort(byName);
      return '<div class="auth"><div class="auth-box"><img class="logo" src="icons/logo.png" alt=""><h1 class="wordmark">' + esc(cfg().usaha) + '</h1><p class="ribbon">Street Coffee</p><p class="muted center">Siapa yang bertugas sekarang?</p>' +
        '<div class="user-tiles">' + us.map(u => '<button class="user-tile" data-act="pick-user" data-id="' + esc(u.id) + '"><span class="av">' + esc(u.nama.charAt(0).toUpperCase()) + '</span>' + esc(u.nama) + '<small>' + (u.role === 'owner' ? 'Owner' : 'Kasir') + '</small></button>').join('') + '</div>' +
        '<p class="muted center small mt">Developed by iartech · v' + APP_VER + '</p></div></div>';
    }
    const u = S.users.find(x => x.id === loginUser), lm = lockedMsg('lock:login:' + loginUser);
    let dots = ''; for (let i = 0; i < 6; i++) dots += '<i class="' + (i < pinBuf.length ? 'f' : '') + '"></i>';
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'x'];
    return '<div class="auth"><div class="auth-box narrow"><h2 class="center">Halo, ' + esc(u ? u.nama : '') + '</h2><p class="muted center">Masukkan PIN 6 angka</p>' +
      '<div class="dots">' + dots + '</div>' + (lm ? '<p class="err-text center">' + esc(lm) + '</p>' : '') + (busy ? '<p class="muted center">Memeriksa…</p>' : '') +
      '<div class="pad-keys">' + keys.map(k => k === 'back' ? '<button data-act="pin-back" aria-label="Hapus">⌫</button>' : k === 'x' ? '<button data-act="pin-cancel" class="small-key">Ganti<br>user</button>' : '<button data-act="pin-key" data-k="' + k + '">' + k + '</button>').join('') + '</div></div></div>';
  }
  async function doLogin() {
    if (busy) return;
    const K = 'lock:login:' + loginUser, lm = lockedMsg(K);
    if (lm) { pinBuf = ''; render(); toast(lm, 'err'); return; }
    busy = true; render();
    try {
      const u = S.users.find(x => x.id === loginUser && x.aktif !== false);
      const ok = !!u && await hashPin(pinBuf, u.salt) === u.pinHash;
      pinBuf = '';
      if (ok) { await clearFail(K); session = { id: u.id, nama: u.nama, role: u.role }; loginUser = null; page = 'kasir'; resetIdle(); }
      else { const f = await registerFail(K); toast(f >= 5 ? 'PIN salah. Dikunci sementara.' : 'PIN salah (' + f + '/5)', 'err'); }
    } finally { busy = false; render(); }
  }
  function lockApp() { session = null; loginUser = null; pinBuf = ''; closeModal(); render(); }
  function resetIdle() { clearTimeout(idleTimer); if (session) idleTimer = setTimeout(() => { if (session) { lockApp(); toast('Terkunci otomatis karena tidak dipakai.'); } }, IDLE_MS); }

  /* ---------- KASIR ---------- */
  function menuSorted() { return S.menu.slice().sort((a, b) => (num(a.urut) || 1e9) - (num(b.urut) || 1e9) || byName(a, b)); }
  function catOrder() { const out = []; menuSorted().forEach(m => { const k = m.kategori || 'Lainnya'; if (out.indexOf(k) < 0) out.push(k); }); return out.filter(k => !isAddon(k)).concat(out.filter(k => isAddon(k))); }
  function activeMenus() { return menuSorted().filter(m => m.aktif !== false); }
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  /* ---------- OPEN BILL: pesan sekarang, bayar di akhir ---------- */
  function obList() { const m = S.meta.openbills; return m && Array.isArray(m.list) ? m.list : []; }
  function obTotal(b) { return (b.cart || []).reduce((a, c) => a + num(c.harga) * num(c.qty), 0); }
  function obMeta(list) { return ['meta', { id: 'openbills', list }]; }
  async function obSaveCurrent(nama) {
    const now = Date.now(), list = obList().slice(), i = obId ? list.findIndex(b => b.id === obId) : -1;
    const bill = { id: i >= 0 ? obId : uid(), nama: str(nama, 40), cart: cart.map(c => Object.assign({}, c)), disc: Object.assign({}, disc), member, useVoucher,
      ts: i >= 0 ? list[i].ts : now, upd: now, userNama: session.nama, shiftId: (openShift() || {}).id };
    if (i >= 0) list[i] = bill; else list.push(bill);
    await commit([obMeta(list)]);
    cart = []; disc = { type: 'rp', val: 0 }; orderName = ''; member = null; useVoucher = false; obId = null;
    return bill;
  }
  function obListModal() {
    const L = obList().slice().sort((a, b) => a.ts - b.ts);
    openModal('<h3>Open Bill <span class="badge">' + L.length + '</span></h3><p class="muted small">Pesanan yang belum dibayar. Buka untuk menambah pesanan atau membayar.</p>' +
      (L.length ? '<div class="card flat"><table class="tbl"><thead><tr><th>Nama / meja</th><th>Dibuka</th><th>Pesanan</th><th class="num">Total</th><th></th></tr></thead><tbody>' +
        L.map(b => '<tr' + (b.id === obId ? ' class="hl"' : '') + '><td><b>' + esc(b.nama) + '</b>' + (b.id === obId ? ' <span class="badge green">di keranjang</span>' : '') + '</td><td>' + esc(ftime(b.ts)) + '<br><small class="muted">' + esc(b.userNama) + '</small></td><td>' +
          (b.cart || []).map(c => esc(c.qty + '× ' + c.nama)).join('<br>') + '</td><td class="num">' + rp(obTotal(b)) + '</td><td><button class="btn sm primary" data-act="ob-open" data-id="' + esc(b.id) + '">Buka</button> <button class="link danger" data-act="ob-del" data-id="' + esc(b.id) + '">Hapus</button></td></tr>').join('') +
        '</tbody></table></div>' : '<p class="muted center pad">Tidak ada open bill.</p>') +
      (isOwner() && S.meta.obLog && S.meta.obLog.list && S.meta.obLog.list.length ? '<h4 class="mt">Open bill yang dihapus</h4><table class="tbl compact"><tbody>' + S.meta.obLog.list.slice(0, 10).map(l => '<tr><td>' + esc(fdt(l.ts)) + '</td><td><b>' + esc(l.nama) + '</b> ' + rp(l.total) + '<br><small class="muted">' + esc(l.items) + '</small></td><td>' + esc(l.alasan) + '<br><small class="muted">' + esc(l.kasir) + (l.owner !== l.kasir ? ' · disetujui ' + esc(l.owner) : '') + '</small></td></tr>').join('') + '</tbody></table>' : '') +
      '<div class="modal-actions"><button class="btn primary" data-act="close">Tutup</button></div>', true);
  }
  function pageKasir() {
    const sh = openShift();
    if (!sh) return '<div class="empty-state"><img class="es-logo" src="icons/logo.png" alt=""><h2 class="script">Siap buka hari ini?</h2><p class="muted">Hitung uang di laci sebagai modal awal, lalu buka shift untuk mulai berjualan.</p><button class="btn primary lg" data-act="shift-open">Buka shift</button></div>';
    const act = activeMenus(), cats = ['Semua'].concat(catOrder().filter(c => act.some(m => (m.kategori || 'Lainnya') === c)));
    if (cats.indexOf(catSel) < 0) catSel = 'Semua';
    return '<div class="pos"><section class="pos-left">' +
      '<div class="pos-top"><label class="searchbox">' + ic('search') + '<input class="inp" type="search" placeholder="Cari menu…" aria-label="Cari menu" data-input="pos-search" value="' + esc(search) + '"></label>' +
      '<button class="btn sm' + (obList().length ? ' primary' : '') + '" data-act="ob-list" id="ob-btn">Open bill' + (obList().length ? ' (' + obList().length + ')' : '') + '</button>' +
      '<div class="shift-chip"><span>Shift <b>' + esc(sh.userNama) + '</b>, buka ' + ftime(sh.openTs) + '</span><button class="btn sm" data-act="shift-close">Tutup shift</button></div></div>' +
      '<div class="chips">' + cats.map(c => '<button class="chip' + (c === catSel ? ' on' : '') + '" data-act="cat" data-c="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>' +
      '<div class="menu-grid" id="menu-grid">' + gridHTML() + '</div></section><aside class="cart" id="cart">' + cartHTML() + '</aside></div>';
  }
  function gridHTML() {
    const qq = search.toLowerCase(), act = activeMenus(), cats = catOrder();
    const secs = [];
    cats.forEach((c, ci) => {
      if (catSel !== 'Semua' && c !== catSel) return;
      const list = act.filter(m => (m.kategori || 'Lainnya') === c).map((m, i) => ({ m, no: i + 1 })).filter(x => !qq || x.m.nama.toLowerCase().indexOf(qq) >= 0);
      if (!list.length) return;
      secs.push({ n: list.length + 2, html: '<section class="board-sec"><h3 class="banner">' + ic('leaf') + '<span>' + (ROMAN[ci] || ci + 1) + '. ' + esc(c) + '</span></h3><div class="rows">' + list.map(x => menuRow(x.m, x.no)).join('') + '</div></section>' });
    });
    if (!secs.length) return '<p class="muted pad">' + (S.menu.length ? 'Menu "' + esc(search) + '" tidak ditemukan.' : 'Belum ada menu. Owner bisa menambah lewat halaman Menu atau Import Excel.') + '</p>';
    // dua tumpuk seperti poster: tiap bagian masuk ke kolom yang lebih pendek
    const col = [[], []], h = [0, 0];
    secs.forEach(s => { const k = h[0] <= h[1] ? 0 : 1; col[k].push(s.html); h[k] += s.n; });
    const html = secs.length === 1 ? '<div class="board one"><div class="col">' + col[0].join('') + '</div></div>' : '<div class="board"><div class="col">' + col[0].join('') + '</div><div class="col">' + col[1].join('') + '</div></div>';
    return html;
  }
  function menuRow(m, no) {
    const mp = maxPorsi(m), inCart = cart.filter(c => c.menuId === m.id).reduce((a, c) => a + c.qty, 0);
    const badge = mp <= 0 ? '<span class="badge red">Bahan habis</span>' : mp <= 5 ? '<span class="badge amber">Sisa ' + mp + '</span>' : '';
    return '<button class="menu-card mrow' + (mp <= 0 ? ' out' : '') + (inCart ? ' in' : '') + '" data-act="add" data-id="' + esc(m.id) + '">' +
      '<span class="no">' + no + '.</span><span class="nm">' + esc(m.nama) + badge + '</span><span class="lead"></span><span class="pr"><small>Rp</small>' + Math.round(num(m.harga)).toLocaleString('id-ID') + '</span>' +
      '<span class="incart">' + (inCart || '') + '</span></button>';
  }
  function cartHTML() {
    const t = calc();
    const rows = cart.map((c, i) => '<div class="ci"><div><div class="ci-name">' + esc(c.nama) + '</div><div class="ci-sub">' + rp(c.harga) + (c.catatan ? ' · <em>' + esc(c.catatan) + '</em>' : '') + '</div>' +
      '<button class="link" data-act="ci-note" data-i="' + i + '">' + (c.catatan ? 'Ubah catatan' : '+ Catatan') + '</button></div>' +
      '<div class="qty"><button data-act="ci-dec" data-i="' + i + '" aria-label="Kurangi">−</button><span>' + c.qty + '</span><button data-act="ci-inc" data-i="' + i + '" aria-label="Tambah">+</button></div>' +
      '<div class="ci-tot">' + rp(c.harga * c.qty) + '</div></div>').join('');
    const ob = obId && obList().find(b => b.id === obId);
    return '<div class="cart-head"><h3>Pesanan' + (ob ? ' <span class="badge amber">Open bill: ' + esc(ob.nama) + '</span>' : '') + '</h3>' + (cart.length && !ob ? '<button class="link danger" data-act="cart-clear">Kosongkan</button>' : ob ? '<button class="link" data-act="ob-close">Tutup bill</button>' : '') + '</div>' +
      '<input class="inp" data-input="order-name" placeholder="Nama pelanggan / No. meja (opsional)" maxlength="40" value="' + esc(orderName) + '">' + memberRowHTML() +
      '<div class="cart-items">' + (rows || '<p class="muted center pad">Belum ada item.<br>Ketuk menu untuk menambah.</p>') + '</div>' +
      '<div class="cart-foot"><div class="row"><span>Subtotal</span><span>' + rp(t.sub) + '</span></div>' +
      '<div class="row"><button class="link" data-act="disc"' + (cart.length ? '' : ' disabled') + '>Diskon' + (disc.val ? ' (' + (disc.type === 'pct' ? disc.val + '%' : rp(disc.val)) + ')' : '') + '</button><span>' + (t.disc ? '-' + rp(t.disc) : '-') + '</span></div>' +
      (t.mem ? '<div class="row voucher-row"><span>Voucher member ' + memberCfg().pct + '% <small>(' + esc(t.memItem) + ')</small></span><span>-' + rp(t.mem) + '</span></div>' : '') +
      (!discAllowed() ? '<p class="err-text small">Diskon melebihi batas kasir (' + maxDisc() + '%). Ubah diskon atau minta PIN owner.</p>' : '') +
      '<div class="row total"><span>Total</span><span>' + rp(t.total) + '</span></div>' +
      (cart.length ? '<button class="btn block mt-s" data-act="ob-save">' + (ob ? 'Simpan perubahan open bill' : 'Simpan sebagai open bill (bayar nanti)') + '</button>' : '') +
      '<button class="btn primary xl block" data-act="pay"' + (cart.length ? '' : ' disabled') + '>Bayar ' + rp(t.total) + '</button></div>';
  }
  function memberRowHTML() {
    const mc = memberCfg(); if (!mc.aktif) return '';
    const p = pelById(member);
    if (!p) return '<button class="member-btn" data-act="member-pick">' + ic('users') + '<span>Pelanggan member<small>Catat stamp: ' + mc.target + ' cup = voucher ' + mc.pct + '%</small></span></button>';
    const va = vAvail(p), st = num(p.cups) % mc.target, cupNow = cart.filter(c => isCupKat(menuKat(c.menuId))).reduce((x, c) => x + c.qty, 0);
    return '<div class="member-card"><div class="mc-top"><div><b>' + esc(p.nama) + '</b><div class="small muted">Stamp ' + st + '/' + mc.target + (cupNow ? ', +' + cupNow + ' cup dari pesanan ini' : '') + '</div></div>' +
      '<div class="mc-act"><button class="link" data-act="member-pick">Ganti</button><button class="link danger" data-act="member-clear">Lepas</button></div></div>' + stampDots(st, mc.target) +
      (va > 0 ? '<label class="check voucher"><input type="checkbox" data-change="voucher"' + (useVoucher ? ' checked' : '') + '> Pakai voucher ' + mc.pct + '% untuk 1 cup <span class="badge green">' + va + ' voucher</span></label>' : '') + '</div>';
  }
  function memberListHTML(q) {
    q = String(q || '').toLowerCase().trim(); const qd = q.replace(/\D/g, ''), mc = memberCfg();
    const list = S.pelanggan.filter(p => !q || p.nama.toLowerCase().indexOf(q) >= 0 || (qd.length >= 3 && String(p.hp || '').indexOf(qd) >= 0)).sort((a, b) => num(b.lastTs) - num(a.lastTs)).slice(0, 40);
    if (!list.length) return '<p class="muted pad">' + (S.pelanggan.length ? 'Tidak ditemukan. Tambahkan sebagai pelanggan baru di bawah.' : 'Belum ada pelanggan. Tambahkan di bawah.') + '</p>';
    return list.map(p => '<button class="member-item" data-act="member-select" data-id="' + esc(p.id) + '"><span><b>' + esc(p.nama) + '</b>' + (p.hp ? ' <small class="muted">' + esc(maskHp(p.hp)) + '</small>' : '') + '</span>' +
      '<span class="small">Stamp ' + (num(p.cups) % mc.target) + '/' + mc.target + (vAvail(p) ? ' <span class="badge green">' + vAvail(p) + ' voucher</span>' : '') + '</span></button>').join('');
  }
  function memberModal() {
    openModal('<h3>Pilih pelanggan</h3><input class="inp" type="search" placeholder="Cari nama atau no. HP…" aria-label="Cari pelanggan" data-input="member-search" autofocus>' +
      '<div id="member-list" class="member-list">' + memberListHTML('') + '</div>' +
      '<form data-form="member-new" class="member-new" autocomplete="off"><h4>Pelanggan baru</h4><div class="grid2"><div><label class="lbl">Nama</label><input class="inp" name="nama" required maxlength="40"></div>' +
      '<div><label class="lbl">No. HP (opsional, untuk membedakan nama sama)</label><input class="inp" name="hp" inputmode="tel" maxlength="16"></div></div>' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Tambah & pilih</button></div></form>');
  }
  function refreshPos() {
    const g = $('#menu-grid'), c = $('#cart'), o = $('#ob-btn'); if (g) g.innerHTML = gridHTML(); if (c) c.innerHTML = cartHTML();
    if (o) { const n = obList().length; o.textContent = 'Open bill' + (n ? ' (' + n + ')' : ''); o.classList.toggle('primary', !!n); }
    saveDraft();
  }
  function quickCash(total) {
    const out = [total];
    [5000, 10000, 20000, 50000, 100000].forEach(d => { const v = Math.ceil(total / d) * d; if (v > total && out.indexOf(v) < 0) out.push(v); });
    return out.sort((a, b) => a - b).slice(0, 5);
  }
  function payModal() {
    const t = calc();
    openModal('<form data-form="pay"><h3>Pembayaran</h3><div class="pay-total">' + rp(t.total) + '</div>' +
      '<div class="seg">' + ['Tunai', 'QRIS', 'Transfer'].map((m, i) => '<label><input type="radio" name="metode" value="' + m + '"' + (i === 0 ? ' checked' : '') + ' data-change="pay-method"><span>' + m + '</span></label>').join('') + '</div>' +
      '<div id="cash-box"><label class="lbl">Uang diterima</label><input class="inp lg" type="number" name="bayar" inputmode="numeric" min="0" step="1" data-input="pay-amt" autofocus>' +
      '<div class="quick">' + quickCash(t.total).map(v => '<button type="button" class="btn" data-act="pay-quick" data-v="' + v + '">' + (v === t.total ? 'Uang pas' : rp(v)) + '</button>').join('') + '</div>' +
      '<div class="kembali">Kembalian: <b id="kembali">-</b></div></div>' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary lg" id="pay-ok" disabled>Simpan Transaksi</button></div></form>');
  }
  function updatePay() {
    const f = $('form[data-form="pay"]'); if (!f) return;
    const t = calc(), cash = f.metode.value === 'Tunai', bayar = num(f.bayar.value);
    $('#cash-box').hidden = !cash;
    $('#kembali').textContent = bayar >= t.total ? rp(bayar - t.total) : (bayar ? 'Kurang ' + rp(t.total - bayar) : '-');
    $('#pay-ok').disabled = cash && bayar < t.total;
  }
  async function checkout(metode, bayar) {
    const sh = openShift(); if (!sh) throw new Error('Shift belum dibuka.');
    if (!cart.length) throw new Error('Keranjang kosong.');
    if (!discAllowed()) throw new Error('Diskon melebihi batas kasir. Minta PIN owner di tombol Diskon.');
    const now = Date.now(), t = calc(), nn = nextNo(now);
    const items = cart.map(c => { const m = S.menu.find(x => x.id === c.menuId); return { menuId: c.menuId, nama: c.nama, kategori: (m && m.kategori) || 'Lainnya', harga: c.harga, qty: c.qty, catatan: c.catatan || '', hpp: Math.round(menuHpp(m)) }; });
    const usage = {};
    items.forEach(it => { const m = S.menu.find(x => x.id === it.menuId); ((m && m.resep) || []).forEach(r => { usage[r.bahanId] = (usage[r.bahanId] || 0) + r.qty * it.qty; }); });
    const p = pelById(member), mc = memberCfg();
    if (t.mem > 0 && (!p || vAvail(p) < 1)) throw new Error('Voucher pelanggan tidak tersedia.');
    const cupCount = items.filter(i => isCupKat(i.kategori)).reduce((x, i) => x + i.qty, 0);
    const trx = {
      id: uid(), no: nn.no, ts: now, items, subtotal: t.sub, diskon: t.disc, diskonOleh: t.disc ? (disc.approvedBy || session.nama) : '', total: t.total,
      memberId: p ? p.id : undefined, memberNama: p ? p.nama : '', cupMember: p ? cupCount : 0, vPakai: !!(p && t.mem > 0), diskonMember: t.mem, vItem: t.memItem,
      hpp: items.reduce((a, i) => a + i.hpp * i.qty, 0), metode, bayar: metode === 'Tunai' ? bayar : t.total, kembali: metode === 'Tunai' ? bayar - t.total : 0,
      pelanggan: str(orderName, 40) || (p ? p.nama : ''), userId: session.id, userNama: session.nama, shiftId: sh.id, status: 'ok',
    };
    const ops = [['trx', trx], ['meta', nn.counter]];
    if (p) {
      const np = Object.assign({}, p, { cups: num(p.cups) + cupCount, vUsed: num(p.vUsed) + (t.mem > 0 ? 1 : 0), visits: num(p.visits) + 1, lastTs: now });
      trx.stampAfter = np.cups % mc.target; trx.target = mc.target; trx.vAvailAfter = Math.max(0, Math.floor(np.cups / mc.target) - np.vUsed); trx.pct = mc.pct;
      ops.push(['pelanggan', np]);
    }
    let minus = false;
    Object.keys(usage).forEach(bid => {
      const b = bahanById(bid); if (!b || b.noStok) return;
      const ns = r3(b.stok - usage[bid]); if (ns < 0) minus = true;
      ops.push(['bahan', Object.assign({}, b, { stok: ns })]);
      ops.push(['mutasi', { id: uid(), ts: now, bahanId: bid, jenis: 'jual', qty: -r3(usage[bid]), nilai: -Math.round(usage[bid] * num(b.harga)), ref: trx.id, ket: trx.no, userNama: session.nama }]);
    });
    if (obId) { trx.openBill = true; ops.push(obMeta(obList().filter(b => b.id !== obId))); }
    await commit(ops);
    cart = []; disc = { type: 'rp', val: 0 }; orderName = ''; member = null; useVoucher = false; obId = null;
    if (minus) toast('Perhatian: ada stok bahan yang minus. Cek halaman Stok.', 'err');
    return trx;
  }
  function receiptModal(t, fresh) {
    openModal((fresh ? '<h3 class="ok-text">Transaksi tersimpan</h3>' : '<h3>Detail Transaksi</h3>') + rcptBox(receiptLines(t)) +
      (t.status === 'void' ? '<p class="err-text small">Dibatalkan oleh ' + esc(t.voidBy) + ': ' + esc(t.voidReason) + '</p>' : '') +
      shareBlock('trx', t.id) +
      '<div class="modal-actions">' + (!fresh && t.status === 'ok' ? '<button class="btn danger left" data-act="void" data-id="' + esc(t.id) + '">Batalkan</button>' : '') +
      (cfg().printer ? '<button class="btn" data-act="print" data-k="trx" data-id="' + esc(t.id) + '">Cetak</button>' : '') +
      '<button class="btn primary" data-act="close">' + (fresh ? 'Pesanan Baru' : 'Tutup') + '</button></div>');
  }

  /* ---------- shift ---------- */
  function shiftOpenModal() {
    openModal('<form data-form="shift-open"><h3>Buka Shift</h3><p class="muted">Hitung uang tunai di laci sebagai modal awal (uang kembalian).</p>' +
      '<label class="lbl">Modal awal di laci (Rp)</label><input class="inp lg" type="number" name="modal" min="0" step="500" inputmode="numeric" required autofocus value="0">' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Buka Shift</button></div></form>');
  }
  async function shiftCloseModal() {
    const sh = openShift(); if (!sh) return;
    const nOb = obList().length;
    if (nOb && !confirm('Masih ada ' + nOb + ' open bill yang belum dibayar (' + rp(obList().reduce((a, b) => a + obTotal(b), 0)) + ').\n\nOpen bill tetap tersimpan dan bisa dibayar di shift berikutnya. Lanjut tutup shift?')) return;
    let info = '<p class="note">Hitung <b>semua uang tunai</b> di laci (termasuk modal awal), lalu masukkan jumlahnya. Hasil selisih akan dilihat oleh owner.</p>';
    if (isOwner()) {
      const s = await shiftSummary(sh);
      info = '<table class="tbl compact"><tr><td>Modal awal</td><td class="num">' + rp(sh.modalAwal) + '</td></tr><tr><td>Penjualan tunai (' + s.n + ' trx total)</td><td class="num">' + rp(s.tunai) + '</td></tr>' +
        '<tr><td>Kas masuk tunai</td><td class="num">' + rp(s.masuk) + '</td></tr><tr><td>Kas keluar tunai</td><td class="num">-' + rp(s.keluar) + '</td></tr>' +
        '<tr class="b"><td>Seharusnya di laci</td><td class="num" id="sc-exp" data-v="' + s.expected + '">' + rp(s.expected) + '</td></tr><tr><td class="muted">Penjualan non-tunai</td><td class="num muted">' + rp(s.non) + '</td></tr></table>';
    }
    openModal('<form data-form="shift-close"><h3>Tutup Shift</h3><p class="muted">Dibuka ' + esc(fdt(sh.openTs)) + ' oleh ' + esc(sh.userNama) + '</p>' + info +
      '<label class="lbl">Uang tunai yang ada di laci (Rp)</label><input class="inp lg" type="number" name="fisik" min="0" step="500" inputmode="numeric" required autofocus data-input="sc-fisik">' +
      (isOwner() ? '<div class="kembali">Selisih: <b id="sc-sel">-</b></div>' : '') + '<label class="lbl">Catatan (opsional)</label><input class="inp" name="ket" maxlength="100">' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Tutup Shift</button></div></form>');
  }
  function shiftViewModal(sh) {
    openModal('<h3>Laporan Shift</h3>' + rcptBox(shiftLines(sh)) + shareBlock('shift', sh.id) +
      '<div class="modal-actions">' + (cfg().printer ? '<button class="btn" data-act="print" data-k="shift" data-id="' + esc(sh.id) + '">Cetak</button>' : '') + '<button class="btn primary" data-act="close">Tutup</button></div>');
  }

  /* ---------- TRANSAKSI ---------- */
  function stat(k, v, cls) { return '<div class="stat"><div class="k">' + k + '</div><div class="v ' + (cls || '') + '">' + v + '</div></div>'; }
  async function pageTrx() {
    const list = (await byRange('trx', trxDate, trxDate)).sort((x, y) => y.ts - x.ts), ok = list.filter(okTrx);
    return '<header class="ph"><h2 class="script">Transaksi</h2><input type="date" class="inp auto" value="' + trxDate + '" max="' + todayKey() + '" data-change="trx-date"></header>' +
      '<p class="muted">' + esc(fdate(trxDate)) + '</p>' +
      '<div class="stats">' + stat('Transaksi', ok.length) + stat('Penjualan', rp(sum(ok, 'total'))) + stat('Tunai', rp(sum(ok.filter(t => t.metode === 'Tunai'), 'total'))) + stat('Non-tunai', rp(sum(ok.filter(t => t.metode !== 'Tunai'), 'total'))) + stat('Dibatalkan', list.length - ok.length, list.length - ok.length ? 'red' : '') + '</div>' +
      '<div class="card"><table class="tbl"><thead><tr><th>No</th><th>Jam</th><th>Item</th><th>Metode</th><th>Kasir</th><th class="num">Total</th></tr></thead><tbody>' +
      (list.map(t => '<tr class="click' + (t.status === 'void' ? ' void' : '') + '" data-act="trx-view" data-id="' + esc(t.id) + '"><td>' + esc(t.no) + '</td><td>' + ftime(t.ts) + '</td><td>' + esc(t.items.map(i => i.qty + '× ' + i.nama).join(', ')) + (t.pelanggan ? ' <span class="muted">· ' + esc(t.pelanggan) + '</span>' : '') + '</td><td>' + esc(t.metode) + '</td><td>' + esc(t.userNama) + '</td><td class="num">' + rp(t.total) + '</td></tr>').join('') ||
        '<tr><td colspan="6" class="muted center pad">Belum ada transaksi di tanggal ini.</td></tr>') + '</tbody></table></div>';
  }
  function voidModal(id) {
    openModal('<form data-form="void" autocomplete="off"><h3>Batalkan Transaksi</h3><p class="muted">Stok bahan akan dikembalikan. Butuh persetujuan PIN owner.</p><input type="hidden" name="id" value="' + esc(id) + '">' +
      '<label class="lbl">Alasan pembatalan</label><input class="inp" name="alasan" required maxlength="100" autofocus placeholder="cth: salah input menu">' +
      '<label class="lbl">PIN owner</label><input class="inp" name="pin" type="password" inputmode="numeric" maxlength="6" required>' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Kembali</button><button class="btn danger">Batalkan Transaksi</button></div></form>');
  }

  /* ---------- PELANGGAN ---------- */
  function memRows() {
    const mc = memberCfg(), q = memSearch.toLowerCase().trim(), qd = q.replace(/\D/g, '');
    const list = S.pelanggan.filter(p => !q || p.nama.toLowerCase().indexOf(q) >= 0 || (qd.length >= 3 && String(p.hp || '').indexOf(qd) >= 0)).sort((a, b) => num(b.cups) - num(a.cups) || byName(a, b));
    return list.map(p => '<tr' + (isOwner() ? ' class="click" data-act="member-edit" data-id="' + esc(p.id) + '"' : '') + '><td><b>' + esc(p.nama) + '</b></td><td>' + esc(maskHp(p.hp) || '-') + '</td><td class="num"><b>' + num(p.cups) + '</b></td>' +
      '<td>' + stampDots(num(p.cups) % mc.target, mc.target) + '</td><td>' + (vAvail(p) ? '<span class="badge green">' + vAvail(p) + ' voucher</span>' : '<span class="muted">-</span>') + '</td><td class="num">' + num(p.vUsed) + '</td><td class="num">' + num(p.visits) + '</td><td>' + (p.lastTs ? esc(fdt(p.lastTs)) : '-') + '</td></tr>').join('') ||
      '<tr><td colspan="8" class="muted center pad">' + (S.pelanggan.length ? 'Tidak ditemukan.' : 'Belum ada pelanggan. Tambahkan dari layar Kasir → "Pelanggan member".') + '</td></tr>';
  }
  function pagePelanggan() {
    const mc = memberCfg(), totVa = S.pelanggan.reduce((x, p) => x + vAvail(p), 0);
    return '<header class="ph"><h2 class="script">Pelanggan</h2><label class="searchbox auto-w">' + ic('search') + '<input class="inp" type="search" placeholder="Cari nama / no. HP…" aria-label="Cari pelanggan" data-input="mem-page-search" value="' + esc(memSearch) + '"></label>' +
      '<button class="btn primary" data-act="member-add">Pelanggan baru</button></header>' +
      (mc.aktif ? '<p class="note">Program stamp: setiap <b>' + mc.target + ' cup minuman</b> = 1 voucher <b>potongan ' + mc.pct + '% untuk 1 cup</b> di pesanan berikutnya. Yang dihitung hanya kategori <b>' + esc(cupKatList().join(', ') || '-') + '</b>; makanan dan tambahan tidak dapat stamp.</p>'
        : '<div class="warn-banner">Program stamp pelanggan sedang nonaktif. Owner bisa menyalakannya di Setelan.</div>') +
      '<div class="stats">' + stat('Jumlah pelanggan', S.pelanggan.length) + stat('Total cup member', S.pelanggan.reduce((x, p) => x + num(p.cups), 0)) + stat('Voucher siap dipakai', totVa, totVa ? 'ok' : '') + stat('Voucher sudah dipakai', sum(S.pelanggan, 'vUsed')) + '</div>' +
      '<div class="card"><table class="tbl"><thead><tr><th>Nama</th><th>No. HP</th><th class="num">Total cup</th><th>Stamp</th><th>Voucher</th><th class="num">Terpakai</th><th class="num">Kunjungan</th><th>Terakhir datang</th></tr></thead><tbody id="mem-tbody">' + memRows() + '</tbody></table></div>' +
      '<p class="muted small">Data pelanggan hanya tersimpan di tablet ini dan ikut di file backup terkunci. ' + (isOwner() ? 'Ketuk nama untuk mengubah atau menghapus.' : 'No. HP disamarkan untuk kasir.') + '</p>';
  }
  function memberEditModal(id) {
    const p = pelById(id); if (!p) return;
    openModal('<form data-form="member-edit" autocomplete="off"><h3>Ubah Pelanggan</h3><input type="hidden" name="id" value="' + esc(p.id) + '">' +
      '<div class="grid2"><div><label class="lbl">Nama</label><input class="inp" name="nama" required maxlength="40" value="' + esc(p.nama) + '"></div><div><label class="lbl">No. HP</label><input class="inp" name="hp" inputmode="tel" maxlength="16" value="' + esc(p.hp || '') + '"></div></div>' +
      '<p class="muted small mt">Total ' + num(p.cups) + ' cup, ' + num(p.visits) + ' kunjungan, ' + num(p.vUsed) + ' voucher terpakai, ' + vAvail(p) + ' voucher tersedia.</p>' +
      '<div class="modal-actions"><button type="button" class="btn danger left" data-act="member-del" data-id="' + esc(p.id) + '">Hapus</button><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Simpan</button></div></form>');
  }

  /* ---------- KAS ---------- */
  function kasRow(k, own) {
    const batal = k.status === 'batal';
    return '<tr class="' + (batal ? 'void' : '') + '"><td>' + esc(fdt(k.ts)) + '</td><td>' + (isPindah(k) ? '<span class="badge">Pindah</span>' : k.jenis === 'masuk' ? '<span class="badge green">Masuk</span>' : '<span class="badge red">Keluar</span>') + '</td><td>' + esc(k.kategori) + (k.katLama ? '<br><small class="muted">dulu: ' + esc(k.katLama) + '</small>' : '') + '</td><td>' + esc(k.ket) +
      (batal ? '<br><small class="err-text">Dibatalkan ' + esc(k.batalBy) + ': ' + esc(k.batalReason) + '</small>' : '') + '</td><td>' + esc(akunLbl(k.metode)) + '</td><td>' + esc(k.userNama) + '</td><td class="num">' + (k.jenis === 'keluar' ? '-' : '') + rp(k.jumlah) + '</td>' +
      (own ? '<td>' + (batal ? '' : (isPindah(k) ? '' : '<button class="link" data-act="kas-kat" data-id="' + esc(k.id) + '">Ubah kategori</button><br>') + '<button class="link danger" data-act="kas-batal" data-id="' + esc(k.id) + '">Batalkan</button>') + '</td>' : '') + '</tr>';
  }
  async function pageKas() {
    const own = isOwner(), btns = (own ? '<button class="btn" data-act="kas-pindah">Pindah dana</button>' : '') + '<button class="btn" data-act="kas-new" data-j="masuk">Kas masuk</button><button class="btn primary" data-act="kas-new" data-j="keluar">Kas keluar</button>';
    const head = '<thead><tr><th>Waktu</th><th>Jenis</th><th>Kategori</th><th>Keterangan</th><th>Akun</th><th>Oleh</th><th class="num">Jumlah</th>' + (own ? '<th></th>' : '') + '</tr></thead>';
    if (!own) {
      const sh = openShift();
      if (!sh) return '<header class="ph"><h2 class="script">Kas</h2></header><div class="empty-state"><p class="muted">Buka shift dulu untuk mencatat kas.</p></div>';
      const list = (await byKey('kas', 'shiftId', sh.id)).sort((x, y) => y.ts - x.ts);
      return '<header class="ph"><h2 class="script">Kas — shift ini</h2>' + btns + '</header><div class="card"><table class="tbl">' + head + '<tbody>' +
        (list.map(k => kasRow(k, false)).join('') || '<tr><td colspan="7" class="muted center pad">Belum ada catatan kas di shift ini.</td></tr>') + '</tbody></table></div>' +
        '<p class="note">Catat setiap uang yang diambil dari / dimasukkan ke laci (cth: beli es batu, gas). Catatan yang salah hanya bisa dibatalkan owner.</p>';
    }
    const list = (await byRange('kas', kasFrom, kasTo)).sort((x, y) => y.ts - x.ts), ok = list.filter(okKas);
    const tx = (await byRange('trx', kasFrom, kasTo)).filter(okTrx), jual = sum(tx, 'total'), op = ok.filter(k => !isPindah(k));
    const masuk = sum(op.filter(k => k.jenis === 'masuk'), 'jumlah'), keluar = sum(op.filter(k => k.jenis === 'keluar'), 'jumlah'), net = jual + masuk - keluar;
    const arus = m => { const t = m === 'Tunai', ks = ok.filter(k => (k.metode === 'Tunai') === t); return sum(tx.filter(x => (x.metode === 'Tunai') === t), 'total') + sum(ks.filter(k => k.jenis === 'masuk'), 'jumlah') - sum(ks.filter(k => k.jenis === 'keluar'), 'jumlah'); };
    const aT = arus('Tunai'), aB = arus('Non-tunai'), sw = cfg().saldo;
    let saldoHtml = '';
    if (sw && sw.tgl) {
      const tx2 = (await byRange('trx', sw.tgl, todayKey())).filter(okTrx), ks2 = (await byRange('kas', sw.tgl, todayKey())).filter(okKas);
      const now = m => { const t = m === 'Tunai', ks = ks2.filter(k => (k.metode === 'Tunai') === t); return sum(tx2.filter(x => (x.metode === 'Tunai') === t), 'total') + sum(ks.filter(k => k.jenis === 'masuk'), 'jumlah') - sum(ks.filter(k => k.jenis === 'keluar'), 'jumlah'); };
      const sT = num(sw.tunai) + now('Tunai'), sB = num(sw.bank) + now('Non-tunai');
      saldoHtml = '<div class="stats">' + stat('Saldo Tunai sekarang', rp(sT), sT >= 0 ? 'ok' : 'red') + stat('Saldo ' + esc(bankNama()) + ' sekarang', rp(sB), sB >= 0 ? 'ok' : 'red') + '</div><p class="muted small">Dihitung dari saldo awal ' + esc(fdate(sw.tgl)) + ' (Setelan) + semua penjualan &amp; kas sejak tanggal itu.</p>';
    }
    return '<header class="ph"><h2 class="script">Kas</h2><input type="date" class="inp auto" value="' + kasFrom + '" data-change="kas-from"><span>s/d</span><input type="date" class="inp auto" value="' + kasTo + '" data-change="kas-to">' + btns + '</header>' +
      '<div class="stats">' + stat('Penjualan (otomatis)', rp(jual)) + stat('Kas masuk lain', rp(masuk)) + stat('Kas keluar', rp(keluar), 'red') + stat('Arus kas bersih', rp(net), net >= 0 ? 'ok' : 'red') + '</div>' +
      saldoHtml + '<div class="stats">' + stat('Arus Tunai di periode ini', rp(aT), aT >= 0 ? '' : 'red') + stat('Arus ' + esc(bankNama()) + ' di periode ini', rp(aB), aB >= 0 ? '' : 'red') + '</div>' +
      (saldoHtml ? '' : '<p class="note">Angka di atas adalah <b>arus uang</b> selama tanggal yang dipilih, <b>bukan saldo</b>. Untuk melihat saldo sekarang, isi <b>Setelan → Saldo awal akun kas</b>.</p>') +
      '<div class="card"><table class="tbl">' + head + '<tbody>' + (list.map(k => kasRow(k, true)).join('') || '<tr><td colspan="8" class="muted center pad">Belum ada catatan kas di periode ini.</td></tr>') + '</tbody></table></div>' +
      '<p class="note">Penjualan tunai masuk ke akun <b>Tunai</b>, penjualan QRIS &amp; transfer masuk ke akun <b>' + esc(bankNama()) + '</b> — otomatis. Setor tunai ke bank atau tarik tunai dicatat lewat <b>Pindah dana</b> (tidak dihitung sebagai pemasukan/biaya). Catatan kas tidak bisa dihapus — hanya dibatalkan dengan alasan.</p>';
  }
  function kasModal(jenis) {
    const cats = jenis === 'masuk' ? KAS_MASUK : KAS_KELUAR;
    openModal('<form data-form="kas-save"><h3>' + (jenis === 'masuk' ? 'Kas Masuk' : 'Kas Keluar') + '</h3><input type="hidden" name="jenis" value="' + jenis + '">' +
      '<label class="lbl">Kategori</label><select class="inp" name="kategori">' + cats.map(c => '<option>' + esc(c) + '</option>').join('') + '</select>' +
      '<label class="lbl">Jumlah (Rp)</label><input class="inp lg" type="number" name="jumlah" min="1" step="1" inputmode="numeric" required autofocus>' +
      '<label class="lbl">Akun (uang ' + (jenis === 'masuk' ? 'masuk ke' : 'keluar dari') + ')</label><select class="inp" name="metode">' + akunOpts('Tunai') + '</select>' +
      (isOwner() ? '<label class="lbl">Tanggal</label><input class="inp" type="date" name="tgl" value="' + todayKey() + '" max="' + todayKey() + '"><p class="muted small">Ganti tanggal bila mencatat pengeluaran yang terlewat.</p>' : '') +
      '<label class="lbl">Keterangan</label><input class="inp" name="ket" maxlength="100" placeholder="cth: beli gas 3kg · mkn siang 3 org">' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Simpan</button></div></form>');
  }
  function kasKatModal(k) {
    const cats = k.jenis === 'masuk' ? KAS_MASUK : KAS_KELUAR;
    openModal('<form data-form="kas-kat"><h3>Ubah Kategori</h3><p>' + esc(fdt(k.ts)) + ' · ' + rp(k.jumlah) + ' · ' + esc(k.ket) + '</p><input type="hidden" name="id" value="' + esc(k.id) + '">' +
      '<label class="lbl">Kategori baru</label><select class="inp" name="kategori">' + cats.map(c => '<option' + (c === k.kategori ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select>' +
      '<p class="muted small">Jumlah uang dan akun tidak berubah. Kategori lama tetap tercatat sebagai jejak.</p>' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Simpan</button></div></form>');
  }

  function saldoFrom(fd) {
    const t = String(fd.get('saldoTgl') || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null;
    if (t > todayKey()) throw new Error('Tanggal saldo awal tidak boleh di masa depan.');
    return { tgl: t, tunai: Math.max(0, Math.round(num(fd.get('saldoTunai')))), bank: Math.max(0, Math.round(num(fd.get('saldoBank')))) };
  }
  function kasPindahModal() {
    openModal('<form data-form="kas-pindah"><h3>Pindah Dana</h3><p class="muted small">Untuk setor uang laci ke rekening, atau tarik tunai dari rekening untuk laci. Tidak dihitung sebagai pemasukan atau biaya.</p>' +
      '<label class="lbl">Arah</label><select class="inp" name="arah"><option value="t2b">Tunai → ' + esc(bankNama()) + ' (setor)</option><option value="b2t">' + esc(bankNama()) + ' → Tunai (tarik tunai)</option></select>' +
      '<label class="lbl">Jumlah (Rp)</label><input class="inp lg" type="number" name="jumlah" min="1" step="1" inputmode="numeric" required>' +
      '<label class="lbl">Tanggal</label><input class="inp" type="date" name="tgl" value="' + todayKey() + '" max="' + todayKey() + '">' +
      '<label class="lbl">Keterangan</label><input class="inp" name="ket" maxlength="100" placeholder="cth: setor omzet minggu ini">' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Simpan</button></div></form>');
  }
  // Waktu catatan kas: hari ini = sekarang; tanggal lain (khusus owner) = jam 12.00 hari itu.
  function kasTs(tgl) {
    if (!tgl || tgl === todayKey() || !/^\d{4}-\d{2}-\d{2}$/.test(tgl)) return { ts: Date.now(), now: true };
    const d = new Date(tgl + 'T12:00:00'); if (isNaN(d) || d.getTime() > Date.now()) throw new Error('Tanggal tidak valid.');
    return { ts: d.getTime(), now: false };
  }

  /* ---------- STOK ---------- */
  async function stokMasukOfKas(k) {
    if (!k || k.jenis !== 'keluar') return null;
    const L = await idbAll('mutasi', 'ts', IDBKeyRange.bound(num(k.ts) - 5000, num(k.ts) + 5000));
    return L.find(m => m.kasId === k.id && m.status !== 'batal' && (m.jenis === 'masuk' || m.jenis === 'awal')) || null;
  }
  // Operasi pembatalan stok masuk / stok awal: stok dikurangi, harga per satuan dikembalikan, jejak koreksi dicatat.
  function batalStokOps(m, b, alasan, now) {
    const newStok = r3(b.stok - m.qty);
    let harga = num(b.harga);
    if (m.prevHarga != null) harga = num(m.prevHarga);
    else if (newStok > 0 && num(m.nilai) > 0) harga = Math.max(0, (Math.max(0, num(b.stok)) * num(b.harga) - num(m.nilai)) / newStok);
    return { newStok, ops: [['bahan', Object.assign({}, b, { stok: newStok, harga: Math.round(harga * 100) / 100 })],
      ['mutasi', Object.assign({}, m, { status: 'batal', batalTs: now, batalBy: session.nama, batalReason: alasan })],
      ['mutasi', { id: uid(), ts: now, bahanId: b.id, jenis: 'koreksi', qty: -m.qty, nilai: -num(m.nilai), ref: 'batal:' + m.id, ket: 'Batal ' + (m.jenis === 'awal' ? 'stok awal' : m.jenis === 'import' ? 'import' : 'stok masuk') + ': ' + alasan, userNama: session.nama }]] };
  }
  async function utangList() { return (await idbAll('mutasi')).filter(m => m.jenis === 'masuk' && m.status !== 'batal' && num(m.utang) > 0 && !m.lunas && !(bahanById(m.bahanId) || {}).titipan).sort((a, b) => a.ts - b.ts); }
  // Barang titipan "bayar nanti": yang dibayar = jumlah yang LAKU × harga setor, dikurangi yang sudah dibayar.
  // Dihitung sejak stok titipan pertama yang dicatat "bayar nanti".
  async function titipHutang() {
    const tb = S.bahan.filter(b => b.titipan); if (!tb.length) return [];
    const mut = await idbAll('mutasi'), kas = (await idbAll('kas')).filter(k => okKas(k) && k.titipBahanId);
    return tb.map(b => {
      const ms = mut.filter(m => m.bahanId === b.id);
      const marks = ms.filter(m => m.jenis === 'masuk' && m.status !== 'batal' && (m.titipNanti || num(m.utang) > 0));
      if (!marks.length) return null;
      const start = Math.min.apply(null, marks.map(m => num(m.ts))), since = ms.filter(m => num(m.ts) >= start);
      const masuk = sum(since.filter(m => m.jenis === 'masuk' && m.status !== 'batal'), 'qty');
      const keluar = -sum(since.filter(m => ['retur', 'rusak', 'pakai'].indexOf(m.jenis) >= 0), 'qty');
      // Cara hitung titipan: laku = titip masuk − retur/rusak − sisa barang sekarang (sama seperti menghitung sisa roti di etalase).
      const laku = Math.max(0, masuk - keluar - Math.max(0, num(b.stok)));
      const harus = Math.round(Math.max(0, laku) * num(b.harga)), paid = sum(kas.filter(k => k.titipBahanId === b.id && num(k.ts) >= start), 'jumlah');
      return { b, start, masuk: r3(masuk) + 0, laku: r3(laku) + 0, keluar: r3(keluar) + 0, harus, paid, sisa: harus - paid };
    }).filter(Boolean);
  }
  async function titipCard() {
    const L = await titipHutang(); if (!L.length) return '';
    const tot = L.reduce((a, r) => a + Math.max(0, r.sisa), 0);
    return '<div class="card"><h3>Titipan — yang harus dibayar <span class="badge ' + (tot ? 'red' : 'green') + '">' + rp(tot) + '</span></h3><table class="tbl"><thead><tr><th>Barang</th><th>Penitip</th><th class="num">Titip masuk</th><th class="num">Laku</th><th class="num">Retur / rusak</th><th class="num">Sisa barang</th><th class="num">Harga setor</th><th class="num">Harus dibayar</th><th class="num">Sudah dibayar</th><th class="num">Sisa bayar</th><th></th></tr></thead><tbody>' +
      L.map(r => '<tr><td>' + esc(r.b.nama) + '</td><td>' + esc(r.b.penitip || '-') + '</td><td class="num">' + fq(r.masuk) + '</td><td class="num"><b>' + fq(r.laku) + '</b></td><td class="num">' + fq(r.keluar) + '</td><td class="num">' + fq(r.b.stok) + ' <small class="muted">(' + rp(Math.max(0, num(r.b.stok)) * num(r.b.harga)) + ')</small></td><td class="num">' + rp(r.b.harga) + '</td><td class="num">' + rp(r.harus) + '</td><td class="num">' + rp(r.paid) + '</td><td class="num"><b>' + (r.sisa < 0 ? '<span class="muted">lebih ' + rp(-r.sisa) + '</span>' : rp(r.sisa)) + '</b></td><td>' + (r.sisa > 0 ? '<button class="btn sm primary" data-act="titip-bayar" data-id="' + esc(r.b.id) + '">Bayar</button>' : '') + '</td></tr>').join('') +
      '</tbody></table><p class="muted small pad-x">Dihitung sejak ' + esc(fdt(Math.min.apply(null, L.map(r => r.start)))) + '. Sisa barang belum perlu dibayar — dibayar setelah laku. Barang yang dikembalikan ke penitip catat lewat <b>Keluar → Retur</b>.</p></div>';
  }
  async function utangCard() {
    const L = await utangList(); if (!L.length) return '';
    const sisa = m => Math.max(0, num(m.utang) - num(m.dibayar)), tot = L.reduce((a, m) => a + sisa(m), 0);
    return '<div class="card"><h3>Belum dibayar <span class="badge red">' + rp(tot) + '</span></h3><table class="tbl"><thead><tr><th>Tanggal masuk</th><th>Barang</th><th>Penitip / ket.</th><th class="num">Jumlah</th><th class="num">Nilai</th><th class="num">Sudah dibayar</th><th class="num">Sisa</th><th></th></tr></thead><tbody>' +
      L.map(m => { const b = bahanById(m.bahanId) || { nama: '(bahan dihapus)', satuan: '' };
        return '<tr><td>' + esc(fdt(m.ts)) + '</td><td>' + esc(b.nama) + '</td><td>' + esc(b.penitip || m.ket || '') + '</td><td class="num">' + fq(m.qty) + ' ' + esc(b.satuan) + '</td><td class="num">' + rp(m.utang) + '</td><td class="num">' + rp(m.dibayar || 0) + '</td><td class="num"><b>' + rp(sisa(m)) + '</b></td><td><button class="btn sm primary" data-act="utang-bayar" data-id="' + esc(m.id) + '">Bayar</button></td></tr>'; }).join('') +
      '</tbody></table><p class="muted small pad-x">Untuk barang titipan: cek dulu laporan "Setoran Barang Titipan" (yang laku). Kalau ada sisa yang diretur, bayar sesuai yang laku lalu centang <b>Lunas</b>.</p></div>';
  }
  async function pageStok() {
    const own = isOwner(), utang = own ? (await titipCard()) + (await utangCard()) : '', list = bahanSorted().sort((x, y) => (x.noStok ? 1 : 0) - (y.noStok ? 1 : 0)), nilai = list.filter(b => !b.noStok).reduce((a, b) => a + Math.max(0, num(b.stok)) * num(b.harga), 0);
    return '<header class="ph"><h2 class="script">Stok Bahan</h2>' + (own ? '<button class="btn" data-act="import-open">Import Excel</button><button class="btn" data-act="bahan-new">Bahan baru</button><button class="btn" data-act="opname">Stok opname</button><button class="btn primary" data-act="stok-in">Stok masuk</button>' : '') + '</header>' +
      '<div class="stats">' + stat('Jenis bahan', list.length) + stat('Stok menipis', lowStock().length, lowStock().length ? 'red' : 'ok') + (own ? stat('Nilai stok (HPP)', rp(nilai)) : '') + '</div>' + utang +
      '<div class="card"><table class="tbl"><thead><tr><th>Bahan</th><th class="num">Stok</th><th>Satuan</th><th class="num">Minimum</th>' + (own ? '<th class="num">Harga / satuan</th><th class="num">Nilai</th><th></th>' : '') + '<th>Status</th></tr></thead><tbody>' +
      (list.map(b => {
        const low = num(b.stok) <= num(b.min), ns = !!b.noStok;
        return '<tr' + (ns ? ' class="untracked"' : '') + '><td><b>' + esc(b.nama) + '</b>' + (b.titipan ? ' <span class="badge amber">Titipan' + (b.penitip ? ': ' + esc(b.penitip) : '') + '</span>' : '') + '</td><td class="num' + (num(b.stok) < 0 && !ns ? ' red-text' : '') + '">' + (ns ? '-' : fq(b.stok)) + '</td><td>' + esc(b.satuan) + '</td><td class="num">' + (ns ? '-' : fq(b.min)) + '</td>' +
          (own ? '<td class="num">' + rp(b.harga) + '</td><td class="num">' + (ns ? '-' : rp(Math.max(0, b.stok) * b.harga)) + '</td><td class="nowrap"><button class="link" data-act="stok-in" data-id="' + esc(b.id) + '">Masuk</button> · ' + (ns ? '' : '<button class="link" data-act="stok-out" data-id="' + esc(b.id) + '">Keluar</button> · ') + '<button class="link" data-act="bahan-edit" data-id="' + esc(b.id) + '">Ubah</button> · <button class="link" data-act="mutasi" data-id="' + esc(b.id) + '">Riwayat</button></td>' : '') +
          '<td>' + (ns ? '<span class="badge gray">Tidak dilacak</span>' : num(b.stok) <= 0 ? '<span class="badge red">Habis</span>' : low ? '<span class="badge amber">Menipis</span>' : '<span class="badge green">Aman</span>') + '</td></tr>';
      }).join('') || '<tr><td colspan="8" class="muted center pad">Belum ada bahan.</td></tr>') + '</tbody></table></div>' +
      (own ? '<p class="note">Stok bahan berkurang otomatis setiap ada penjualan, sesuai <b>resep</b> di halaman Menu. Lakukan <b>Stok Opname</b> (hitung fisik) secara rutin. Bahan "Tidak dilacak" (mis. es batu, air) tetap dihitung di HPP, tapi stoknya tidak dipotong dan tidak memicu peringatan.</p>' : '');
  }
  function bahanModal(id) {
    const b = bahanById(id) || {};
    openModal('<form data-form="bahan-save"><h3>' + (id ? 'Ubah' : 'Tambah') + ' Bahan</h3><input type="hidden" name="id" value="' + esc(id || '') + '">' +
      '<label class="lbl">Nama bahan</label><input class="inp" name="nama" required maxlength="50" autofocus value="' + esc(b.nama || '') + '">' +
      '<div class="grid2"><div><label class="lbl">Satuan</label><input class="inp" name="satuan" required maxlength="15" list="sat-list" value="' + esc(b.satuan || '') + '" placeholder="gram / ml / pcs"><datalist id="sat-list"><option value="gram"><option value="ml"><option value="pcs"><option value="lembar"><option value="botol"></datalist></div>' +
      '<div><label class="lbl">Stok minimum (peringatan)</label><input class="inp" type="number" name="min" min="0" step="any" value="' + (b.min != null ? num(b.min) : '') + '"></div>' +
      (id ? '' : '<div><label class="lbl">Stok awal</label><input class="inp" type="number" name="stok" min="0" step="any" value="0"></div>') +
      '<div><label class="lbl">Harga per 1 satuan (Rp)</label><input class="inp" type="number" name="harga" min="0" step="any" value="' + (b.harga != null ? num(b.harga) : '') + '"></div></div>' +
      '<label class="check"><input type="checkbox" name="lacak"' + (b.noStok ? '' : ' checked') + '> Lacak stok bahan ini (matikan untuk es batu, air, atau bahan yang belum dihitung)</label>' +
      '<p class="note">Contoh: kopi 1 kg = Rp250.000 → satuan <b>gram</b>, harga per gram <b>250</b>. ' + (id ? 'Jumlah stok diubah lewat Stok Masuk atau Stok Opname.' : '') + '</p>' +
      '<div class="modal-actions">' + (id ? '<button type="button" class="btn danger left" data-act="bahan-del" data-id="' + esc(id) + '">Hapus</button>' : '') + '<button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Simpan</button></div></form>');
  }
  function uniqBahanName(nama, selfId) {
    let n = nama, i = 2;
    while (S.bahan.some(b => b.id !== selfId && b.nama.toLowerCase() === n.toLowerCase())) n = nama + ' (' + (i++) + ')';
    return n;
  }
  function bahanOptions(sel) { return bahanSorted().map(b => '<option value="' + esc(b.id) + '"' + (b.id === sel ? ' selected' : '') + '>' + esc(b.nama) + ' (' + esc(b.satuan) + ')</option>').join(''); }
  function stokInModal(id) {
    if (!S.bahan.length) { toast('Tambahkan bahan dulu.', 'err'); return; }
    const b0 = bahanById(id) || bahanSorted()[0], tit = !!(b0 && b0.titipan);
    openModal('<form data-form="stok-in"><h3>Stok Masuk / Pembelian</h3><label class="lbl">Bahan</label><select class="inp" name="bahanId" data-change="stokin-bahan">' + bahanOptions(b0 && b0.id) + '</select>' +
      '<div class="grid2"><div><label class="lbl">Jumlah masuk (satuan bahan)</label><input class="inp" type="number" name="qty" min="0.001" step="any" required autofocus></div>' +
      '<div id="stokin-total"' + (tit ? ' hidden' : '') + '><label class="lbl">Total harga beli (Rp)</label><input class="inp" type="number" name="total" min="0" step="1"></div>' +
      '<div id="stokin-setor"' + (tit ? '' : ' hidden') + '><label class="lbl">Harga setor per pcs (Rp)</label><input class="inp" type="number" name="setor" min="0" step="1" value="' + (tit ? Math.round(num(b0.harga)) : '') + '"></div></div>' +
      '<p class="muted small" id="stokin-tit"' + (tit ? '' : ' hidden') + '>Barang titipan: isi <b>harga per pcs</b>, bukan total. "Bayar nanti" = dibayar sesuai jumlah yang <b>laku</b>; sisa barang belum perlu dibayar.</p>' +
      '<label class="lbl">Keterangan / supplier</label><input class="inp" name="ket" maxlength="80">' +
      '<label class="lbl">Pembayaran</label><div class="seg seg-col">' +
      [['sekarang', 'Bayar sekarang', 'Langsung dicatat sebagai Kas Keluar'], ['nanti', 'Bayar nanti', 'Masuk daftar "Belum dibayar" di halaman Stok — dibayar di akhir (mis. roti titipan)'], ['tidak', 'Tidak dicatat di kas', 'Mis. stok pemberian / sudah dicatat terpisah']]
        .map(o => '<label><input type="radio" name="bayar" value="' + o[0] + '"' + (o[0] === (tit ? 'nanti' : 'sekarang') ? ' checked' : '') + '><span>' + o[1] + '<small>' + o[2] + '</small></span></label>').join('') + '</div>' +
      '<label class="lbl">Dibayar dari (bila bayar sekarang)</label><select class="inp" name="metode"><option value="Non-tunai">' + esc(bankNama()) + ' (transfer / QRIS)</option><option value="Tunai">Tunai dari laci kasir</option></select>' +
      '<p class="note">Contoh: susu 1 liter × 10 kotak = <b>10000</b> ml, total Rp200.000. Harga per satuan dihitung otomatis (rata-rata).</p>' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Simpan</button></div></form>');
  }
  async function titipBayarModal(id) {
    const r = (await titipHutang()).find(x => x.b.id === id); if (!r || r.sisa <= 0) { toast('Tidak ada yang perlu dibayar.', 'err'); return; }
    openModal('<form data-form="titip-bayar"><h3>Bayar Penitip</h3><input type="hidden" name="id" value="' + esc(id) + '">' +
      '<table class="tbl compact"><tr><td>Barang</td><td class="num"><b>' + esc(r.b.nama) + '</b>' + (r.b.penitip ? ' · ' + esc(r.b.penitip) : '') + '</td></tr><tr><td>Laku</td><td class="num">' + fq(r.laku) + ' pcs × ' + rp(r.b.harga) + ' = ' + rp(r.harus) + '</td></tr><tr><td>Sudah dibayar</td><td class="num">' + rp(r.paid) + '</td></tr><tr><td><b>Sisa bayar</b></td><td class="num"><b>' + rp(r.sisa) + '</b></td></tr></table>' +
      '<label class="lbl">Jumlah dibayar (Rp)</label><input class="inp lg" type="number" name="jumlah" min="1" step="1" value="' + r.sisa + '" required>' +
      '<label class="lbl">Dibayar dari</label><select class="inp" name="metode">' + akunOpts('Tunai') + '</select>' +
      '<label class="lbl">Tanggal bayar</label><input class="inp" type="date" name="tgl" value="' + todayKey() + '" max="' + todayKey() + '">' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Simpan pembayaran</button></div></form>');
  }
  async function utangBayarModal(id) {
    const m = await getOne('mutasi', id); if (!m || m.lunas || m.status === 'batal') { toast('Sudah lunas / tidak ditemukan.', 'err'); return; }
    const b = bahanById(m.bahanId) || { nama: '-', satuan: '' }, sisa = Math.max(0, num(m.utang) - num(m.dibayar));
    openModal('<form data-form="utang-bayar"><h3>Bayar ' + esc(b.titipan ? 'Penitip' : 'Pembelian') + '</h3><input type="hidden" name="id" value="' + esc(m.id) + '">' +
      '<p><b>' + esc(b.nama) + '</b> ' + fq(m.qty) + ' ' + esc(b.satuan) + (b.penitip ? ' · ' + esc(b.penitip) : '') + '<br><span class="muted">Masuk ' + esc(fdt(m.ts)) + ' · nilai ' + rp(m.utang) + ' · sudah dibayar ' + rp(m.dibayar || 0) + '</span></p>' +
      '<label class="lbl">Jumlah dibayar (Rp)</label><input class="inp lg" type="number" name="jumlah" min="0" step="1" value="' + sisa + '" required>' +
      '<label class="lbl">Dibayar dari</label><select class="inp" name="metode">' + akunOpts('Tunai') + '</select>' +
      '<label class="lbl">Tanggal bayar</label><input class="inp" type="date" name="tgl" value="' + todayKey() + '" max="' + todayKey() + '">' +
      '<label class="check"><input type="checkbox" name="lunas" checked> Tandai lunas (sisa tidak perlu dibayar lagi, mis. ada yang diretur)</label>' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Simpan pembayaran</button></div></form>');
  }
  function stokOutModal(id) {
    const b = bahanById(id); if (!b) return;
    openModal('<form data-form="stok-out"><h3>Stok Keluar: ' + esc(b.nama) + '</h3><input type="hidden" name="bahanId" value="' + esc(b.id) + '">' +
      '<p class="muted">Stok sekarang: <b>' + fq(b.stok) + ' ' + esc(b.satuan) + '</b></p>' +
      '<label class="lbl">Jumlah keluar (' + esc(b.satuan) + ')</label><input class="inp lg" type="number" name="qty" min="0.001" step="any" required autofocus>' +
      '<label class="lbl">Alasan</label><div class="seg seg-col">' +
      [['retur', 'Retur ke penitip / supplier', 'Barang dikembalikan, tidak dihitung rugi'], ['rusak', 'Rusak / basi / terbuang', 'Dihitung sebagai rugi stok di laporan'], ['pakai', 'Dipakai sendiri / sampel / tester', 'Dihitung sebagai rugi stok di laporan']]
        .map((o, i) => '<label><input type="radio" name="alasan" value="' + o[0] + '"' + (i === (b.titipan ? 0 : 1) ? ' checked' : '') + '><span>' + o[1] + '<small>' + o[2] + '</small></span></label>').join('') + '</div>' +
      '<label class="check"><input type="checkbox" name="refund"> Penitip/supplier mengembalikan uang (catat sebagai Kas Masuk)</label>' +
      '<label class="lbl">Keterangan</label><input class="inp" name="ket" maxlength="80" placeholder="' + (b.titipan ? 'cth: sisa tidak laku, dikembalikan ke ' + esc(b.penitip || 'penitip') : 'cth: susu basi') + '">' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Simpan</button></div></form>');
  }
  function opnameModal() {
    if (!S.bahan.length) { toast('Belum ada bahan.', 'err'); return; }
    openModal('<form data-form="opname"><h3>Stok Opname (Hitung Fisik)</h3><p class="muted">Isi hasil hitung fisik. Kosongkan baris yang tidak dihitung.</p>' +
      '<div class="card flat"><table class="tbl"><thead><tr><th>Bahan</th><th class="num">Stok sistem</th><th>Hasil hitung fisik</th></tr></thead><tbody>' +
      bahanSorted().filter(b => !b.noStok).map(b => '<tr><td>' + esc(b.nama) + '</td><td class="num">' + fq(b.stok) + ' ' + esc(b.satuan) + '</td><td><input class="inp" type="number" min="0" step="any" name="f_' + esc(b.id) + '" placeholder="' + esc(fq(b.stok)) + '"></td></tr>').join('') +
      '</tbody></table></div><label class="lbl">Catatan</label><input class="inp" name="ket" maxlength="80" placeholder="cth: opname mingguan">' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Simpan Opname</button></div></form>', true);
  }
  async function mutasiModal(id) {
    const b = bahanById(id); if (!b) return;
    const J = { jual: 'Terjual', masuk: 'Masuk', opname: 'Opname', void: 'Batal trx', awal: 'Stok awal', koreksi: 'Koreksi', import: 'Import', retur: 'Retur', rusak: 'Rusak/terbuang', pakai: 'Dipakai sendiri' };
    const all = (await byKey('mutasi', 'bahanId', id)).sort((x, y) => y.ts - x.ts);
    // 200 catatan terakhir + semua catatan penambah stok yang lebih lama (stok awal, import, masuk) supaya asal-usul stok selalu terlihat
    const list = all.slice(0, 200).concat(all.slice(200).filter(m => ['awal', 'import', 'masuk', 'opname', 'koreksi'].indexOf(m.jenis) >= 0));
    const G = [['awal', 'Stok awal'], ['import', 'Import Excel'], ['masuk', 'Stok masuk'], ['opname', 'Stok opname'], ['koreksi', 'Koreksi / pembatalan'], ['jual', 'Terjual'], ['void', 'Batal transaksi (kembali)'], ['retur', 'Retur'], ['rusak', 'Rusak / terbuang'], ['pakai', 'Dipakai sendiri']];
    const tot = {}; all.forEach(m => { tot[m.jenis] = (tot[m.jenis] || 0) + num(m.qty); }); // yang dibatalkan sudah dinetralkan oleh catatan "Koreksi"
    const totSum = r3(Object.keys(tot).reduce((a, k) => a + tot[k], 0)), beda = r3(num(b.stok) - totSum);
    const ring = '<div class="card flat"><table class="tbl compact"><tbody>' + G.filter(g => r3(tot[g[0]] || 0)).map(g => '<tr><td>' + g[1] + '</td><td class="num' + (tot[g[0]] < 0 ? ' red-text' : ' ok-text') + '">' + (tot[g[0]] > 0 ? '+' : '') + fq(r3(tot[g[0]])) + ' ' + esc(b.satuan) + '</td></tr>').join('') +
      (Math.abs(beda) > 0.001 ? '<tr><td>Lainnya (sebelum riwayat tercatat)</td><td class="num">' + (beda > 0 ? '+' : '') + fq(beda) + ' ' + esc(b.satuan) + '</td></tr>' : '') +
      '<tr class="grp"><td><b>Stok sekarang</b></td><td class="num"><b>' + fq(b.stok) + ' ' + esc(b.satuan) + '</b></td></tr></tbody></table></div>' +
      '<p class="muted small">Kalau angka stok tidak sesuai barang yang ada: batalkan catatan yang salah (mis. Stok awal / Import), atau hitung fisik lalu pakai <b>Stok opname</b>.</p>';
    openModal('<h3>Riwayat: ' + esc(b.nama) + '</h3><p class="muted">Stok sekarang: <b>' + fq(b.stok) + ' ' + esc(b.satuan) + '</b> · ' + all.length + ' catatan</p>' + ring +
      '<div class="card flat"><table class="tbl"><thead><tr><th>Waktu</th><th>Jenis</th><th class="num">Jumlah</th><th>Ket</th><th>Oleh</th><th></th></tr></thead><tbody>' +
      (list.map(m => { const bt = m.status === 'batal';
        return '<tr' + (bt ? ' class="void"' : '') + '><td>' + esc(fdt(m.ts)) + '</td><td>' + esc(J[m.jenis] || m.jenis) + '</td><td class="num' + (m.qty < 0 ? ' red-text' : ' ok-text') + '">' + (m.qty > 0 ? '+' : '') + fq(m.qty) + '</td><td>' + esc(m.ket) +
          (bt ? '<br><small class="err-text">Dibatalkan ' + esc(m.batalBy) + ': ' + esc(m.batalReason) + '</small>' : '') + '</td><td>' + esc(m.userNama) + '</td><td>' +
          ((m.jenis === 'masuk' || m.jenis === 'awal' || (m.jenis === 'import' && num(m.qty) > 0)) && !bt && isOwner() ? '<button class="link danger" data-act="mutasi-batal" data-id="' + esc(m.id) + '">Batalkan</button>' : '') + '</td></tr>'; }).join('') || '<tr><td colspan="6" class="muted center pad">Belum ada riwayat.</td></tr>') +
      '</tbody></table></div><div class="modal-actions"><button class="btn primary" data-act="close">Tutup</button></div>', true);
  }

  /* ---------- MENU ---------- */
  function pageMenu() {
    const co = catOrder(), cnt = {}, list = menuSorted().sort((a, b) => co.indexOf(a.kategori || 'Lainnya') - co.indexOf(b.kategori || 'Lainnya'));
    return '<header class="ph"><h2 class="script">Menu & Resep</h2><button class="btn" data-act="import-open">Import Excel</button><button class="btn primary" data-act="menu-new">Menu baru</button></header>' +
      '<div class="card"><table class="tbl"><thead><tr><th class="num">No</th><th>Menu</th><th>Kategori</th><th class="num">Harga</th><th class="num">HPP</th><th class="num">Margin</th><th>Resep</th><th>Status</th></tr></thead><tbody>' +
      (list.map(m => {
        const h = menuHpp(m), mg = m.harga ? Math.round((m.harga - h) / m.harga * 100) : 0;
        const k = m.kategori || 'Lainnya'; cnt[k] = (cnt[k] || 0) + (m.aktif !== false ? 1 : 0);
        return '<tr class="click" data-act="menu-edit" data-id="' + esc(m.id) + '"><td class="num muted">' + (m.aktif !== false ? cnt[k] + '.' : '-') + '</td><td><b>' + esc(m.nama) + '</b></td><td>' + esc(m.kategori) + '</td><td class="num">' + rp(m.harga) + '</td><td class="num">' + rp(h) + '</td><td class="num">' + (m.resep && m.resep.length ? mg + '%' : '-') + '</td><td>' + ((m.resep || []).length ? m.resep.length + ' bahan' : '<span class="badge amber">Belum ada</span>') + '</td><td>' + (m.aktif !== false ? '<span class="badge green">Tampil</span>' : '<span class="badge gray">Disembunyikan</span>') + '</td></tr>';
      }).join('') || '<tr><td colspan="8" class="muted center pad">Belum ada menu.</td></tr>') + '</tbody></table></div>' +
      '<p class="note">Ketuk menu untuk mengubah harga & resep. <b>Resep</b> = bahan yang terpakai untuk 1 porsi, supaya stok terpotong otomatis dan HPP/laba bisa dihitung.</p>';
  }
  function rrRow(r) {
    r = r || {}; const b = bahanById(r.bahanId);
    return '<div class="rr"><select class="inp" name="rb" data-change="rr-unit"><option value="">— pilih bahan —</option>' + bahanOptions(r.bahanId) + '</select>' +
      '<input class="inp" type="number" name="rq" step="any" min="0" placeholder="Jumlah" value="' + (r.qty != null ? num(r.qty) : '') + '"><span class="unit muted">' + esc(b ? b.satuan : '') + '</span>' +
      '<button type="button" class="btn sm" data-act="rr-del" aria-label="Hapus baris">✕</button></div>';
  }
  function menuModal(id) {
    const m = S.menu.find(x => x.id === id) || { resep: [], aktif: true }, cats = Array.from(new Set(S.menu.map(x => x.kategori).filter(Boolean)));
    openModal('<form data-form="menu-save"><h3>' + (id ? 'Ubah' : 'Tambah') + ' Menu</h3><input type="hidden" name="id" value="' + esc(id || '') + '">' +
      '<label class="lbl">Nama menu</label><input class="inp" name="nama" required maxlength="60" value="' + esc(m.nama || '') + '"' + (id ? '' : ' autofocus') + '>' +
      '<div class="grid2"><div><label class="lbl">Kategori</label><input class="inp" name="kategori" list="cat-list" maxlength="30" value="' + esc(m.kategori || '') + '" placeholder="Kopi / Non-Kopi / Makanan"><datalist id="cat-list">' + cats.map(c => '<option value="' + esc(c) + '">').join('') + '</datalist></div>' +
      '<div><label class="lbl">Harga jual (Rp)</label><input class="inp" type="number" name="harga" min="0" step="100" required value="' + (m.harga ? num(m.harga) : '') + '"></div></div>' +
      '<div class="grid2"><div><label class="lbl">Urutan di papan menu</label><input class="inp" type="number" name="urut" min="1" step="1" value="' + (m.urut ? num(m.urut) : '') + '" placeholder="otomatis (paling bawah)"></div>' +
      '<div><label class="check tall"><input type="checkbox" name="aktif"' + (m.aktif !== false ? ' checked' : '') + '> Tampilkan di kasir</label></div></div>' +
      bjBlock(m) +
      '<div id="resep-box"' + (m.barangJadi ? ' hidden' : '') + '><label class="lbl">Resep untuk 1 porsi</label><div id="rr-list">' + (m.resep || []).map(rrRow).join('') + '</div>' +
      '<button type="button" class="btn sm" data-act="rr-add">+ Tambah bahan</button></div>' +
      '<div class="note">HPP per porsi: <b id="hpp-prev">-</b> · Margin: <b id="mrg-prev">-</b></div>' +
      '<div class="modal-actions">' + (id ? '<button type="button" class="btn danger left" data-act="menu-del" data-id="' + esc(id) + '">Hapus</button>' : '') + '<button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Simpan</button></div></form>', true);
    updateHppPrev();
  }
  function bjBlock(m) {
    const b = m.barangJadi ? bahanById(m.bahanId) : null, on = !!m.barangJadi;
    return '<label class="check bj-check"><input type="checkbox" name="bj" data-change="bj-toggle"' + (on ? ' checked' : '') + '> <span><b>Barang jadi / titipan</b><small>Roti, kue, minuman botol: dijual per buah dan punya stok sendiri (tanpa resep)</small></span></label>' +
      '<div id="bj-box" class="bj-box"' + (on ? '' : ' hidden') + '><div class="grid2">' +
      '<div><label class="lbl">Harga setor / modal per buah (Rp)</label><input class="inp" type="number" name="bjModal" min="0" step="100" value="' + (b ? num(b.harga) : '') + '" placeholder="cth: 7000"></div>' +
      (b ? '<div><label class="lbl">Stok sekarang</label><p class="bj-stok"><b>' + fq(b.stok) + ' pcs</b> <small class="muted">ubah lewat Stok → Masuk / Keluar / Opname</small></p></div>'
         : '<div><label class="lbl">Stok awal (pcs)</label><input class="inp" type="number" name="bjStok" min="0" step="1" value="0"></div>') +
      '<div><label class="lbl">Stok minimum (peringatan)</label><input class="inp" type="number" name="bjMin" min="0" step="1" value="' + (b ? num(b.min) : 2) + '"></div>' +
      '<div><label class="lbl">Nama penitip (opsional)</label><input class="inp" name="bjPenitip" maxlength="40" value="' + esc(b && b.penitip || '') + '" placeholder="cth: Bu Ani"></div></div></div>';
  }
  function updateHppPrev() {
    const f = $('form[data-form="menu-save"]'); if (!f) return;
    if (f.bj && f.bj.checked) {
      const h = num(f.bjModal.value), harga = num(f.harga.value);
      $('#hpp-prev').textContent = rp(h);
      $('#mrg-prev').textContent = harga ? Math.round((harga - h) / harga * 100) + '% (untung ' + rp(harga - h) + ')' : '-';
      return;
    }
    let h = 0;
    $$('.rr', f).forEach(row => { const b = bahanById(row.querySelector('select').value); if (b) h += num(b.harga) * num(row.querySelector('input').value); row.querySelector('.unit').textContent = b ? b.satuan : ''; });
    const harga = num(f.harga.value);
    $('#hpp-prev').textContent = rp(h);
    $('#mrg-prev').textContent = harga ? Math.round((harga - h) / harga * 100) + '% (untung ' + rp(harga - h) + ')' : '-';
  }

  /* ---------- LAPORAN ---------- */
  function isAddon(kat) { return /^(tambahan|add.?on|extra|topping)$/i.test(String(kat || '').trim()); }
  function katOf(i) { if (i.kategori) return i.kategori; const m = S.menu.find(x => x.id === i.menuId); return m ? (m.kategori || 'Lainnya') : 'Lainnya'; }
  function makanReport(kas, omzet) {
    const L = kas.filter(isMakan).sort((x, y) => x.ts - y.ts); if (!L.length) return '';
    const tot = sum(L, 'jumlah'), W = ['Pagi', 'Siang', 'Sore', 'Malam'], by = {}; W.forEach(w => { by[w] = { n: 0, v: 0 }; });
    L.forEach(k => { const w = waktuMakan(k); by[w].n++; by[w].v += k.jumlah; });
    const hari = new Set(L.map(k => dkey(k.ts))).size;
    return '<div class="card"><h3>Makan Karyawan</h3><div class="stats">' + stat('Total', rp(tot), 'red') + stat('Jumlah catatan', L.length) + stat('Rata-rata per hari', rp(hari ? tot / hari : 0)) + stat('Dibanding penjualan', omzet ? (Math.round(tot / omzet * 1000) / 10).toLocaleString('id-ID') + '%' : '-') + '</div>' +
      '<table class="tbl compact"><thead><tr><th>Waktu makan</th><th class="num">Kali</th><th class="num">Jumlah</th></tr></thead><tbody>' +
      W.filter(w => by[w].n).map(w => '<tr><td>' + w + '</td><td class="num">' + by[w].n + '</td><td class="num">' + rp(by[w].v) + '</td></tr>').join('') + '</tbody></table>' +
      '<table class="tbl"><thead><tr><th>Tanggal</th><th>Waktu</th><th>Keterangan</th><th>Akun</th><th class="num">Jumlah</th></tr></thead><tbody>' +
      L.map(k => '<tr><td>' + esc(fdt(k.ts)) + '</td><td>' + waktuMakan(k) + '</td><td>' + esc(k.ket) + (k.kategori !== 'Makan Karyawan' ? ' <small class="muted">(' + esc(k.kategori) + ')</small>' : '') + '</td><td>' + esc(akunLbl(k.metode)) + '</td><td class="num">' + rp(k.jumlah) + '</td></tr>').join('') +
      '</tbody></table><p class="muted small pad-x">Dihitung dari kategori "Makan Karyawan" dan catatan kas yang keterangannya berisi <b>makan / mkn</b>. Waktu makan dibaca dari keterangan (pagi, siang/sg, sore, malam/mlm); bila tidak ditulis, dilihat dari jam catatan.</p></div>';
  }
  function titipanReport(mutR) {
    const tb = S.bahan.filter(b => b.titipan); if (!tb.length) return '';
    const rows = tb.map(b => {
      const ms = mutR.filter(m => m.bahanId === b.id);
      const laku = -sum(ms.filter(m => m.jenis === 'jual' || m.jenis === 'void'), 'qty'), masuk = sum(ms.filter(m => m.jenis === 'masuk' || m.jenis === 'awal' || m.jenis === 'koreksi'), 'qty'), retur = -sum(ms.filter(m => m.jenis === 'retur'), 'qty');
      return { b, laku, masuk, retur, setor: Math.round(laku * num(b.harga)) };
    }).sort((x, y) => String(x.b.penitip || '').localeCompare(String(y.b.penitip || '')) || byName(x.b, y.b));
    return '<div class="card"><h3>Setoran Barang Titipan</h3><table class="tbl"><thead><tr><th>Barang</th><th>Penitip</th><th class="num">Masuk</th><th class="num">Laku</th><th class="num">Retur</th><th class="num">Sisa sekarang</th><th class="num">Harga setor</th><th class="num">Harus dibayar</th></tr></thead><tbody>' +
      rows.map(r => '<tr><td>' + esc(r.b.nama) + '</td><td>' + esc(r.b.penitip || '-') + '</td><td class="num">' + fq(r.masuk) + '</td><td class="num"><b>' + fq(r.laku) + '</b></td><td class="num">' + fq(r.retur) + '</td><td class="num">' + fq(r.b.stok) + '</td><td class="num">' + rp(r.b.harga) + '</td><td class="num"><b>' + rp(r.setor) + '</b></td></tr>').join('') +
      '<tr class="grp"><td colspan="7"><b>Total yang harus dibayar ke penitip</b></td><td class="num"><b>' + rp(rows.reduce((x, r) => x + r.setor, 0)) + '</b></td></tr></tbody></table>' +
      '<p class="muted small pad-x">"Laku" = terjual dikurangi transaksi yang dibatalkan, pada periode yang dipilih. Stok titipan yang dicatat "Bayar nanti" dibayar lewat halaman <b>Stok → Belum dibayar → Bayar</b>.</p></div>';
  }
  function memberReport(ok) {
    const mt = ok.filter(t => t.memberId), vp = mt.filter(t => t.vPakai);
    if (!mt.length && !S.pelanggan.length) return '';
    const uniq = new Set(mt.map(t => t.memberId)).size;
    return '<div class="card"><h3>Program Pelanggan</h3><table class="tbl compact"><tbody>' +
      '<tr><td>Transaksi oleh pelanggan member</td><td class="num"><b>' + mt.length + '</b> dari ' + ok.length + ' (' + pct(mt.length, ok.length) + ')</td></tr>' +
      '<tr><td>Pelanggan member yang datang</td><td class="num">' + uniq + ' orang</td></tr>' +
      '<tr><td>Cup dibeli pelanggan member</td><td class="num">' + sum(mt, 'cupMember') + ' cup</td></tr>' +
      '<tr><td>Voucher dipakai</td><td class="num">' + vp.length + ' kali</td></tr>' +
      '<tr class="b"><td>Total potongan voucher</td><td class="num">-' + rp(sum(vp, 'diskonMember')) + '</td></tr></tbody></table>' +
      '<p class="muted small pad-x">Potongan voucher sudah mengurangi "Penjualan bersih".</p></div>';
  }
  function pct(a, b) { return b ? Math.round(a / b * 100) + '%' : '-'; }
  // Ringkasan penjualan per cup/menu dari daftar transaksi
  function salesBreakdown(ok) {
    const byMenu = {}, byDay = {}, byHour = {};
    ok.forEach(t => {
      const d = dkey(t.ts), h = new Date(t.ts).getHours();
      const D = byDay[d] || (byDay[d] = { trx: 0, cup: 0, omzet: 0, hpp: 0 });
      const H = byHour[h] || (byHour[h] = { trx: 0, cup: 0, omzet: 0 });
      D.trx++; H.trx++; D.omzet += num(t.total); D.hpp += num(t.hpp); H.omzet += num(t.total);
      t.items.forEach(i => {
        const kat = katOf(i), q = num(i.qty);
        const o = byMenu[i.nama] || (byMenu[i.nama] = { nama: i.nama, kat, q: 0, v: 0, h: 0 });
        o.q += q; o.v += q * num(i.harga); o.h += q * num(i.hpp);
        if (isCupKat(kat)) { D.cup += q; H.cup += q; }
      });
    });
    const rows = Object.values(byMenu), cups = rows.filter(r => isCupKat(r.kat)), adds = rows.filter(r => !isCupKat(r.kat));
    return { rows, byDay, byHour, cupQty: sum(cups, 'q'), cupOmzet: sum(cups, 'v'), cupHpp: sum(cups, 'h'), addQty: sum(adds, 'q'), addOmzet: sum(adds, 'v') };
  }
  async function pageLaporan() {
    const ok = (await byRange('trx', rFrom, rTo)).filter(okTrx);
    const kas = (await byRange('kas', rFrom, rTo)).filter(okKas), kel = kas.filter(k => k.jenis === 'keluar' && !isPindah(k));
    const mutR = await byRange('mutasi', rFrom, rTo), opn = sum(mutR.filter(m => KELUAR_RUGI.indexOf(m.jenis) >= 0), 'nilai');
    const omzet = sum(ok, 'total'), hpp = sum(ok, 'hpp'), diskon = sum(ok, 'diskon'), opex = sum(kel.filter(k => NON_OPEX.indexOf(k.kategori) < 0), 'jumlah');
    const kotor = omzet - hpp, bersih = kotor - opex + opn, B = salesBreakdown(ok);
    const byMet = {}; ok.forEach(t => { byMet[t.metode] = byMet[t.metode] || { n: 0, v: 0 }; byMet[t.metode].n++; byMet[t.metode].v += t.total; });
    const byKat = {}; kel.forEach(k => { byKat[k.kategori] = (byKat[k.kategori] || 0) + k.jumlah; });
    const [a, b] = rangeTs(rFrom, rTo), shifts = S.shift.filter(s => s.openTs >= a && s.openTs <= b).sort((x, y) => y.openTs - x.openTs);
    const P = [['today', 'Hari ini'], ['7', '7 hari'], ['month', 'Bulan ini'], ['lastmonth', 'Bulan lalu']];
    const cupAvg = B.cupQty ? B.cupOmzet / B.cupQty : 0, cupHppAvg = B.cupQty ? B.cupHpp / B.cupQty : 0;

    // --- per menu, dikelompokkan per kategori (menu yang belum laku ikut tampil)
    const cats = catOrder(); B.rows.forEach(r => { if (cats.indexOf(r.kat) < 0) cats.push(r.kat); });
    const katSum = [];
    let menuRows = '';
    cats.forEach(c => {
      const sold = B.rows.filter(r => r.kat === c).sort((x, y) => y.q - x.q || y.v - x.v);
      const zero = activeMenus().filter(m => (m.kategori || 'Lainnya') === c && !B.rows.some(r => r.nama === m.nama));
      if (!sold.length && !zero.length) return;
      const q = sum(sold, 'q'), v = sum(sold, 'v'), h = sum(sold, 'h');
      katSum.push({ c, q, v, h });
      menuRows += '<tr class="grp"><td colspan="2"><b>' + esc(c) + '</b></td><td class="num"><b>' + q + '</b></td><td></td><td class="num"><b>' + rp(v) + '</b></td><td class="num">' + rp(h) + '</td><td class="num"><b>' + rp(v - h) + '</b></td><td class="num">' + pct(v - h, v) + '</td></tr>' +
        sold.map((r, i) => '<tr><td class="num muted">' + (i + 1) + '.</td><td>' + esc(r.nama) + '</td><td class="num"><b>' + r.q + '</b></td><td class="num">' + rp(r.q ? r.v / r.q : 0) + '</td><td class="num">' + rp(r.v) + '</td><td class="num muted">' + rp(r.h) + '</td><td class="num">' + rp(r.v - r.h) + '</td><td class="num">' + pct(r.v - r.h, r.v) + '</td></tr>').join('') +
        zero.map(m => '<tr class="zero"><td></td><td>' + esc(m.nama) + '</td><td class="num">0</td><td class="num">-</td><td class="num">-</td><td class="num">-</td><td class="num">-</td><td class="num"><span class="badge gray">Belum laku</span></td></tr>').join('');
    });
    const katTotal = katSum.reduce((x, k) => x + k.q, 0) || 1;

    // --- per jam
    const hours = Object.keys(B.byHour).map(Number).sort((x, y) => x - y), maxCup = Math.max(1, ...hours.map(h => B.byHour[h].cup));
    const peak = hours.slice().sort((x, y) => B.byHour[y].cup - B.byHour[x].cup)[0];
    // --- per hari
    const days = Object.keys(B.byDay).sort();

    return backupBanner() + '<header class="ph"><h2 class="script">Laporan</h2>' + P.map(p => '<button class="chip" data-act="r-preset" data-p="' + p[0] + '">' + p[1] + '</button>').join('') +
      '<input type="date" class="inp auto" value="' + rFrom + '" data-change="r-from"><span>s/d</span><input type="date" class="inp auto" value="' + rTo + '" data-change="r-to"></header>' +
      '<div class="stats">' + stat('Penjualan bersih', rp(omzet)) + stat('Jumlah transaksi', ok.length) + stat('Cup terjual', B.cupQty + (B.addQty ? ' <small class="muted">+ ' + B.addQty + ' makanan/tambahan</small>' : '')) + stat('Rata-rata / transaksi', rp(ok.length ? omzet / ok.length : 0)) + '</div>' +
      '<div class="stats">' + stat('Harga rata-rata / cup', rp(cupAvg)) + stat('Modal rata-rata / cup', rp(cupHppAvg)) + stat('Untung kotor rata-rata / cup', rp(cupAvg - cupHppAvg), 'ok') + stat('Cup per transaksi', ok.length ? (Math.round(B.cupQty / ok.length * 10) / 10).toLocaleString('id-ID') : '-') + '</div>' +
      '<div class="card"><h3>Laba Rugi (perkiraan)</h3><table class="tbl compact"><tr><td>Penjualan bersih</td><td class="num">' + rp(omzet) + '</td></tr><tr><td>HPP (modal bahan terjual)</td><td class="num">-' + rp(hpp) + '</td></tr>' +
      '<tr class="b"><td>Laba kotor</td><td class="num">' + rp(kotor) + '</td></tr><tr><td>Biaya operasional (gaji, listrik, sewa, gas, dll)</td><td class="num">-' + rp(opex) + '</td></tr>' +
      '<tr><td>Selisih stok (opname, rusak, dipakai sendiri)</td><td class="num">' + rp(opn) + '</td></tr><tr class="b big"><td>Laba bersih</td><td class="num ' + (bersih >= 0 ? 'ok-text' : 'red-text') + '">' + rp(bersih) + '</td></tr></table>' +
      '<p class="muted small pad-x">"Belanja Bahan" dan "Bayar Penitip" tidak dihitung lagi sebagai biaya karena sudah masuk lewat HPP. "Peralatan / Aset" (mesin kopi, timbangan, dll) dan "Prive / Ambil Owner" juga bukan biaya bulanan. Barang yang diretur ke penitip tidak dihitung rugi.</p></div>' +
      '<div class="card"><h3>Penjualan per Menu</h3><table class="tbl"><thead><tr><th class="num">#</th><th>Menu</th><th class="num">Terjual</th><th class="num">Harga rata-rata</th><th class="num">Omzet</th><th class="num">Modal</th><th class="num">Untung kotor</th><th class="num">Margin</th></tr></thead><tbody>' +
      (menuRows || '<tr><td colspan="8" class="muted center pad">Belum ada penjualan di periode ini.</td></tr>') + '</tbody></table>' +
      '<p class="muted small pad-x">Omzet per menu dihitung sebelum diskon (total diskon periode ini: ' + rp(diskon) + '). "Cup" hanya menghitung kategori: ' + esc(cupKatList().join(', ') || '-') + ' (atur di Setelan).</p></div>' +
      '<div class="two-col"><div class="card"><h3>Per Kategori</h3><table class="tbl"><thead><tr><th>Kategori</th><th class="num">Terjual</th><th class="num">Porsi</th><th class="num">Omzet</th><th class="num">Untung kotor</th></tr></thead><tbody>' +
      (katSum.filter(k => k.q).map(k => '<tr><td>' + esc(k.c) + '</td><td class="num"><b>' + k.q + '</b></td><td class="num">' + pct(k.q, katTotal) + '</td><td class="num">' + rp(k.v) + '</td><td class="num">' + rp(k.v - k.h) + '</td></tr>').join('') || '<tr><td colspan="5" class="muted center">-</td></tr>') + '</tbody></table></div>' +
      '<div class="card"><h3>Jam Ramai</h3>' + (hours.length ? '<p class="muted small pad-x">Paling ramai: <b>' + pad(peak) + '.00–' + pad(peak) + '.59</b> (' + B.byHour[peak].cup + ' cup)</p>' : '') + '<table class="tbl compact"><tbody>' +
      (hours.map(h => '<tr><td class="nowrap">' + pad(h) + '.00</td><td class="bar-cell"><progress max="' + maxCup + '" value="' + B.byHour[h].cup + '"></progress></td><td class="num"><b>' + B.byHour[h].cup + '</b> cup</td><td class="num muted">' + B.byHour[h].trx + ' trx</td></tr>').join('') || '<tr><td class="muted center">-</td></tr>') + '</tbody></table></div></div>' +
      (days.length > 1 ? '<div class="card"><h3>Per Hari</h3><table class="tbl"><thead><tr><th>Tanggal</th><th class="num">Transaksi</th><th class="num">Cup</th><th class="num">Penjualan</th><th class="num">Modal</th><th class="num">Untung kotor</th></tr></thead><tbody>' +
        days.map(d => { const x = B.byDay[d]; return '<tr><td>' + esc(new Date(d + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })) + '</td><td class="num">' + x.trx + '</td><td class="num"><b>' + x.cup + '</b></td><td class="num">' + rp(x.omzet) + '</td><td class="num muted">' + rp(x.hpp) + '</td><td class="num">' + rp(x.omzet - x.hpp) + '</td></tr>'; }).join('') +
        '<tr class="grp"><td><b>Total</b></td><td class="num"><b>' + ok.length + '</b></td><td class="num"><b>' + B.cupQty + '</b></td><td class="num"><b>' + rp(omzet) + '</b></td><td class="num">' + rp(hpp) + '</td><td class="num"><b>' + rp(kotor) + '</b></td></tr></tbody></table>' +
        '<p class="muted small pad-x">Rata-rata ' + (Math.round(B.cupQty / days.length * 10) / 10).toLocaleString('id-ID') + ' cup per hari buka.</p></div>' : '') +
      memberReport(ok) + titipanReport(mutR) + makanReport(kas, omzet) +
      '<div class="two-col"><div class="card"><h3>Metode Bayar</h3><table class="tbl"><tbody>' + (Object.entries(byMet).map(([k, v]) => '<tr><td>' + esc(k) + '</td><td class="num">' + v.n + ' trx</td><td class="num">' + rp(v.v) + '</td></tr>').join('') || '<tr><td class="muted center">-</td></tr>') + '</tbody></table></div>' +
      '<div class="card"><h3>Pengeluaran per Kategori</h3><table class="tbl"><tbody>' + (Object.entries(byKat).map(([k, v]) => '<tr><td>' + esc(k) + '</td><td class="num">' + rp(v) + '</td></tr>').join('') || '<tr><td class="muted center">-</td></tr>') + '</tbody></table></div></div>' +
      '<div class="card"><h3>Riwayat Shift</h3><table class="tbl"><thead><tr><th>Buka</th><th>Tutup</th><th>Kasir</th><th class="num">Seharusnya</th><th class="num">Fisik</th><th class="num">Selisih</th><th></th></tr></thead><tbody>' +
      (shifts.map(s => '<tr><td>' + esc(fdt(s.openTs)) + '</td><td>' + (s.closeTs ? esc(fdt(s.closeTs)) : '<span class="badge green">Masih buka</span>') + '</td><td>' + esc(s.userNama) + '</td><td class="num">' + (s.closeTs ? rp(s.expected) : '-') + '</td><td class="num">' + (s.closeTs ? rp(s.fisik) : '-') + '</td><td class="num ' + (s.selisih < 0 ? 'red-text' : '') + '">' + (s.closeTs ? rp(s.selisih) : '-') + '</td><td>' + (s.closeTs ? '<button class="link" data-act="shift-view" data-id="' + esc(s.id) + '">Lihat</button>' : '') + '</td></tr>').join('') || '<tr><td colspan="7" class="muted center">-</td></tr>') + '</tbody></table></div>' +
      '<div class="ph"><span class="muted">Unduh data periode ini (CSV, bisa dibuka di Excel):</span><button class="btn" data-act="csv" data-k="menu">Per menu</button><button class="btn" data-act="csv" data-k="trx">Transaksi</button><button class="btn" data-act="csv" data-k="item">Item terjual</button><button class="btn" data-act="csv" data-k="kas">Kas</button><button class="btn" data-act="csv" data-k="makan">Makan karyawan</button></div>';
  }
  function preset(p) {
    const t = new Date(), k = todayKey();
    if (p === 'today') { rFrom = k; rTo = k; }
    else if (p === '7') { rFrom = dkey(Date.now() - 6 * 864e5); rTo = k; }
    else if (p === 'month') { rFrom = k.slice(0, 8) + '01'; rTo = k; }
    else if (p === 'lastmonth') { rFrom = dkey(new Date(t.getFullYear(), t.getMonth() - 1, 1).getTime()); rTo = dkey(new Date(t.getFullYear(), t.getMonth(), 0).getTime()); }
  }
  function csvCell(v) {
    if (typeof v === 'number') return String(v);
    let s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // cegah formula injection di Excel
    return '"' + s.replace(/"/g, '""') + '"';
  }
  async function exportCsv(kind) {
    let rows;
    if (kind === 'menu') {
      const B = salesBreakdown((await byRange('trx', rFrom, rTo)).filter(okTrx));
      rows = [['Kategori', 'Menu', 'Terjual (cup/porsi)', 'Harga rata-rata', 'Omzet', 'Modal (HPP)', 'Untung kotor', 'Margin %']];
      B.rows.sort((x, y) => String(x.kat).localeCompare(String(y.kat)) || y.q - x.q).forEach(r => rows.push([r.kat, r.nama, r.q, Math.round(r.q ? r.v / r.q : 0), Math.round(r.v), Math.round(r.h), Math.round(r.v - r.h), r.v ? Math.round((r.v - r.h) / r.v * 100) : 0]));
    } else if (kind === 'trx') {
      rows = [['No', 'Waktu', 'Status', 'Pelanggan', 'Member', 'Kasir', 'Metode', 'Subtotal', 'Diskon', 'Diskon oleh', 'Voucher member', 'Total', 'HPP', 'Item']];
      (await byRange('trx', rFrom, rTo)).sort((x, y) => x.ts - y.ts).forEach(t => rows.push([t.no, fdt(t.ts), t.status === 'ok' ? 'OK' : 'BATAL', t.pelanggan, t.memberNama || '', t.userNama, t.metode, t.subtotal, t.diskon, t.diskonOleh || '', num(t.diskonMember), t.total, t.hpp, t.items.map(i => i.qty + 'x ' + i.nama).join(', ')]));
    } else if (kind === 'item') {
      rows = [['No Trx', 'Waktu', 'Kategori', 'Menu', 'Qty', 'Harga', 'Jumlah', 'HPP/porsi', 'Catatan']];
      (await byRange('trx', rFrom, rTo)).filter(okTrx).sort((x, y) => x.ts - y.ts).forEach(t => t.items.forEach(i => rows.push([t.no, fdt(t.ts), katOf(i), i.nama, i.qty, i.harga, i.qty * i.harga, i.hpp, i.catatan])));
    } else if (kind === 'makan') {
      rows = [['Waktu', 'Waktu makan', 'Kategori', 'Keterangan', 'Akun', 'Oleh', 'Jumlah']];
      (await byRange('kas', rFrom, rTo)).filter(k => okKas(k) && isMakan(k)).sort((x, y) => x.ts - y.ts).forEach(k => rows.push([fdt(k.ts), waktuMakan(k), k.kategori, k.ket, akunLbl(k.metode), k.userNama, k.jumlah]));
    } else {
      rows = [['Waktu', 'Status', 'Jenis', 'Kategori', 'Keterangan', 'Sumber', 'Oleh', 'Jumlah']];
      (await byRange('kas', rFrom, rTo)).sort((x, y) => x.ts - y.ts).forEach(k => rows.push([fdt(k.ts), okKas(k) ? 'OK' : 'BATAL', k.jenis, k.kategori, k.ket, akunLbl(k.metode), k.userNama, k.jenis === 'keluar' ? -k.jumlah : k.jumlah]));
    }
    download('renjana-' + kind + '-' + rFrom + '_' + rTo + '.csv', new Blob(['﻿' + rows.map(r => r.map(csvCell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  }
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  /* ---------- SETELAN ---------- */
  function backupBanner() {
    const lb = S.meta.backup && S.meta.backup.ts;
    if (lb && Date.now() - lb < 3 * 864e5) return '';
    return '<div class="warn-banner">' + (lb ? 'Backup terakhir ' + esc(fdt(lb)) + '.' : 'Data belum pernah di-backup.') + ' Data hanya ada di tablet ini — kalau tablet rusak/hilang, data ikut hilang. <button class="btn sm" data-act="backup">Backup sekarang</button></div>';
  }
  function pageSetelanHp() {
    const st = SY.state || {}, ix = st.index || {};
    return '<header class="ph"><h2 class="script">Setelan HP</h2></header><div class="card padded"><h3>Mode HP pemantau</h3>' +
      '<p>Server: <b>' + esc(SY.url) + '</b></p><p>Data tablet per: <b>' + (ix.ts ? esc(fdt(ix.ts)) : '-') + '</b><br>Terakhir diperbarui di HP: <b>' + (st.pulled ? esc(fdt(st.pulled)) : '-') + '</b></p>' +
      '<p class="muted small">Perubahan dari HP (kas, stok, menu, pelanggan, pembatalan) dikirim sebagai permintaan dan dijalankan oleh tablet saat tablet online (paling lama ±5 menit). Penjualan, shift, pengguna, dan setelan hanya bisa diatur dari tablet.</p>' +
      ((ix.log || []).length ? '<h4 class="mt">Riwayat permintaan</h4><table class="tbl compact"><tbody>' + ix.log.slice(0, 10).map(l => '<tr><td>' + esc(fdt(l.at)) + '</td><td>' + esc(l.label) + '</td><td>' + (l.ok ? '<span class="badge green">Diterapkan</span>' : '<span class="badge red">Ditolak</span><br><small>' + esc(l.msg) + '</small>') + '</td></tr>').join('') + '</tbody></table>' : '') +
      '<div class="modal-actions"><button class="btn danger left" data-act="hp-exit">Keluar dari mode HP</button><button class="btn primary" data-act="hp-pull">Perbarui sekarang</button></div></div>' +
      '<p class="muted center small">Developed by iartech · v' + APP_VER + '</p>';
  }
  function pageSetelan() {
    if (isHp()) return pageSetelanHp();
    const c = cfg();
    return backupBanner() + '<header class="ph"><h2 class="script">Setelan</h2></header><div class="two-col"><div>' +
      '<form class="card padded" data-form="profil"><h3>Profil Usaha & Struk</h3>' +
      '<label class="lbl">Nama usaha</label><input class="inp" name="usaha" required maxlength="50" value="' + esc(c.usaha) + '">' +
      '<label class="lbl">Alamat</label><input class="inp" name="alamat" maxlength="80" value="' + esc(c.alamat || '') + '">' +
      '<label class="lbl">Telepon / WA</label><input class="inp" name="telp" maxlength="20" value="' + esc(c.telp || '') + '">' +
      '<label class="lbl">Tulisan bawah struk</label><input class="inp" name="footer" maxlength="80" value="' + esc(c.footer || '') + '">' +
      '<label class="lbl">Nama akun rekening (QRIS &amp; transfer masuk ke sini)</label><input class="inp" name="bank" maxlength="40" placeholder="Rekening BRI" value="' + esc(c.bank || '') + '">' +
      '<p class="muted small">Cukup nama singkat, cth "Rekening BRI". Tidak perlu menulis nomor rekening lengkap.</p>' +
      '<h3 class="mt">Saldo awal akun kas</h3><p class="muted small">Isi uang yang benar-benar ada pada awal tanggal ini. Aplikasi lalu menghitung saldo sekarang di halaman Kas.</p>' +
      '<div class="grid2"><div><label class="lbl">Per tanggal (awal hari)</label><input class="inp" type="date" name="saldoTgl" max="' + todayKey() + '" value="' + esc((c.saldo && c.saldo.tgl) || '') + '"></div><div></div>' +
      '<div><label class="lbl">Saldo Tunai (Rp)</label><input class="inp" type="number" name="saldoTunai" min="0" step="1" inputmode="numeric" value="' + ((c.saldo && c.saldo.tgl) ? num(c.saldo.tunai) : '') + '"></div>' +
      '<div><label class="lbl">Saldo ' + esc(bankNama()) + ' (Rp)</label><input class="inp" type="number" name="saldoBank" min="0" step="1" inputmode="numeric" value="' + ((c.saldo && c.saldo.tgl) ? num(c.saldo.bank) : '') + '"></div></div>' +
      '<label class="lbl">Batas diskon kasir tanpa PIN owner (%)</label><input class="inp" type="number" name="maxDiskon" min="0" max="100" step="1" value="' + maxDisc() + '">' +
      '<label class="check"><input type="checkbox" name="printer"' + (c.printer ? ' checked' : '') + '> Pakai printer struk (tampilkan tombol Cetak)</label>' +
      '<h3 class="mt">Program stamp pelanggan</h3><label class="check"><input type="checkbox" name="memAktif"' + (memberCfg().aktif ? ' checked' : '') + '> Aktif</label>' +
      '<input type="hidden" name="memKatSet" value="1"><label class="lbl">Kategori yang dihitung sebagai cup (dapat stamp &amp; bisa dipotong voucher)</label><div class="kat-checks">' +
      catOrder().map(k => '<label class="check"><input type="checkbox" name="memKat" value="' + esc(k) + '"' + (isCupKat(k) ? ' checked' : '') + '> ' + esc(k) + '</label>').join('') + '</div>' +
      '<div class="grid2"><div><label class="lbl">Jumlah cup untuk 1 voucher</label><input class="inp" type="number" name="memTarget" min="1" max="50" step="1" value="' + memberCfg().target + '"></div>' +
      '<div><label class="lbl">Potongan voucher untuk 1 cup (%)</label><input class="inp" type="number" name="memPct" min="1" max="100" step="1" value="' + memberCfg().pct + '"></div></div>' +
      '<button class="btn primary mt">Simpan Setelan</button></form>' +
      syncCard() +
      '<div class="card padded"><h3>Backup & Pemulihan</h3><p class="muted">File backup <b>dikunci dengan kata sandi</b>. Simpan file-nya di tempat lain (Drive, flashdisk) dan catat kata sandinya di tempat aman.</p>' +
      '<p>Backup terakhir: <b>' + (S.meta.backup ? esc(fdt(S.meta.backup.ts)) : 'belum pernah') + '</b></p>' +
      '<button class="btn primary" data-act="backup">Download backup</button> <label class="btn file-btn">Pulihkan dari backup<input type="file" accept=".json,.rjk,application/json" data-change="restore-file" hidden></label>' +
      '<p class="muted small mt" id="persist-info"></p></div>' +
      '<div class="card padded"><h3>Import Data dari Excel</h3><p class="muted">Masukkan bahan/stok, menu & harga, dan resep dari file Excel (.xlsx) atau CSV.</p><button class="btn primary" data-act="import-open">Import Excel</button> <a class="btn" href="templates/template-import-renjana.xlsx" download>Download template</a></div></div>' +
      '<div><div class="card padded"><h3>Pengguna</h3><table class="tbl compact"><tbody>' +
      S.users.slice().sort(byName).map(u => '<tr><td><b>' + esc(u.nama) + '</b><br><small class="muted">' + (u.role === 'owner' ? 'Owner' : 'Kasir') + (u.aktif === false ? ' · nonaktif' : '') + '</small></td><td class="num nowrap"><button class="link" data-act="user-pin" data-id="' + esc(u.id) + '">Ganti PIN</button>' +
        (u.id !== session.id ? ' · <button class="link' + (u.aktif === false ? '' : ' danger') + '" data-act="user-toggle" data-id="' + esc(u.id) + '">' + (u.aktif === false ? 'Aktifkan' : 'Nonaktifkan') + '</button>' : '') + '</td></tr>').join('') +
      '</tbody></table><button class="btn mt" data-act="user-new">Tambah pengguna</button>' +
      '<p class="note">Kasir hanya bisa: jualan, buka/tutup shift (tanpa melihat angka seharusnya), lihat transaksi, catat kas shift berjalan, lihat stok. Pembatalan transaksi & diskon di atas batas butuh PIN owner. Aplikasi terkunci otomatis setelah 15 menit tidak dipakai.</p></div>' +
      '<div class="card padded"><h3>Keamanan Tablet</h3><ul class="small"><li>Pasang kunci layar tablet.</li><li>Matikan <b>Opsi Developer</b> di Setelan Android.</li><li>Aktifkan <b>Sematkan Aplikasi</b> (Screen Pinning) agar kasir tidak keluar dari aplikasi.</li><li>Jangan "Hapus data" Chrome/aplikasi — data kasir ikut terhapus.</li></ul></div>' +
      '<div class="card padded"><h3>Tentang & Pembaruan</h3><p>Kasir Offline ' + esc(c.usaha) + '<br>Versi <b>' + APP_VER + '</b><br><span class="muted">Developed by iartech</span></p><p class="muted small">Aplikasi memeriksa versi baru otomatis tiap jam saat tablet online. Sebutkan nomor versi ini saat melaporkan masalah.</p><button class="btn" data-act="check-update">Cek pembaruan</button></div></div></div>';
  }
  function persistInfo() {
    const el = $('#persist-info'); if (!el || !navigator.storage || !navigator.storage.persisted) return;
    navigator.storage.persisted().then(p => { el.textContent = p ? 'Penyimpanan permanen aktif.' : 'Penyimpanan belum permanen. Pasang aplikasi ke layar utama agar data lebih aman, dan rutin backup.'; }).catch(() => {});
  }
  function userModal(id) {
    const u = S.users.find(x => x.id === id);
    openModal('<form data-form="user-save" autocomplete="off"><h3>' + (u ? 'Ganti PIN: ' + esc(u.nama) : 'Tambah Pengguna') + '</h3><input type="hidden" name="id" value="' + esc(id || '') + '">' +
      (u ? '' : '<label class="lbl">Nama</label><input class="inp" name="nama" required maxlength="40" autofocus><label class="lbl">Peran</label><select class="inp" name="role"><option value="kasir">Kasir</option><option value="owner">Owner</option></select>') +
      '<div class="grid2"><div><label class="lbl">PIN baru (6 angka)</label><input class="inp" name="pin" type="password" inputmode="numeric" maxlength="6" required' + (u ? ' autofocus' : '') + '></div><div><label class="lbl">Ulangi PIN</label><input class="inp" name="pin2" type="password" inputmode="numeric" maxlength="6" required></div></div>' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Simpan</button></div></form>');
  }
  function backupModal() {
    openModal('<form data-form="backup" autocomplete="off"><h3>Download Backup</h3><p class="muted">Buat kata sandi untuk mengunci file backup. <b>Tanpa kata sandi ini, backup tidak bisa dibuka</b> — catat di tempat aman (mis. pengelola kata sandi).</p>' +
      '<label class="lbl">Kata sandi backup (min. 8 karakter)</label><input class="inp" name="pass" type="password" minlength="8" maxlength="128" required autofocus autocomplete="new-password">' +
      '<label class="lbl">Ulangi kata sandi</label><input class="inp" name="pass2" type="password" minlength="8" maxlength="128" required autocomplete="new-password">' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Kunci & Download</button></div></form>');
  }
  async function collectData() {
    const data = {};
    for (const s of STORES) {
      if (s === 'meta') data.meta = Object.values(S.meta).filter(m => !/^lock|^draft$/.test(m.id));
      else data[s] = MEM.indexOf(s) >= 0 ? S[s] : await idbAll(s);
    }
    return data;
  }
  function validBackup(d) {
    if (!d || typeof d !== 'object') return false;
    if (d.pelanggan === undefined) d.pelanggan = [];
    return STORES.every(s => Array.isArray(d[s]) && d[s].every(r => r && typeof r === 'object' && typeof r.id === 'string' && r.id.length < 200)) &&
      d.users.some(u => u.role === 'owner' && typeof u.salt === 'string' && typeof u.pinHash === 'string');
  }
  function doRestore(d) {
    return new Promise((res, rej) => {
      const t = db.transaction(STORES, 'readwrite');
      STORES.forEach(s => { const st = t.objectStore(s); st.clear(); d[s].forEach(r => st.put(sanitize(r, ''))); });
      t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Gagal memulihkan'));
    });
  }

  /* ---------- IMPORT EXCEL (.xlsx / .csv) — dibaca langsung di tablet, tanpa library luar ---------- */
  let imp = null;
  const ZIP_LIMIT = 40 * 1024 * 1024;
  function zipIndex(buf) {
    const dv = new DataView(buf), L = buf.byteLength; let e = -1;
    for (let i = L - 22; i >= Math.max(0, L - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('File bukan Excel .xlsx yang valid.');
    const n = dv.getUint16(e + 10, true), out = {}, td = new TextDecoder();
    let p = dv.getUint32(e + 16, true);
    for (let k = 0; k < n && k < 2000; k++) {
      if (p + 46 > L || dv.getUint32(p, true) !== 0x02014b50) throw new Error('File Excel rusak.');
      const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
      out[td.decode(new Uint8Array(buf, p + 46, nl))] = { m: dv.getUint16(p + 10, true), cs: dv.getUint32(p + 20, true), us: dv.getUint32(p + 24, true), o: dv.getUint32(p + 42, true) };
      p += 46 + nl + el + cl;
    }
    return out;
  }
  async function zipGet(buf, f) {
    const dv = new DataView(buf);
    if (f.o + 30 > buf.byteLength) throw new Error('File Excel rusak.');
    const s = f.o + 30 + dv.getUint16(f.o + 26, true) + dv.getUint16(f.o + 28, true);
    if (s + f.cs > buf.byteLength) throw new Error('File Excel rusak.');
    const d = new Uint8Array(buf, s, f.cs);
    if (f.m === 0) return d;
    if (f.m !== 8) throw new Error('Format kompresi file tidak didukung.');
    if (typeof DecompressionStream === 'undefined') throw new Error('Perbarui Google Chrome untuk memakai import Excel.');
    const rd = new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const parts = []; let tot = 0;
    for (;;) {
      const r = await rd.read(); if (r.done) break;
      tot += r.value.length;
      if (tot > ZIP_LIMIT) { rd.cancel(); throw new Error('Isi file terlalu besar.'); } // cegah "zip bomb"
      parts.push(r.value);
    }
    const out = new Uint8Array(tot); let o = 0; parts.forEach(x => { out.set(x, o); o += x.length; });
    return out;
  }
  function colIdx(ref) { const m = /^([A-Z]{1,3})/.exec(ref || ''); if (!m) return -1; let n = 0; for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }
  async function readXlsx(buf) {
    const files = zipIndex(buf), td = new TextDecoder();
    const txt = async n => files[n] ? td.decode(await zipGet(buf, files[n])) : null;
    const xml = s => new DOMParser().parseFromString(s, 'application/xml');
    const wb = await txt('xl/workbook.xml'); if (!wb) throw new Error('Bukan file Excel .xlsx yang valid.');
    const relMap = {};
    Array.from(xml((await txt('xl/_rels/workbook.xml.rels')) || '<x/>').getElementsByTagName('Relationship')).forEach(r => { relMap[r.getAttribute('Id')] = r.getAttribute('Target'); });
    const ssx = await txt('xl/sharedStrings.xml');
    const ss = ssx ? Array.from(xml(ssx).getElementsByTagName('si')).map(si => Array.from(si.getElementsByTagName('t')).map(t => t.textContent).join('')) : [];
    const sheets = [];
    for (const s of Array.from(xml(wb).getElementsByTagName('sheet')).slice(0, 20)) {
      const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      let tgt = relMap[rid]; if (!tgt) continue;
      tgt = tgt.replace(/^\//, ''); if (tgt.indexOf('xl/') !== 0) tgt = 'xl/' + tgt;
      const sx = await txt(tgt); if (!sx) continue;
      const rows = [];
      Array.from(xml(sx).getElementsByTagName('row')).forEach((rEl, k) => {
        const ri = rEl.getAttribute('r') ? num(rEl.getAttribute('r')) - 1 : k; if (ri < 0 || ri > 20000) return;
        const row = [];
        Array.from(rEl.getElementsByTagName('c')).forEach(cEl => {
          let ci = colIdx(cEl.getAttribute('r')); if (ci < 0) ci = row.length; if (ci > 60) return;
          const t = cEl.getAttribute('t'), vEl = cEl.getElementsByTagName('v')[0];
          let v = vEl ? vEl.textContent : '';
          if (t === 's') v = ss[+v] != null ? ss[+v] : '';
          else if (t === 'inlineStr') v = Array.from(cEl.getElementsByTagName('t')).map(x => x.textContent).join('');
          else if (t !== 'str' && t !== 'e' && t !== 'b' && v !== '') v = Number(v);
          row[ci] = v;
        });
        rows[ri] = row;
      });
      sheets.push({ name: str(s.getAttribute('name') || 'Sheet', 40), rows: Array.from(rows, r => r || []) });
    }
    if (!sheets.length) throw new Error('Tidak ada sheet yang bisa dibaca.');
    return sheets;
  }
  function parseCsv(text) {
    text = text.replace(/^﻿/, '');
    const first = text.split(/\r?\n/)[0] || '';
    const sep = first.indexOf('\t') >= 0 ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length && rows.length < 20000; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { row.push(f); f = ''; }
      else if (ch === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
      else f += ch;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  // Angka gaya Indonesia: "Rp 22.000" → 22000, "1,5" → 1.5
  function parseNum(v) {
    if (typeof v === 'number') return v;
    let s = String(v == null ? '' : v).replace(/rp\.?/ig, '').replace(/\s/g, '');
    if (!s) return NaN;
    if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (s.indexOf(',') >= 0) s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    if (!/^-?\d*\.?\d+$/.test(s)) return NaN;
    return Number(s);
  }
  const SYN = {
    urut: ['urutan', 'no', 'nomor', 'no urut'],
    nama_menu: ['nama menu', 'menu', 'nama produk', 'produk', 'item', 'nama item', 'nama minuman', 'minuman'],
    nama_bahan: ['nama bahan', 'bahan', 'bahan baku', 'nama bahan baku', 'nama barang', 'barang'],
    nama: ['nama'],
    kategori: ['kategori', 'jenis', 'kategori menu', 'grup', 'group', 'golongan'],
    harga_jual: ['harga jual', 'harga menu', 'price', 'harga'],
    satuan: ['satuan', 'unit', 'uom'],
    stok: ['stok', 'stock', 'jumlah stok', 'stok awal', 'stok sekarang', 'sisa stok', 'sisa', 'qty stok'],
    min: ['stok minimum', 'minimum', 'min', 'stok min', 'batas minimum', 'min stok'],
    harga_bahan: ['harga per satuan', 'harga satuan', 'harga/satuan', 'hpp', 'hpp per satuan', 'harga beli per satuan', 'harga beli', 'modal', 'harga'],
    lacak: ['lacak stok', 'lacak', 'track stok', 'dilacak'],
    qty: ['jumlah', 'takaran', 'qty', 'pemakaian', 'komposisi', 'jumlah pakai', 'takaran per porsi'],
    tgl: ['tanggal', 'tgl', 'date', 'tanggal transaksi', 'waktu'],
    kjenis: ['jenis', 'masuk/keluar', 'tipe', 'arus'],
    kkat: ['kategori', 'kategori kas', 'pos biaya'],
    kjml: ['jumlah', 'jumlah rp', 'nominal', 'nilai', 'debet'],
    akun: ['akun', 'sumber', 'sumber dana', 'rekening', 'dibayar dari', 'metode'],
    ket: ['keterangan', 'ket', 'uraian', 'catatan', 'deskripsi'],
    toko: ['uang toko', 'toko', 'masukkan', 'import', 'masuk aplikasi'],
  };
  function normH(s) { return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9/ ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function detectFor(rows, type) {
    for (let r = 0; r < Math.min(rows.length, 10); r++) {
      const h = (rows[r] || []).map(normH), f = k => { for (const x of SYN[k]) { const i = h.indexOf(x); if (i >= 0) return i; } return -1; };
      if (type === 'resep') { const c = { menu: f('nama_menu'), bahan: f('nama_bahan'), qty: f('qty') }; if (c.menu >= 0 && c.bahan >= 0 && c.qty >= 0) return { hr: r, c, h: rows[r] }; }
      if (type === 'bahan') { const n = f('nama_bahan') >= 0 ? f('nama_bahan') : f('nama'); const c = { nama: n, satuan: f('satuan'), stok: f('stok'), min: f('min'), harga: f('harga_bahan'), lacak: f('lacak') }; if (c.nama >= 0 && c.satuan >= 0) return { hr: r, c, h: rows[r] }; }
      if (type === 'kas') { const c = { tgl: f('tgl'), jenis: f('kjenis'), kat: f('kkat'), jml: f('kjml'), akun: f('akun'), ket: f('ket'), toko: f('toko') }; if (c.tgl >= 0 && c.jml >= 0 && c.kat >= 0 && f('nama_menu') < 0 && f('nama_bahan') < 0) return { hr: r, c, h: rows[r] }; }
      if (type === 'menu') { const n = f('nama_menu') >= 0 ? f('nama_menu') : f('nama'); const c = { nama: n, kat: f('kategori'), harga: f('harga_jual'), urut: f('urut') }; if (c.nama >= 0 && c.harga >= 0) return { hr: r, c, h: rows[r] }; }
    }
    return null;
  }
  // Tanggal dari Excel: angka seri Excel, "dd/mm/yy[yy] [hh:mm[:ss]]" atau "yyyy-mm-dd [hh:mm]".
  function parseTgl(v) {
    const s = String(v == null ? '' : v).trim(); let m, d;
    if (/^\d{5}(\.\d+)?$/.test(s)) { const n = Number(s), base = new Date(1899, 11, 30); d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + Math.floor(n)); d.setMinutes(Math.round((n % 1) * 1440)); }
    else if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})(?:[ T,]+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?)?$/))) d = new Date(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2] - 1, +m[1], m[4] ? +m[4] : 12, m[5] ? +m[5] : 0, m[6] ? +m[6] : 0);
    else if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/))) d = new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 12, m[5] ? +m[5] : 0, m[6] ? +m[6] : 0);
    if (!d || isNaN(d) || d.getFullYear() < 2020 || d.getTime() > Date.now() + 864e5) return NaN;
    return d.getTime();
  }
  // id tetap dari isi baris, supaya file yang sama tidak tercatat dua kali bila di-import ulang
  function hashId(s) { let a = 0x811c9dc5, b = 0x9e3779b9; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822519); } return 'imp' + (a >>> 0).toString(36) + (b >>> 0).toString(36); }
  function autoType(rows) { for (const t of ['resep', 'bahan', 'menu', 'kas']) if (detectFor(rows, t)) return t; return 'skip'; }
  function planImport() {
    const now = Date.now(), sumr = [], mut = [];
    const bMap = new Map(S.bahan.map(b => [b.nama.toLowerCase(), Object.assign({}, b)]));
    const mMap = new Map(S.menu.map(m => [m.nama.toLowerCase(), Object.assign({}, m, { resep: (m.resep || []).slice() })]));
    const tB = new Set(), tM = new Set(), order = { bahan: 0, menu: 1, resep: 2, kas: 3 }, kasOps = [], kasSeen = new Set();
    const LBL = { tgl: 'Tanggal', jenis: 'Jenis', jml: 'Jumlah', akun: 'Akun', ket: 'Keterangan', toko: 'Uang toko?', urut: 'Urutan', lacak: 'Lacak stok', nama: 'Nama', satuan: 'Satuan', stok: 'Stok', min: 'Minimum', harga: 'Harga', kat: 'Kategori', menu: 'Menu', bahan: 'Bahan', qty: 'Jumlah' };
    imp.sheets.filter(s => s.type !== 'skip').sort((a, b) => order[a.type] - order[b.type]).forEach(sh => {
      const res = { name: sh.name, baru: 0, ubah: 0, lewat: 0, err: [], cols: '' };
      sumr.push(res);
      const d = detectFor(sh.rows, sh.type);
      if (!d) { res.err.push('Judul kolom wajib tidak ditemukan untuk jenis ini. Lihat template.'); return; }
      res.cols = Object.keys(d.c).filter(k => d.c[k] >= 0).map(k => LBL[k] + ' ← "' + str(d.h[d.c[k]], 30) + '"').join(', ');
      const c = d.c, get = (row, i) => i >= 0 ? row[i] : '', bad = (i, m) => { res.lewat++; res.err.push('Baris ' + (d.hr + i + 2) + ': ' + m); };
      const rows = sh.rows.slice(d.hr + 1, d.hr + 1 + 5000);
      if (sh.type === 'bahan') rows.forEach((row, i) => {
        const nama = str(get(row, c.nama), 50); if (!nama) return;
        const sat = str(get(row, c.satuan), 15); if (!sat) return bad(i, '"' + nama + '" satuan kosong');
        const stok = parseNum(get(row, c.stok)), min = parseNum(get(row, c.min)), harga = parseNum(get(row, c.harga)), key = nama.toLowerCase();
        const lv = c.lacak >= 0 ? String(get(row, c.lacak) == null ? '' : get(row, c.lacak)).trim().toLowerCase() : '';
        const noStok = /^(tidak|tdk|no|n|0|false|x)$/.test(lv);
        let b = bMap.get(key);
        if (b) {
          res.ubah++; b.satuan = sat; if (c.lacak >= 0) b.noStok = noStok;
          if (!isNaN(min)) b.min = Math.max(0, min);
          if (!isNaN(harga)) b.harga = Math.max(0, harga);
          if (!isNaN(stok) && r3(stok) !== r3(b.stok)) { mut.push({ b, qty: r3(Math.max(0, stok) - b.stok), j: 'import' }); b.stok = r3(Math.max(0, stok)); }
        } else {
          res.baru++;
          b = { id: uid(), nama, satuan: sat, stok: isNaN(stok) ? 0 : r3(Math.max(0, stok)), min: isNaN(min) ? 0 : Math.max(0, min), harga: isNaN(harga) ? 0 : Math.max(0, harga), noStok, ts: now };
          bMap.set(key, b); if (b.stok > 0 && !noStok) mut.push({ b, qty: b.stok, j: 'awal' });
        }
        tB.add(key);
      });
      let nextUrut = Array.from(mMap.values()).reduce((x, m) => Math.max(x, num(m.urut)), 0);
      if (sh.type === 'menu') rows.forEach((row, i) => {
        const nama = str(get(row, c.nama), 60); if (!nama) return;
        const harga = Math.round(parseNum(get(row, c.harga)));
        if (!(harga > 0)) return bad(i, '"' + nama + '" harga tidak valid');
        const kat = str(get(row, c.kat), 30), key = nama.toLowerCase();
        let m = mMap.get(key);
        const u = Math.round(parseNum(get(row, c.urut)));
        if (m) { res.ubah++; m.harga = harga; if (kat) m.kategori = kat; if (u > 0) m.urut = u; }
        else { res.baru++; m = { id: uid(), nama, kategori: kat || 'Lainnya', harga, urut: u > 0 ? u : ++nextUrut, aktif: true, resep: [], ts: now }; mMap.set(key, m); }
        tM.add(key);
      });
      if (sh.type === 'kas') rows.forEach((row, i) => {
        const raw = row.map(x => String(x == null ? '' : x).trim()); if (!raw.some(Boolean)) return;
        if (c.toko >= 0 && !/^(ya|y|yes|v|1|true|ok)$/i.test(raw[c.toko])) { res.lewat++; return; } // hanya baris bertanda "Ya"
        const ts = parseTgl(get(row, c.tgl)); if (isNaN(ts)) return bad(i, 'tanggal "' + str(raw[c.tgl], 20) + '" tidak terbaca');
        const jml = Math.round(Math.abs(parseNum(get(row, c.jml)))); if (!(jml > 0)) return bad(i, 'jumlah tidak valid');
        const jv = c.jenis >= 0 ? raw[c.jenis].toLowerCase() : '', jenis = /^(masuk|kredit|in|pemasukan)/.test(jv) ? 'masuk' : 'keluar';
        const cats = jenis === 'masuk' ? KAS_MASUK : KAS_KELUAR, kv = c.kat >= 0 ? raw[c.kat].toLowerCase() : '';
        const kat = cats.find(x => x.toLowerCase() === kv) || cats.find(x => kv && x.toLowerCase().indexOf(kv) === 0) || (jenis === 'masuk' ? 'Lainnya' : MKN_RE.test(str(get(row, c.ket), 100)) ? 'Makan Karyawan' : 'Operasional Lain');
        const av = c.akun >= 0 ? raw[c.akun].toLowerCase() : '', metode = /tunai|cash|laci/.test(av) && !/non/.test(av) ? 'Tunai' : 'Non-tunai';
        const ket = str(get(row, c.ket), 100), id = hashId([ts, jenis, jml, ket].join('|'));
        if (kasSeen.has(id) || (imp.kasIds && imp.kasIds.has(id))) { res.lewat++; return; }
        kasSeen.add(id); res.baru++;
        kasOps.push(['kas', { id, ts, jenis, kategori: kat, jumlah: jml, metode, ket, src: 'import', userId: session.id, userNama: session.nama, status: 'ok' }]);
      });
      if (sh.type === 'resep') {
        const grp = new Map();
        rows.forEach((row, i) => {
          const mn = str(get(row, c.menu), 60), bn = str(get(row, c.bahan), 50); if (!mn && !bn) return;
          const m = mMap.get(mn.toLowerCase()), b = bMap.get(bn.toLowerCase()), qn = parseNum(get(row, c.qty));
          if (!m) return bad(i, 'menu "' + mn + '" belum ada');
          if (!b) return bad(i, 'bahan "' + bn + '" belum ada');
          if (!(qn > 0)) return bad(i, 'jumlah "' + mn + ' / ' + bn + '" tidak valid');
          if (!grp.has(m)) grp.set(m, []);
          const list = grp.get(m), ex = list.find(r => r.bahanId === b.id);
          if (ex) ex.qty = r3(ex.qty + qn); else list.push({ bahanId: b.id, qty: r3(qn) });
          if (!tB.has(b.nama.toLowerCase()) && !S.bahan.some(x => x.id === b.id)) tB.add(b.nama.toLowerCase());
        });
        grp.forEach((list, m) => { m.resep = list; res.ubah++; tM.add(m.nama.toLowerCase()); });
      }
    });
    const ops = [];
    tB.forEach(k => ops.push(['bahan', bMap.get(k)]));
    tM.forEach(k => ops.push(['menu', mMap.get(k)]));
    kasOps.forEach(o => ops.push(o));
    mut.forEach(x => ops.push(['mutasi', { id: uid(), ts: now, bahanId: x.b.id, jenis: x.j, qty: x.qty, nilai: Math.round(x.qty * num(x.b.harga)), ref: 'import', ket: 'Import Excel: ' + str(imp.file, 40), userNama: session.nama }]));
    return { ops, sum: sumr };
  }
  function importStartModal() {
    openModal('<h3>Import dari Excel</h3><p>Masukkan data <b>bahan/stok</b>, <b>menu & harga</b>, <b>resep</b>, dan <b>catatan kas</b> sekaligus dari file Excel (.xlsx) atau CSV.</p>' +
      '<ol class="small steps"><li>Sebaiknya pakai template agar judul kolom terbaca otomatis. Judul kolom lain yang mirip (mis. "Nama Produk", "Harga Jual") juga dikenali.</li><li>Pilih file → periksa pratinjau → tekan <b>Import Sekarang</b>.</li><li>Nama yang sudah ada akan <b>diperbarui</b>, nama baru akan <b>ditambahkan</b>. Tidak ada yang dihapus.</li></ol>' +
      '<div class="modal-actions"><a class="btn left" href="templates/template-import-renjana.xlsx" download>Download template</a><button type="button" class="btn" data-act="close">Batal</button>' +
      '<label class="btn primary file-btn">Pilih file Excel<input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-change="import-file" hidden></label></div>');
  }
  function importPreview() {
    const plan = planImport(); imp.plan = plan;
    const T = [['skip', 'Lewati'], ['bahan', 'Bahan / Stok'], ['menu', 'Menu & Harga'], ['resep', 'Resep'], ['kas', 'Catatan Kas']];
    openModal('<form data-form="import"><h3>Pratinjau Import</h3><p class="muted">File: <b>' + esc(imp.file) + '</b></p>' +
      '<div class="card flat"><table class="tbl"><thead><tr><th>Sheet</th><th>Isi sebagai</th><th class="num">Baru</th><th class="num">Diperbarui</th><th class="num">Dilewati</th></tr></thead><tbody>' +
      imp.sheets.map((s, i) => {
        const r = plan.sum.find(x => x.name === s.name && s.type !== 'skip');
        return '<tr><td><b>' + esc(s.name) + '</b><br><small class="muted">' + s.rows.length + ' baris</small></td><td><select class="inp" data-change="imp-type" data-i="' + i + '">' + T.map(o => '<option value="' + o[0] + '"' + (s.type === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></td>' +
          '<td class="num">' + (r ? r.baru : '-') + '</td><td class="num">' + (r ? r.ubah : '-') + '</td><td class="num">' + (r ? r.lewat : '-') + '</td></tr>' +
          (r && r.cols ? '<tr><td colspan="5" class="small muted">Kolom terbaca: ' + esc(r.cols) + '</td></tr>' : '') +
          (r && r.err.length ? '<tr><td colspan="5" class="small err-text">' + r.err.slice(0, 8).map(esc).join('<br>') + (r.err.length > 8 ? '<br>…dan ' + (r.err.length - 8) + ' lainnya' : '') + '</td></tr>' : '');
      }).join('') + '</tbody></table></div>' +
      (imp.sheets.some(x => x.type === 'kas') ? '<p class="note">Catatan kas: hanya baris dengan kolom "Uang toko?" = <b>Ya</b> yang dimasukkan. Baris yang sudah pernah di-import otomatis dilewati.</p>' : '') +
      '<p class="note">Stok dari Excel <b>menggantikan</b> stok di aplikasi (tercatat di riwayat stok). Resep di Excel <b>menggantikan</b> resep menu tersebut. Disarankan <b>Download Backup</b> dulu sebelum import.</p>' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary"' + (plan.ops.length ? '' : ' disabled') + '>Import Sekarang</button></div></form>', true);
  }

  /* ---------- aksi klik ---------- */
  const ACT = {
    nav(el) { page = el.dataset.p; search = ''; renderMain(); $('#main').scrollTop = 0; },
    lock() { lockApp(); },
    close() { closeModal(); },
    'pick-user'(el) { loginUser = el.dataset.id; pinBuf = ''; render(); },
    'pin-key'(el) { if (busy || pinBuf.length >= 6) return; pinBuf += el.dataset.k; if (pinBuf.length === 6) doLogin(); else render(); },
    'pin-back'() { pinBuf = pinBuf.slice(0, -1); render(); },
    'pin-cancel'() { loginUser = null; pinBuf = ''; render(); },
    'shift-open'() { shiftOpenModal(); },
    async 'shift-close'() { await shiftCloseModal(); },
    'shift-view'(el) { requireOwner(); const s = S.shift.find(x => x.id === el.dataset.id); if (s) shiftViewModal(s); },
    cat(el) { catSel = el.dataset.c; renderMain(); },
    add(el) {
      const m = S.menu.find(x => x.id === el.dataset.id); if (!m) return;
      if (maxPorsi(m) <= 0) toast('Stok bahan "' + m.nama + '" tercatat habis. Tetap ditambahkan — cek stok nanti.', 'err');
      const ex = cart.find(c => c.menuId === m.id && !c.catatan);
      if (ex) ex.qty++; else cart.push({ menuId: m.id, nama: m.nama, harga: m.harga, qty: 1, catatan: '' });
      refreshPos();
    },
    'ci-inc'(el) { const c = cart[+el.dataset.i]; if (c) { c.qty++; refreshPos(); } },
    'ci-dec'(el) { const i = +el.dataset.i, c = cart[i]; if (!c) return; if (c.qty > 1) c.qty--; else cart.splice(i, 1); if (!cart.length) disc = { type: 'rp', val: 0 }; refreshPos(); },
    'ci-note'(el) {
      const i = +el.dataset.i, c = cart[i]; if (!c) return;
      openModal('<form data-form="ci-note"><h3>Catatan: ' + esc(c.nama) + '</h3><input type="hidden" name="i" value="' + i + '"><input class="inp" name="catatan" maxlength="60" autofocus value="' + esc(c.catatan) + '" placeholder="cth: less sugar, extra ice">' +
        '<div class="quick">' + ['Less sugar', 'No sugar', 'Less ice', 'Panas', 'Extra shot', 'Bungkus'].map(t => '<button type="button" class="btn sm" data-act="note-q" data-t="' + t + '">' + t + '</button>').join('') + '</div>' +
        '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Simpan</button></div></form>');
    },
    'note-q'(el) { const f = $('form[data-form="ci-note"]'), v = f.catatan.value.trim(); f.catatan.value = (v ? v + ', ' : '') + el.dataset.t; },
    'ob-list'() { obListModal(); },
    'ob-save'() {
      if (!cart.length) return;
      const ob = obId && obList().find(b => b.id === obId);
      openModal('<form data-form="ob-save"><h3>' + (ob ? 'Simpan perubahan open bill' : 'Simpan sebagai open bill') + '</h3><p class="muted small">Pesanan disimpan dulu, dibayar nanti. Bahan stok baru terpotong saat dibayar.</p>' +
        '<label class="lbl">Nama pelanggan / No. meja</label><input class="inp lg" name="nama" maxlength="40" required autofocus value="' + esc(ob ? ob.nama : orderName) + '" placeholder="cth: Meja 3 / Pak Andi">' +
        '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Simpan</button></div></form>');
    },
    async 'ob-open'(el) {
      const b = obList().find(x => x.id === el.dataset.id); if (!b) return;
      if (cart.length && obId !== b.id) {
        if (obId) { const cur = obList().find(x => x.id === obId); await obSaveCurrent(cur ? cur.nama : orderName || 'Tanpa nama'); }
        else if (!confirm('Keranjang masih berisi pesanan yang belum disimpan. Kosongkan lalu buka bill "' + b.nama + '"?')) return;
      }
      cart = (b.cart || []).map(c => Object.assign({}, c)); disc = b.disc ? Object.assign({}, b.disc) : { type: 'rp', val: 0 };
      member = pelById(b.member) ? b.member : null; useVoucher = !!(member && b.useVoucher); orderName = b.nama; obId = b.id;
      closeModal(); refreshPos(); toast('Open bill "' + b.nama + '" dibuka. Tambah pesanan atau tekan Bayar.', 'ok');
    },
    async 'ob-close'() {
      const b = obId && obList().find(x => x.id === obId); if (!b) { obId = null; refreshPos(); return; }
      await obSaveCurrent(b.nama); refreshPos(); toast('Open bill "' + b.nama + '" disimpan.', 'ok');
    },
    'ob-del'(el) {
      const b = obList().find(x => x.id === el.dataset.id); if (!b) return;
      openModal('<form data-form="ob-del"><h3>Hapus Open Bill</h3><p><b>' + esc(b.nama) + '</b> · ' + rp(obTotal(b)) + '</p><input type="hidden" name="id" value="' + esc(b.id) + '">' +
        '<label class="lbl">Alasan</label><input class="inp" name="alasan" maxlength="80" required placeholder="cth: pelanggan batal pesan">' +
        (isOwner() ? '' : '<label class="lbl">PIN owner</label><input class="inp" type="password" inputmode="numeric" name="pin" required autocomplete="off">') +
        '<p class="muted small">Pesanan yang sudah dibayar jangan dihapus — buka lalu tekan Bayar.</p>' +
        '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn danger">Hapus</button></div></form>');
    },
    'cart-clear'() { if (confirm('Kosongkan pesanan?')) { cart = []; disc = { type: 'rp', val: 0 }; orderName = ''; refreshPos(); } },
    disc() {
      openModal('<form data-form="disc" autocomplete="off"><h3>Diskon</h3><div class="seg"><label><input type="radio" name="type" value="rp"' + (disc.type === 'rp' ? ' checked' : '') + '><span>Rupiah</span></label><label><input type="radio" name="type" value="pct"' + (disc.type === 'pct' ? ' checked' : '') + '><span>Persen %</span></label></div>' +
        '<label class="lbl">Nilai diskon</label><input class="inp lg" type="number" name="val" min="0" step="any" autofocus value="' + (disc.val || '') + '">' +
        (isOwner() ? '' : '<p class="note">Batas diskon kasir: <b>' + maxDisc() + '%</b> dari subtotal. Lebih dari itu wajib PIN owner.</p><label class="lbl">PIN owner (jika melebihi batas)</label><input class="inp" name="pin" type="password" inputmode="numeric" maxlength="6">') +
        '<div class="modal-actions"><button type="button" class="btn left" data-act="disc-clear">Hapus diskon</button><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Terapkan</button></div></form>');
    },
    'disc-clear'() { disc = { type: 'rp', val: 0 }; closeModal(); refreshPos(); },
    pay() { if (!cart.length) return; if (!discAllowed()) { toast('Diskon melebihi batas kasir. Minta PIN owner di tombol Diskon.', 'err'); return; } payModal(); },
    'pay-quick'(el) { $('form[data-form="pay"]').bayar.value = el.dataset.v; updatePay(); },
    async 'trx-view'(el) { const t = await getOne('trx', el.dataset.id); if (t) receiptModal(t, false); },
    void(el) { voidModal(el.dataset.id); },
    async 'wa-send'(el) { const r = await linesFor(el.dataset.k, el.dataset.id); sendWa(r.text, ($('#wa-no') || {}).value); },
    async 'share-img'(el) { const r = await linesFor(el.dataset.k, el.dataset.id); await shareImage(r.lines, r.name); },
    async print(el) { const r = await linesFor(el.dataset.k, el.dataset.id); printLines(r.lines); },
    'kas-new'(el) { if (!openShift() && !isOwner()) { toast('Buka shift dulu.', 'err'); return; } kasModal(el.dataset.j); },
    async 'kas-batal'(el) {
      requireOwner(); const k = await getOne('kas', el.dataset.id); if (!k || k.status === 'batal') return;
      const m = await stokMasukOfKas(k), b = m && bahanById(m.bahanId);
      openModal('<form data-form="kas-batal"><h3>Batalkan Catatan Kas</h3><p>' + esc(k.kategori) + ' · ' + rp(k.jumlah) + ' · ' + esc(k.ket) + '</p><input type="hidden" name="id" value="' + esc(k.id) + '">' +
        (b ? '<label class="check"><input type="checkbox" name="stokJuga" checked> Batalkan juga stok masuknya: <b>' + esc(b.nama) + ' −' + fq(m.qty) + ' ' + esc(b.satuan) + '</b> (stok ' + fq(b.stok) + ' → ' + fq(r3(b.stok - m.qty)) + ')</label>' +
          '<p class="muted small">Hilangkan centang kalau barangnya memang ada, hanya pembayarannya yang salah.</p>' : '') +
        '<label class="lbl">Alasan</label><input class="inp" name="alasan" required maxlength="100" autofocus placeholder="cth: salah input jumlah">' +
        '<div class="modal-actions"><button type="button" class="btn" data-act="close">Kembali</button><button class="btn danger">Batalkan</button></div></form>');
    },
    'kas-pindah'() { requireOwner(); kasPindahModal(); },
    async 'utang-bayar'(el) { requireOwner(); await utangBayarModal(el.dataset.id); },
    async 'titip-bayar'(el) { requireOwner(); await titipBayarModal(el.dataset.id); },
    async 'kas-kat'(el) { requireOwner(); const k = await getOne('kas', el.dataset.id); if (k && k.status !== 'batal' && !isPindah(k)) kasKatModal(k); },
    'bahan-new'() { requireOwner(); bahanModal(); },
    'bahan-edit'(el) { requireOwner(); bahanModal(el.dataset.id); },
    async 'bahan-del'(el) {
      requireOwner(); const b = bahanById(el.dataset.id); if (!b) return;
      const used = S.menu.filter(m => (m.resep || []).some(r => r.bahanId === b.id));
      if (used.length) { toast('Tidak bisa dihapus: dipakai di resep ' + used.map(m => m.nama).join(', '), 'err'); return; }
      if (confirm('Hapus bahan "' + b.nama + '"?')) { await commit([['bahan', b, true]]); closeModal(); renderMain(); toast('Bahan dihapus'); }
    },
    'stok-in'(el) { requireOwner(); stokInModal(el.dataset.id); },
    'stok-out'(el) { requireOwner(); stokOutModal(el.dataset.id); },
    opname() { requireOwner(); opnameModal(); },
    async mutasi(el) { requireOwner(); await mutasiModal(el.dataset.id); },
    async 'mutasi-batal'(el) {
      requireOwner();
      const m = await getOne('mutasi', el.dataset.id), b = m && bahanById(m.bahanId);
      if (!m || !b || (m.jenis !== 'masuk' && m.jenis !== 'awal' && !(m.jenis === 'import' && num(m.qty) > 0)) || m.status === 'batal') return;
      const sisa = r3(b.stok - m.qty);
      openModal('<form data-form="mutasi-batal"><h3>Batalkan Stok Masuk</h3><input type="hidden" name="id" value="' + esc(m.id) + '">' +
        '<table class="tbl compact"><tr><td>Bahan</td><td class="num"><b>' + esc(b.nama) + '</b></td></tr><tr><td>Jumlah yang dibatalkan</td><td class="num red-text">-' + fq(m.qty) + ' ' + esc(b.satuan) + '</td></tr>' +
        '<tr><td>Stok sekarang → setelah dibatalkan</td><td class="num">' + fq(b.stok) + ' → <b>' + fq(sisa) + '</b> ' + esc(b.satuan) + '</td></tr>' + (m.nilai ? '<tr><td>Catatan kas belanja ' + rp(m.nilai) + '</td><td class="num">ikut dibatalkan</td></tr>' : '') + '</table>' +
        (sisa < 0 ? '<p class="err-text small">Stok jadi minus karena sebagian sudah terpakai. Setelah ini lakukan Stok opname untuk bahan ini.</p>' : '') +
        '<p class="note">Pakai ini kalau Stok masuk salah ketik. Setelah dibatalkan, masukkan lagi lewat <b>Stok masuk</b> dengan angka yang benar. Catatan lama tetap terlihat (dicoret) sebagai jejak.</p>' +
        '<label class="lbl">Alasan</label><input class="inp" name="alasan" required maxlength="100" autofocus placeholder="cth: salah ketik 50000, seharusnya 5000">' +
        '<div class="modal-actions"><button type="button" class="btn" data-act="mutasi" data-id="' + esc(b.id) + '">Kembali</button><button class="btn danger">Batalkan stok masuk</button></div></form>');
    },
    'menu-new'() { requireOwner(); menuModal(); },
    'menu-edit'(el) { requireOwner(); menuModal(el.dataset.id); },
    async 'menu-del'(el) { requireOwner(); const m = S.menu.find(x => x.id === el.dataset.id); if (m && confirm('Hapus menu "' + m.nama + '"? Riwayat transaksi tetap aman.')) { await commit([['menu', m, true]]); closeModal(); renderMain(); } },
    'rr-add'() { if (!S.bahan.length) { toast('Tambahkan bahan dulu di halaman Stok.', 'err'); return; } $('#rr-list').insertAdjacentHTML('beforeend', rrRow()); updateHppPrev(); },
    'rr-del'(el) { el.closest('.rr').remove(); updateHppPrev(); },
    'r-preset'(el) { preset(el.dataset.p); renderMain(); },
    async csv(el) { requireOwner(); await exportCsv(el.dataset.k); },
    backup() { requireOwner(); backupModal(); },
    async 'check-update'() { await checkUpdate(); },
    'reload-app'() { location.reload(); },
    'member-pick'() { memberModal(); },
    'member-add'() { memberModal(); },
    'member-select'(el) { const p = pelById(el.dataset.id); if (!p) return; member = p.id; useVoucher = vAvail(p) > 0; closeModal(); if (page === 'kasir') refreshPos(); else { toast(p.nama + ' dipilih untuk pesanan berikutnya.', 'ok'); saveDraft(); } },
    'member-clear'() { member = null; useVoucher = false; refreshPos(); },
    'member-edit'(el) { requireOwner(); memberEditModal(el.dataset.id); },
    async 'member-del'(el) {
      requireOwner(); const p = pelById(el.dataset.id); if (!p) return;
      if (!confirm('Hapus pelanggan "' + p.nama + '" beserta stamp & vouchernya? Riwayat transaksi tetap ada.')) return;
      await commit([['pelanggan', p, true]]); if (member === p.id) { member = null; useVoucher = false; }
      closeModal(); renderMain(); toast('Pelanggan dihapus.');
    },
    async 'img-share'() {
      if (!imgShare) return;
      try { await navigator.share({ files: [imgShare.file], title: imgShare.name }); } catch (e) { if (e.name !== 'AbortError') throw new Error('Browser ini tidak bisa membagikan gambar. Pakai tekan-tahan gambar → Simpan gambar.'); }
    },
    'img-dl'() { if (!imgShare) return; download(imgShare.name + '.png', imgShare.blob); toast('File gambar diunduh ke folder Download.', 'ok'); },
    'import-open'() { requireOwner(); importStartModal(); },
    'user-new'() { requireOwner(); userModal(); },
    'user-pin'(el) { requireOwner(); userModal(el.dataset.id); },
    async 'user-toggle'(el) {
      requireOwner(); const u = S.users.find(x => x.id === el.dataset.id); if (!u || u.id === session.id) return;
      if (u.aktif !== false && u.role === 'owner' && S.users.filter(x => x.role === 'owner' && x.aktif !== false).length <= 1) { toast('Harus ada minimal 1 owner aktif.', 'err'); return; }
      await commit([['users', Object.assign({}, u, { aktif: u.aktif === false })]]); renderMain();
    },
  };

  /* ---------- simpan form ---------- */
  function checkNewPin(pin, pin2) {
    if (!validPin(pin)) throw new Error('PIN harus 6 angka.');
    if (pin !== pin2) throw new Error('Ulangan PIN tidak sama.');
    if (weakPin(pin)) throw new Error('PIN terlalu mudah ditebak. Pilih kombinasi lain.');
  }
  const FORM = {
    async setup(f, fd) {
      const pin = String(fd.get('pin')), nama = str(fd.get('owner'), 40), usaha = str(fd.get('usaha'), 50);
      if (!usaha || !nama) throw new Error('Nama usaha dan nama owner wajib diisi.');
      checkNewPin(pin, String(fd.get('pin2')));
      const salt = newSalt(), u = { id: uid(), nama, role: 'owner', salt, pinHash: await hashPin(pin, salt), aktif: true, ts: Date.now() };
      let ops = [['meta', { id: 'config', usaha, alamat: str(fd.get('alamat'), 80), telp: str(fd.get('telp'), 20), footer: 'Nikmati setiap tegukan, rasakan Renjananya! IG @renjana_coffe46', maxDiskon: 10, printer: false, member: { aktif: true, target: 5, pct: 50 }, ts: Date.now() }], ['users', u]];
      if (fd.get('contoh')) ops = ops.concat(seedOps());
      await commit(ops);
      session = { id: u.id, nama: u.nama, role: u.role }; page = 'kasir'; resetIdle(); render();
      toast(fd.get('contoh') ? 'Selesai! Jangan lupa ganti contoh menu dengan menu asli.' : 'Selesai! Masukkan menu lewat Menu → Import Excel.', 'ok');
    },
    async 'shift-open'(f, fd) {
      if (openShift()) throw new Error('Masih ada shift yang terbuka.');
      await commit([['shift', { id: uid(), openTs: Date.now(), userId: session.id, userNama: session.nama, modalAwal: Math.max(0, Math.round(num(fd.get('modal')))), status: 'open' }]]);
      closeModal(); renderMain(); toast('Shift dibuka. Selamat berjualan!', 'ok');
    },
    async 'shift-close'(f, fd) {
      const sh = openShift(); if (!sh) throw new Error('Tidak ada shift terbuka.');
      if (String(fd.get('fisik')).trim() === '') throw new Error('Isi jumlah uang di laci.');
      const s = await shiftSummary(sh), fisik = Math.round(num(fd.get('fisik')));
      const done = Object.assign({}, sh, { status: 'closed', closeTs: Date.now(), closedBy: session.nama, ringkas: s, expected: s.expected, fisik, selisih: fisik - s.expected, ket: str(fd.get('ket')) });
      await commit([['shift', done]]);
      if (isOwner()) shiftViewModal(done);
      else openModal('<h3 class="ok-text">Shift ditutup</h3><p>Terima kasih, ' + esc(session.nama) + '. Uang di laci tercatat <b>' + rp(fisik) + '</b>. Hasil pengecekan akan dilihat owner.</p><div class="modal-actions"><button class="btn primary" data-act="close">Selesai</button></div>');
      renderMain();
    },
    async 'ci-note'(f, fd) { const c = cart[+fd.get('i')]; if (c) c.catatan = str(fd.get('catatan'), 60); closeModal(); refreshPos(); },
    async disc(f, fd) {
      const type = fd.get('type') === 'pct' ? 'pct' : 'rp', val = Math.max(0, num(fd.get('val')));
      if (type === 'pct' && val > 100) throw new Error('Diskon maksimal 100%.');
      const nd = { type, val: type === 'rp' ? Math.round(val) : val }, old = disc;
      disc = nd; const pct = calc().pct; disc = old;
      if (!isOwner() && pct > maxDisc() + 0.01) {
        const pin = String(fd.get('pin') || '');
        if (!pin) throw new Error('Diskon ' + Math.round(pct) + '% melebihi batas kasir (' + maxDisc() + '%). Masukkan PIN owner.');
        const o = await checkOwnerPin(pin);
        nd.approvedBy = o.nama; nd.approvedPct = pct;
      }
      disc = nd; closeModal(); refreshPos();
    },
    async 'ob-save'(f, fd) {
      const nama = str(fd.get('nama'), 40); if (!nama) throw new Error('Isi nama pelanggan / nomor meja.');
      const b = await obSaveCurrent(nama); closeModal(); refreshPos(); toast('Open bill "' + b.nama + '" tersimpan. Buka lagi lewat tombol Open bill.', 'ok');
    },
    async 'ob-del'(f, fd) {
      const b = obList().find(x => x.id === fd.get('id')); if (!b) throw new Error('Open bill tidak ditemukan.');
      const alasan = str(fd.get('alasan'), 80); if (!alasan) throw new Error('Isi alasan.');
      const by = isOwner() ? session : await checkOwnerPin(String(fd.get('pin')));
      const log = ((S.meta.obLog && S.meta.obLog.list) || []).slice(0, 99);
      log.unshift({ ts: Date.now(), nama: b.nama, total: obTotal(b), items: (b.cart || []).map(c => c.qty + '× ' + c.nama).join(', ').slice(0, 300), alasan, kasir: session.nama, owner: by.nama });
      await commit([obMeta(obList().filter(x => x.id !== b.id)), ['meta', { id: 'obLog', list: log }]]);
      if (obId === b.id) { cart = []; disc = { type: 'rp', val: 0 }; orderName = ''; member = null; useVoucher = false; obId = null; }
      closeModal(); refreshPos(); toast('Open bill dihapus (tercatat).', 'ok');
    },
    async pay(f, fd) {
      const metode = ['Tunai', 'QRIS', 'Transfer'].indexOf(fd.get('metode')) >= 0 ? fd.get('metode') : 'Tunai';
      const bayar = Math.round(num(fd.get('bayar'))), t = calc();
      if (metode === 'Tunai' && bayar < t.total) throw new Error('Uang diterima kurang.');
      $('#pay-ok').disabled = true;
      const trx = await checkout(metode, bayar);
      refreshPos(); receiptModal(trx, true);
    },
    async void(f, fd) {
      const t = await getOne('trx', fd.get('id')); if (!t || t.status !== 'ok') throw new Error('Transaksi tidak ditemukan / sudah dibatalkan.');
      const alasan = str(fd.get('alasan')); if (!alasan) throw new Error('Isi alasan pembatalan.');
      const owner = await checkOwnerPin(String(fd.get('pin')));
      const now = Date.now(), ops = [['trx', Object.assign({}, t, { status: 'void', voidTs: now, voidBy: owner.nama, voidReason: alasan })]];
      const pm = pelById(t.memberId);
      if (pm) ops.push(['pelanggan', Object.assign({}, pm, { cups: Math.max(0, num(pm.cups) - num(t.cupMember)), vUsed: Math.max(0, num(pm.vUsed) - (t.vPakai ? 1 : 0)), visits: Math.max(0, num(pm.visits) - 1) })]);
      (await byKey('mutasi', 'ref', t.id)).filter(m => m.jenis === 'jual').forEach(m => {
        const b = bahanById(m.bahanId); if (!b) return;
        ops.push(['bahan', Object.assign({}, b, { stok: r3(b.stok - m.qty) })]);
        ops.push(['mutasi', { id: uid(), ts: now, bahanId: b.id, jenis: 'void', qty: -m.qty, nilai: -m.nilai, ref: 'void:' + t.id, ket: 'Batal ' + t.no, userNama: owner.nama }]);
      });
      await commit(ops); closeModal(); renderMain(); toast('Transaksi ' + t.no + ' dibatalkan, stok dikembalikan.', 'ok');
    },
    async 'kas-save'(f, fd) {
      const jenis = fd.get('jenis') === 'masuk' ? 'masuk' : 'keluar', jumlah = Math.round(num(fd.get('jumlah')));
      if (jumlah <= 0) throw new Error('Jumlah harus lebih dari 0.');
      const sh = openShift(); if (!sh && !isOwner()) throw new Error('Buka shift dulu.');
      const cats = jenis === 'masuk' ? KAS_MASUK : KAS_KELUAR, kat = cats.indexOf(fd.get('kategori')) >= 0 ? fd.get('kategori') : cats[cats.length - 1];
      const w = isOwner() ? kasTs(String(fd.get('tgl') || '')) : { ts: Date.now(), now: true };
      await commit([['kas', { id: uid(), ts: w.ts, jenis, kategori: kat, jumlah, metode: fd.get('metode') === 'Tunai' ? 'Tunai' : 'Non-tunai', ket: str(fd.get('ket')), userId: session.id, userNama: session.nama, shiftId: sh && w.now ? sh.id : undefined, status: 'ok' }]]);
      closeModal(); renderMain(); toast('Kas tersimpan', 'ok');
    },
    async 'titip-bayar'(f, fd) {
      requireOwner();
      const r = (await titipHutang()).find(x => x.b.id === fd.get('id')); if (!r) throw new Error('Barang titipan tidak ditemukan.');
      const jumlah = Math.round(num(fd.get('jumlah'))); if (jumlah <= 0) throw new Error('Isi jumlah yang dibayar.');
      if (jumlah > r.sisa) throw new Error('Jumlah melebihi sisa yang harus dibayar (' + rp(r.sisa) + ').');
      const w = kasTs(String(fd.get('tgl') || '')), sh = openShift();
      await commit([['kas', { id: uid(), ts: w.ts, jenis: 'keluar', kategori: 'Bayar Penitip', jumlah, metode: fd.get('metode') === 'Tunai' ? 'Tunai' : 'Non-tunai', ket: 'Bayar titipan ' + r.b.nama + (r.b.penitip ? ' · ' + r.b.penitip : '') + ' (laku ' + fq(r.laku) + ' pcs)', titipBahanId: r.b.id, userId: session.id, userNama: session.nama, shiftId: sh && w.now ? sh.id : undefined, status: 'ok' }]]);
      closeModal(); renderMain(); toast('Pembayaran ke penitip tercatat', 'ok');
    },
    async 'utang-bayar'(f, fd) {
      requireOwner();
      const m = await getOne('mutasi', fd.get('id')); if (!m || m.lunas || m.status === 'batal') throw new Error('Sudah lunas / tidak ditemukan.');
      const b = bahanById(m.bahanId) || { nama: '-', satuan: '' }, jumlah = Math.max(0, Math.round(num(fd.get('jumlah')))), sisa = Math.max(0, num(m.utang) - num(m.dibayar));
      if (jumlah > sisa) throw new Error('Jumlah melebihi sisa yang belum dibayar (' + rp(sisa) + ').');
      const lunas = !!fd.get('lunas') || jumlah >= sisa;
      if (!jumlah && !lunas) throw new Error('Isi jumlah yang dibayar.');
      const w = kasTs(String(fd.get('tgl') || '')), sh = openShift(), ops = [];
      if (jumlah > 0) ops.push(['kas', { id: uid(), ts: w.ts, jenis: 'keluar', kategori: b.titipan ? 'Bayar Penitip' : 'Belanja Bahan', jumlah, metode: fd.get('metode') === 'Tunai' ? 'Tunai' : 'Non-tunai', ket: 'Bayar ' + b.nama + ' ' + fq(m.qty) + ' ' + b.satuan + (b.penitip ? ' · ' + b.penitip : '') + ' (masuk ' + new Date(m.ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) + ')', utangRef: m.id, userId: session.id, userNama: session.nama, shiftId: sh && w.now ? sh.id : undefined, status: 'ok' }]);
      ops.push(['mutasi', Object.assign({}, m, { dibayar: num(m.dibayar) + jumlah, lunas, lunasTs: lunas ? Date.now() : undefined })]);
      await commit(ops); closeModal(); renderMain(); toast(lunas ? 'Lunas tercatat' : 'Pembayaran sebagian tercatat', 'ok');
    },
    async 'kas-kat'(f, fd) {
      requireOwner();
      const k = await getOne('kas', fd.get('id')); if (!k || k.status === 'batal' || isPindah(k)) throw new Error('Catatan tidak ditemukan.');
      const cats = k.jenis === 'masuk' ? KAS_MASUK : KAS_KELUAR, kat = String(fd.get('kategori'));
      if (cats.indexOf(kat) < 0) throw new Error('Kategori tidak valid.');
      if (kat !== k.kategori) await commit([['kas', Object.assign({}, k, { kategori: kat, katLama: k.katLama || k.kategori, katUbahBy: session.nama, katUbahTs: Date.now() })]]);
      closeModal(); renderMain(); toast('Kategori diubah', 'ok');
    },
    async 'kas-pindah'(f, fd) {
      requireOwner();
      const jumlah = Math.round(num(fd.get('jumlah'))); if (jumlah <= 0) throw new Error('Jumlah harus lebih dari 0.');
      const w = kasTs(String(fd.get('tgl') || '')), sh = openShift(), t2b = fd.get('arah') !== 'b2t', a = uid(), b = uid();
      const ket = str(fd.get('ket')) || (t2b ? 'Setor tunai ke ' + bankNama() : 'Tarik tunai dari ' + bankNama());
      const base = { ts: w.ts, kategori: PINDAH, jumlah, ket, userId: session.id, userNama: session.nama, shiftId: sh && w.now ? sh.id : undefined, status: 'ok' };
      await commit([['kas', Object.assign({ id: a, pair: b, jenis: 'keluar', metode: t2b ? 'Tunai' : 'Non-tunai' }, base)], ['kas', Object.assign({ id: b, pair: a, jenis: 'masuk', metode: t2b ? 'Non-tunai' : 'Tunai' }, base)]]);
      closeModal(); renderMain(); toast('Pindah dana tersimpan', 'ok');
    },
    async 'kas-batal'(f, fd) {
      requireOwner();
      const k = await getOne('kas', fd.get('id')), alasan = str(fd.get('alasan'));
      if (!k || k.status === 'batal') throw new Error('Catatan tidak ditemukan.');
      if (!alasan) throw new Error('Isi alasan.');
      const ops = [['kas', Object.assign({}, k, { status: 'batal', batalTs: Date.now(), batalBy: session.nama, batalReason: alasan })]];
      let stokMsg = '';
      if (fd.get('stokJuga')) {
        const sm = await stokMasukOfKas(k), sb = sm && bahanById(sm.bahanId);
        if (sm && sb) {
          if (num(sm.dibayar) > 0) throw new Error('Stok masuk ini punya pembayaran lain. Batalkan pembayarannya dulu.');
          const r = batalStokOps(sm, sb, 'Kas dibatalkan: ' + alasan, Date.now()); r.ops.forEach(o => ops.push(o));
          stokMsg = ' Stok ' + sb.nama + ' sekarang ' + fq(r.newStok) + ' ' + sb.satuan + '.';
        }
      }
      if (k.utangRef) { const m = await getOne('mutasi', k.utangRef); if (m) ops.push(['mutasi', Object.assign({}, m, { dibayar: Math.max(0, num(m.dibayar) - num(k.jumlah)), lunas: false })]); }
      const pr = k.pair ? await getOne('kas', k.pair) : null; // pindah dana: kedua sisi ikut batal
      if (pr && pr.status !== 'batal') ops.push(['kas', Object.assign({}, pr, { status: 'batal', batalTs: Date.now(), batalBy: session.nama, batalReason: alasan })]);
      await commit(ops);
      closeModal(); renderMain(); toast('Catatan kas dibatalkan (jejak tetap tersimpan).' + stokMsg, 'ok');
    },
    async 'bahan-save'(f, fd) {
      requireOwner();
      const id = fd.get('id'), old = bahanById(id), nama = str(fd.get('nama'), 50), satuan = str(fd.get('satuan'), 15);
      if (!nama || !satuan) throw new Error('Nama dan satuan wajib diisi.');
      if (S.bahan.some(b => b.nama.toLowerCase() === nama.toLowerCase() && b.id !== id)) throw new Error('Nama bahan sudah ada.');
      const now = Date.now(), rec = Object.assign({}, old || { id: uid(), stok: Math.max(0, num(fd.get('stok'))), ts: now }, { nama, satuan, min: Math.max(0, num(fd.get('min'))), harga: Math.max(0, num(fd.get('harga'))), noStok: !fd.get('lacak') });
      const ops = [['bahan', rec]];
      if (!old && rec.stok > 0) ops.push(['mutasi', { id: uid(), ts: now, bahanId: rec.id, jenis: 'awal', qty: rec.stok, nilai: Math.round(rec.stok * rec.harga), ref: 'awal', ket: 'Stok awal', userNama: session.nama }]);
      await commit(ops); closeModal(); renderMain(); toast('Bahan disimpan', 'ok');
    },
    async 'stok-in'(f, fd) {
      requireOwner();
      const b = bahanById(fd.get('bahanId')); if (!b) throw new Error('Pilih bahan.');
      const qty = num(fd.get('qty')), bayar = ['sekarang', 'nanti', 'tidak'].indexOf(fd.get('bayar')) >= 0 ? fd.get('bayar') : (fd.get('catatKas') ? 'sekarang' : 'tidak');
      if (qty <= 0) throw new Error('Jumlah masuk harus lebih dari 0.');
      let total = Math.max(0, Math.round(num(fd.get('total'))));
      const setor = b.titipan ? Math.max(0, Math.round(num(fd.get('setor')) || num(b.harga))) : 0;
      if (b.titipan) { if (!setor) throw new Error('Isi harga setor per pcs.'); total = Math.round(qty * setor); }
      if (bayar === 'nanti' && !total) throw new Error('Isi total harga supaya bisa dicatat sebagai belum dibayar.');
      // Bahan biasa: harga per satuan dirata-rata dengan stok lama. Barang titipan: pakai harga setor terbaru (tidak dirata-rata).
      const lama = Math.max(0, num(b.stok)), harga = b.titipan ? setor : total > 0 ? (lama * num(b.harga) + total) / (lama + qty) : num(b.harga);
      const now = Date.now(), ket = str(fd.get('ket'), 80), sh = openShift(), kasId = bayar === 'sekarang' && total > 0 ? uid() : undefined;
      const ops = [['bahan', Object.assign({}, b, { stok: r3(b.stok + qty), harga: Math.round(harga * 100) / 100 })],
        ['mutasi', Object.assign({ id: uid(), ts: now, bahanId: b.id, jenis: 'masuk', qty: r3(qty), nilai: total, prevHarga: num(b.harga), kasId, ref: 'masuk', ket: ket || (b.titipan ? 'Titipan' + (b.penitip ? ' dari ' + b.penitip : '') : 'Pembelian'), userNama: session.nama }, bayar === 'nanti' ? (b.titipan ? { titipNanti: true } : { utang: total, dibayar: 0, lunas: false }) : {})]];
      if (kasId) ops.push(['kas', { id: kasId, ts: now, jenis: 'keluar', kategori: b.titipan ? 'Bayar Penitip' : 'Belanja Bahan', titipBahanId: b.titipan ? b.id : undefined, jumlah: total, metode: fd.get('metode') === 'Tunai' ? 'Tunai' : 'Non-tunai', ket: b.nama + ' ' + fq(qty) + ' ' + b.satuan + (ket ? ' · ' + ket : ''), userId: session.id, userNama: session.nama, shiftId: sh ? sh.id : undefined, status: 'ok' }]);
      await commit(ops); closeModal(); renderMain(); toast('Stok ' + b.nama + ' bertambah ' + fq(qty) + ' ' + b.satuan + (bayar === 'nanti' ? (b.titipan ? ' · dibayar nanti sesuai yang laku' : ' · ' + rp(total) + ' masuk daftar Belum dibayar') : ''), 'ok');
    },
    async 'stok-out'(f, fd) {
      requireOwner();
      const b = bahanById(fd.get('bahanId')); if (!b) throw new Error('Bahan tidak ditemukan.');
      const qty = r3(num(fd.get('qty'))), jenis = ['retur', 'rusak', 'pakai'].indexOf(fd.get('alasan')) >= 0 ? fd.get('alasan') : 'rusak';
      if (qty <= 0) throw new Error('Jumlah keluar harus lebih dari 0.');
      if (qty > num(b.stok) + 1e-9) throw new Error('Jumlah keluar (' + fq(qty) + ') melebihi stok sekarang (' + fq(b.stok) + '). Kalau stok di aplikasi salah, pakai Stok opname.');
      const now = Date.now(), LBL = { retur: 'Retur', rusak: 'Rusak/terbuang', pakai: 'Dipakai sendiri' }, ket = str(fd.get('ket'), 80), nilai = Math.round(qty * num(b.harga));
      const ops = [['bahan', Object.assign({}, b, { stok: r3(b.stok - qty) })],
        ['mutasi', { id: uid(), ts: now, bahanId: b.id, jenis, qty: -qty, nilai: -nilai, ref: 'keluar', ket: LBL[jenis] + (ket ? ': ' + ket : ''), userNama: session.nama }]];
      if (fd.get('refund') && nilai > 0) { const sh = openShift(); ops.push(['kas', { id: uid(), ts: now, jenis: 'masuk', kategori: 'Lainnya', jumlah: nilai, metode: 'Non-tunai', ket: 'Uang kembali retur ' + b.nama + ' ' + fq(qty) + ' ' + b.satuan, userId: session.id, userNama: session.nama, shiftId: sh ? sh.id : undefined, status: 'ok' }]); }
      await commit(ops); closeModal(); renderMain();
      toast('Stok ' + b.nama + ' berkurang ' + fq(qty) + ' ' + b.satuan + ' (' + LBL[jenis] + ').', 'ok');
    },
    async 'mutasi-batal'(f, fd) {
      requireOwner();
      const m = await getOne('mutasi', fd.get('id')), alasan = str(fd.get('alasan'));
      if (!m || (m.jenis !== 'masuk' && m.jenis !== 'awal' && !(m.jenis === 'import' && num(m.qty) > 0)) || m.status === 'batal') throw new Error('Catatan stok masuk tidak ditemukan / sudah dibatalkan.');
      if (!alasan) throw new Error('Isi alasan pembatalan.');
      if (num(m.dibayar) > 0) throw new Error('Stok masuk ini sudah dibayar sebagian (' + rp(m.dibayar) + '). Batalkan dulu catatan pembayarannya di halaman Kas.');
      const b = bahanById(m.bahanId); if (!b) throw new Error('Bahan sudah dihapus.');
      const now = Date.now(), r = batalStokOps(m, b, alasan, now), newStok = r.newStok, ops = r.ops;
      // batalkan juga catatan kas belanjanya
      let k = m.kasId ? await getOne('kas', m.kasId) : null;
      if (!k && num(m.nilai) > 0 && m.jenis === 'masuk') k = (await idbAll('kas', 'ts', IDBKeyRange.only(m.ts))).find(x => (x.kategori === 'Belanja Bahan' || x.kategori === 'Bayar Penitip') && num(x.jumlah) === num(m.nilai));
      if (k && k.status !== 'batal') ops.push(['kas', Object.assign({}, k, { status: 'batal', batalTs: now, batalBy: session.nama, batalReason: 'Stok masuk dibatalkan: ' + alasan })]);
      await commit(ops); renderMain(); await mutasiModal(b.id);
      toast('Stok masuk dibatalkan. Stok ' + b.nama + ' sekarang ' + fq(newStok) + ' ' + b.satuan + '.', 'ok');
    },
    async 'member-new'(f, fd) {
      const nama = str(fd.get('nama'), 40), hp = String(fd.get('hp') || '').replace(/\D/g, '').slice(0, 15);
      if (!nama) throw new Error('Nama pelanggan wajib diisi.');
      const dup = S.pelanggan.find(p => p.nama.toLowerCase() === nama.toLowerCase() && (!hp || !p.hp || p.hp === hp));
      let p = dup;
      if (!dup) { p = { id: uid(), nama, hp, cups: 0, vUsed: 0, visits: 0, ts: Date.now(), lastTs: null, dibuatOleh: session.nama }; await commit([['pelanggan', p]]); }
      member = p.id; useVoucher = vAvail(p) > 0; closeModal();
      if (page === 'kasir') refreshPos(); else { renderMain(); saveDraft(); }
      toast(dup ? 'Nama sudah terdaftar, memakai data pelanggan yang ada.' : 'Pelanggan ' + nama + ' ditambahkan.', dup ? '' : 'ok');
    },
    async 'member-edit'(f, fd) {
      requireOwner(); const p = pelById(fd.get('id')); if (!p) throw new Error('Pelanggan tidak ditemukan.');
      const nama = str(fd.get('nama'), 40), hp = String(fd.get('hp') || '').replace(/\D/g, '').slice(0, 15);
      if (!nama) throw new Error('Nama wajib diisi.');
      if (S.pelanggan.some(x => x.id !== p.id && x.nama.toLowerCase() === nama.toLowerCase() && (x.hp || '') === hp)) throw new Error('Pelanggan dengan nama & no. HP ini sudah ada.');
      await commit([['pelanggan', Object.assign({}, p, { nama, hp })]]); closeModal(); renderMain(); toast('Data pelanggan disimpan.', 'ok');
    },
    async opname(f, fd) {
      requireOwner();
      const now = Date.now(), ket = str(fd.get('ket'), 80) || 'Stok opname', ops = [];
      S.bahan.filter(b => !b.noStok).forEach(b => {
        const raw = fd.get('f_' + b.id); if (raw === null || String(raw).trim() === '') return;
        const fisik = Math.max(0, num(raw)), sel = r3(fisik - b.stok); if (sel === 0) return;
        ops.push(['bahan', Object.assign({}, b, { stok: r3(fisik) })]);
        ops.push(['mutasi', { id: uid(), ts: now, bahanId: b.id, jenis: 'opname', qty: sel, nilai: Math.round(sel * num(b.harga)), ref: 'opname', ket, userNama: session.nama }]);
      });
      if (!ops.length) { closeModal(); toast('Tidak ada perubahan stok.'); return; }
      await commit(ops); closeModal(); renderMain(); toast('Opname tersimpan: ' + ops.length / 2 + ' bahan disesuaikan.', 'ok');
    },
    async 'menu-save'(f, fd) {
      requireOwner();
      const nama = str(fd.get('nama'), 60), harga = Math.round(num(fd.get('harga')));
      if (!nama) throw new Error('Nama menu wajib diisi.');
      if (harga <= 0) throw new Error('Harga jual harus lebih dari 0.');
      const id = fd.get('id') || uid(), old = S.menu.find(m => m.id === id);
      const urut = Math.round(num(fd.get('urut'))) || (old && old.urut) || (S.menu.reduce((x, m) => Math.max(x, num(m.urut)), 0) + 1);
      const ops = [], now = Date.now();
      let resep = [], extra = { barangJadi: false, bahanId: undefined };
      if (fd.get('bj')) {
        // barang jadi/titipan: bahan "pcs" dibuat/diperbarui otomatis, resep = 1 pcs
        const modal = Math.max(0, num(fd.get('bjModal'))), min = Math.max(0, num(fd.get('bjMin'))), penitip = str(fd.get('bjPenitip'), 40);
        let b = old && old.barangJadi ? bahanById(old.bahanId) : null;
        if (b) b = Object.assign({}, b, { nama: b.nama === old.nama ? uniqBahanName(nama, b.id) : b.nama, harga: modal, min, penitip, titipan: true, noStok: false });
        else {
          const stok = Math.max(0, Math.round(num(fd.get('bjStok'))));
          b = { id: uid(), nama: uniqBahanName(nama), satuan: 'pcs', stok, min, harga: modal, penitip, titipan: true, noStok: false, ts: now };
          if (stok > 0) ops.push(['mutasi', { id: uid(), ts: now, bahanId: b.id, jenis: 'awal', qty: stok, nilai: Math.round(stok * modal), ref: 'awal', ket: 'Stok awal' + (penitip ? ' dari ' + penitip : ''), userNama: session.nama }]);
        }
        ops.push(['bahan', b]); resep = [{ bahanId: b.id, qty: 1 }]; extra = { barangJadi: true, bahanId: b.id };
      } else {
        const rb = fd.getAll('rb'), rq = fd.getAll('rq');
        rb.forEach((bid, i) => { const qn = num(rq[i]); if (!bid || qn <= 0 || !bahanById(bid)) return; const ex = resep.find(r => r.bahanId === bid); if (ex) ex.qty = r3(ex.qty + qn); else resep.push({ bahanId: bid, qty: r3(qn) }); });
      }
      ops.push(['menu', Object.assign({}, old || { ts: now }, { id, nama, urut, kategori: str(fd.get('kategori'), 30) || 'Lainnya', harga, aktif: !!fd.get('aktif'), resep }, extra)]);
      await commit(ops);
      closeModal(); renderMain(); toast('Menu disimpan', 'ok');
    },
    async profil(f, fd) {
      requireOwner();
      const usaha = str(fd.get('usaha'), 50); if (!usaha) throw new Error('Nama usaha wajib diisi.');
      const md = Math.min(100, Math.max(0, Math.round(num(fd.get('maxDiskon')))));
      await commit([['meta', Object.assign({}, cfg(), { id: 'config', usaha, alamat: str(fd.get('alamat'), 80), telp: str(fd.get('telp'), 20), footer: str(fd.get('footer'), 80), bank: str(fd.get('bank'), 40), saldo: saldoFrom(fd), maxDiskon: md, printer: !!fd.get('printer'),
        member: { aktif: !!fd.get('memAktif'), target: Math.min(50, Math.max(1, Math.round(num(fd.get('memTarget')) || 5))), pct: Math.min(100, Math.max(1, Math.round(num(fd.get('memPct')) || 50))),
          cupKats: fd.get('memKatSet') ? fd.getAll('memKat').map(k => str(k, 30)).filter(k => catOrder().indexOf(k) >= 0) : memberCfg().cupKats } })]]);
      renderMain(); toast('Setelan disimpan', 'ok');
    },
    async 'user-save'(f, fd) {
      requireOwner();
      const pin = String(fd.get('pin')); checkNewPin(pin, String(fd.get('pin2')));
      const old = S.users.find(u => u.id === fd.get('id'));
      for (const u of S.users) { if (u.id !== (old && old.id) && await hashPin(pin, u.salt) === u.pinHash) throw new Error('PIN ini sudah dipakai pengguna lain. Pilih PIN berbeda.'); }
      const salt = newSalt(), pinHash = await hashPin(pin, salt);
      let rec;
      if (old) rec = Object.assign({}, old, { salt, pinHash });
      else {
        const nama = str(fd.get('nama'), 40); if (!nama) throw new Error('Nama wajib diisi.');
        rec = { id: uid(), nama, role: fd.get('role') === 'owner' ? 'owner' : 'kasir', salt, pinHash, aktif: true, ts: Date.now() };
      }
      await commit([['users', rec]]); closeModal(); renderMain(); toast('Pengguna disimpan', 'ok');
    },
    async backup(f, fd) {
      requireOwner();
      const pass = String(fd.get('pass'));
      if (pass.length < 8) throw new Error('Kata sandi minimal 8 karakter.');
      if (pass !== String(fd.get('pass2'))) throw new Error('Ulangan kata sandi tidak sama.');
      toast('Menyiapkan backup…');
      const now = Date.now(), d = new Date(now), data = await collectData();
      const file = Object.assign({ app: 'renjana-kasir', format: 'enc-v1', ts: now, appVer: APP_VER }, await encryptJson(data, pass));
      download('renjana-backup-' + dkey(now) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.json', new Blob([JSON.stringify(file)], { type: 'application/json' }));
      await commit([['meta', { id: 'backup', ts: now }]]);
      closeModal(); renderMain(); toast('Backup terkunci sudah diunduh. Simpan juga di tempat lain.', 'ok');
    },
    async import() {
      requireOwner(); if (!imp) throw new Error('Pilih file dulu.');
      const plan = planImport(); if (!plan.ops.length) throw new Error('Tidak ada data yang bisa diimport.');
      await commit(plan.ops);
      const b = plan.sum.reduce((a, s) => a + s.baru, 0), u = plan.sum.reduce((a, s) => a + s.ubah, 0);
      imp = null; closeModal(); renderMain(); toast('Import selesai: ' + b + ' data baru, ' + u + ' diperbarui.', 'ok');
    },
    async restore(f, fd) {
      requireOwner();
      if (!pendingRestore) throw new Error('File backup belum dipilih.');
      await checkOwnerPin(String(fd.get('pin')));
      const data = await decryptJson(pendingRestore, String(fd.get('pass')));
      if (!validBackup(data)) throw new Error('Isi backup tidak valid.');
      await doRestore(data); pendingRestore = null;
      await loadAll(); cart = []; disc = { type: 'rp', val: 0 }; orderName = '';
      closeModal(); session = null; loginUser = null; render();
      toast('Data berhasil dipulihkan (' + data.trx.length + ' transaksi). Silakan masuk lagi.', 'ok');
    },
  };

  /* ---------- input ---------- */
  const INPUT = {
    'pos-search'(el) { search = el.value; const g = $('#menu-grid'); if (g) g.innerHTML = gridHTML(); },
    'order-name'(el) { orderName = el.value; saveDraft(); },
    'member-search'(el) { const l = $('#member-list'); if (l) l.innerHTML = memberListHTML(el.value); const f = $('form[data-form="member-new"]'); if (f && /^[^\d]/.test(el.value)) f.nama.value = el.value; },
    'mem-page-search'(el) { memSearch = el.value; const tb = $('#mem-tbody'); if (tb) tb.innerHTML = memRows(); },
    'pay-amt'() { updatePay(); },
    'sc-fisik'(el) { const e = $('#sc-exp'), s = $('#sc-sel'); if (!e || !s) return; const d = num(el.value) - num(e.dataset.v); s.textContent = el.value === '' ? '-' : (d === 0 ? 'Pas ✓' : rp(d)); s.className = d < 0 ? 'red-text' : 'ok-text'; },
  };
  const CHANGE = {
    'pay-method'() { updatePay(); },
    voucher(el) { useVoucher = el.checked; refreshPos(); },
    'trx-date'(el) { trxDate = el.value || todayKey(); renderMain(); },
    'kas-from'(el) { kasFrom = el.value || kasFrom; renderMain(); },
    'kas-to'(el) { kasTo = el.value || kasTo; renderMain(); },
    'r-from'(el) { rFrom = el.value || rFrom; renderMain(); },
    'r-to'(el) { rTo = el.value || rTo; renderMain(); },
    'rr-unit'() { updateHppPrev(); },
    'stokin-bahan'(el) {
      const b = bahanById(el.value), f = el.form, t = !!(b && b.titipan);
      const r = f.querySelector('input[name=bayar][value="' + (t ? 'nanti' : 'sekarang') + '"]'); if (r) r.checked = true;
      const h = f.querySelector('#stokin-tit'); if (h) h.hidden = !t;
      f.querySelector('#stokin-total').hidden = t; f.querySelector('#stokin-setor').hidden = !t;
      if (t) f.querySelector('[name=setor]').value = Math.round(num(b.harga)) || '';
    },
    'bj-toggle'(el) { const on = el.checked; $('#bj-box').hidden = !on; $('#resep-box').hidden = on; updateHppPrev(); },
    'imp-type'(el) { if (!imp) return; imp.sheets[+el.dataset.i].type = el.value; importPreview(); },
    'import-file'(el) {
      const file = el.files && el.files[0]; el.value = ''; if (!file) return;
      const name = file.name.toLowerCase();
      if (/\.xls$/.test(name)) { toast('File .xls (Excel lama) belum didukung. Buka di Excel lalu "Simpan Sebagai" .xlsx.', 'err'); return; }
      if (!/\.(xlsx|csv)$/.test(name)) { toast('Pilih file .xlsx atau .csv.', 'err'); return; }
      if (file.size > 10 * 1024 * 1024) { toast('File terlalu besar (maks 10 MB).', 'err'); return; }
      const rd = new FileReader();
      rd.onload = async () => {
        try {
          const sheets = /\.csv$/.test(name) ? [{ name: 'CSV', rows: parseCsv(new TextDecoder().decode(rd.result)) }] : await readXlsx(rd.result);
          sheets.forEach(s => { s.type = autoType(s.rows); });
          const kasIds = new Set((await idbAll('kas')).map(k => k.id).filter(x => x.indexOf('imp') === 0));
          imp = { file: file.name, sheets, kasIds }; importPreview();
        } catch (e) { toast(e.message || 'Gagal membaca file.', 'err'); }
      };
      rd.readAsArrayBuffer(file);
    },
    'restore-file'(el) {
      const file = el.files && el.files[0]; el.value = ''; if (!file) return;
      if (file.size > 200 * 1024 * 1024) { toast('File terlalu besar.', 'err'); return; }
      const rd = new FileReader();
      rd.onload = () => {
        let o; try { o = JSON.parse(rd.result); } catch (e) { toast('File bukan backup yang valid.', 'err'); return; }
        if (!o || o.app !== 'renjana-kasir' || o.format !== 'enc-v1' || !o.kdf || typeof o.ct !== 'string' || typeof o.iv !== 'string') { toast('File bukan backup Renjana Kasir yang valid.', 'err'); return; }
        pendingRestore = o;
        openModal('<form data-form="restore" autocomplete="off"><h3>Pulihkan Data?</h3><p>Backup tanggal <b>' + esc(fdt(num(o.ts))) + '</b>.</p>' +
          '<p class="err-text">Semua data di tablet ini sekarang akan DIGANTI dengan isi backup. Sebaiknya Download Backup dulu sebelum melanjutkan.</p>' +
          '<label class="lbl">Kata sandi backup</label><input class="inp" name="pass" type="password" required autofocus autocomplete="current-password">' +
          '<label class="lbl">PIN owner (tablet ini)</label><input class="inp" name="pin" type="password" inputmode="numeric" maxlength="6" required>' +
          '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn danger">Ganti & Pulihkan</button></div></form>');
      };
      rd.readAsText(file);
    },
  };

  /* ---------- event ---------- */
  function bindEvents() {
    document.addEventListener('click', async e => {
      const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
      const fn = ACT[el.dataset.act]; if (!fn) return;
      e.preventDefault();
      try { await fn(el, e); } catch (err) { toast(err.message || String(err), 'err'); }
    });
    document.addEventListener('submit', async e => {
      const f = e.target.closest('form[data-form]'); if (!f) return;
      e.preventDefault();
      const fn = FORM[f.dataset.form]; if (!fn || busy) return;
      busy = true;
      const btns = $$('button', f); btns.forEach(b => { b.dataset.was = b.disabled ? '1' : ''; b.disabled = true; });
      try { await fn(f, new FormData(f)); }
      catch (err) { toast(err.message || String(err), 'err'); }
      finally { busy = false; if (document.body.contains(f)) btns.forEach(b => { b.disabled = b.dataset.was === '1'; }); if (f.dataset.form === 'pay') updatePay(); }
    });
    document.addEventListener('input', e => {
      const el = e.target.closest('[data-input]'); if (el && INPUT[el.dataset.input]) INPUT[el.dataset.input](el);
      if (e.target.closest('form[data-form="menu-save"]')) updateHppPrev();
    });
    document.addEventListener('change', e => { const el = e.target.closest('[data-change]'); if (el && CHANGE[el.dataset.change]) CHANGE[el.dataset.change](el); });
    document.addEventListener('keydown', e => {
      if (!session && loginUser && !busy) {
        if (/^\d$/.test(e.key) && pinBuf.length < 6) { pinBuf += e.key; if (pinBuf.length === 6) doLogin(); else render(); }
        else if (e.key === 'Backspace') { pinBuf = pinBuf.slice(0, -1); render(); }
      }
      if (e.key === 'Escape' && !$('#modal').hidden) closeModal();
    });
    ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, resetIdle, { passive: true }));
    $('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && !$('#modal form')) closeModal(); });
  }

  /* ---------- PANTAU DARI HP: sinkron terenkripsi lewat Cloudflare ----------
   * Tablet = data utama. Tiap 5 menit tablet:
   *   1) mengambil & menjalankan "permintaan perubahan" dari HP (dicek dulu agar tidak bentrok),
   *   2) mengirim data yang berubah (dipotong per hari) ke server.
   * HP = cermin data tablet. Perubahan di HP dikirim sebagai permintaan, dijalankan oleh tablet.
   * Semua isi dikunci (AES-GCM 256) dengan kunci dari kata sandi pemantauan; server tidak bisa membacanya.
   */
  const SYNC_DB = 'renjana-sync', SYNC_EVERY = 5 * 60 * 1000;
  const REMOTE_STORES = ['bahan', 'menu', 'kas', 'mutasi', 'pelanggan', 'trx'];
  const STORE_LBL = { bahan: 'Stok bahan', menu: 'Menu', kas: 'Kas', mutasi: 'Riwayat stok', pelanggan: 'Pelanggan', trx: 'Transaksi' };
  let SY = null, syncBusy = false, syncTimer = null, syncErr = '', hpState = { loading: false, err: '' };
  const enc8 = s => new TextEncoder().encode(s);
  const hexOf = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
  function isHp() { return !!(SY && SY.mode === 'hp'); }
  function isSyncTablet() { return !!(SY && SY.mode === 'tablet'); }

  function syncDb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(SYNC_DB, 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv', { keyPath: 'id' }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function syGet(id) { const d = await syncDb(); return new Promise((res, rej) => { const g = d.transaction('kv').objectStore('kv').get(id); g.onsuccess = () => { res(g.result); d.close(); }; g.onerror = () => rej(g.error); }); }
  async function sySet(o) { const d = await syncDb(); return new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(o); t.oncomplete = () => { res(); d.close(); }; t.onerror = () => rej(t.error); }); }
  async function syClear() { const d = await syncDb(); return new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').clear(); t.oncomplete = () => { res(); d.close(); }; t.onerror = () => rej(t.error); }); }

  // Alamat server: https://<nama>.workers.dev (localhost hanya untuk pengujian)
  function cleanSyncUrl(u) {
    u = String(u || '').trim().replace(/\/+$/, '');
    let x; try { x = new URL(u); } catch (e) { throw new Error('Alamat server tidak valid. Contoh: https://renjana-sync.namaanda.workers.dev'); }
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /^(localhost|127\.0\.0\.1)$/.test(x.hostname);
    if (!local && (x.protocol !== 'https:' || !/\.workers\.dev$/.test(x.hostname))) throw new Error('Alamat server harus https dan berakhiran .workers.dev');
    if (x.pathname !== '/' && x.pathname !== '') throw new Error('Cukup alamat utamanya saja, tanpa /… di belakang.');
    return x.origin;
  }
  // Kunci enkripsi + token dari kata sandi (PBKDF2 310.000x). Kata sandi tidak pernah disimpan.
  async function deriveSync(pass, url) {
    const base = await crypto.subtle.importKey('raw', enc8(pass), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc8('renjana-sync-v1|' + new URL(url).host), iterations: 310000 }, base, 512));
    const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
    const token = hexOf(bits.slice(32));
    bits.fill(0);
    return { key, token, allow: hexOf(await crypto.subtle.digest('SHA-256', enc8(token))) };
  }
  async function gz(u8, dir) {
    const S2 = dir ? window.CompressionStream : window.DecompressionStream; if (!S2) return null;
    return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new S2('gzip'))).arrayBuffer());
  }
  // Format: [1 byte: 1=gzip 0=polos][12 byte IV][isi terenkripsi]. Nama potongan ikut dikunci (AAD) supaya tidak bisa ditukar.
  async function seal(obj, name) {
    const raw = enc8(JSON.stringify(obj)), z = await gz(raw, true), body = z || raw, iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc8(name) }, SY.key, body));
    const out = new Uint8Array(13 + ct.length); out[0] = z ? 1 : 0; out.set(iv, 1); out.set(ct, 13); return out;
  }
  async function unseal(buf, name) {
    const u = new Uint8Array(buf); if (u.length < 30) throw new Error('Data rusak');
    let pt;
    try { pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(1, 13), additionalData: enc8(name) }, SY.key, u.slice(13))); }
    catch (e) { throw new Error('Data tidak bisa dibuka — kata sandi pemantauan berbeda dengan tablet.'); }
    if (u[0] === 1) { const z = await gz(pt, false); if (!z) throw new Error('Browser ini belum mendukung data terkompresi. Perbarui iOS / Chrome.'); pt = z; }
    return JSON.parse(new TextDecoder().decode(pt));
  }
  async function api(method, path, body) {
    if (!navigator.onLine) throw new Error('Perangkat sedang offline.');
    let r;
    try { r = await fetch(SY.url + path, { method, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', headers: Object.assign({ Authorization: 'Bearer ' + SY.token }, body ? { 'Content-Type': 'application/octet-stream' } : {}), body }); }
    catch (e) { throw new Error('Server sinkron tidak bisa dihubungi. Cek internet / alamat server.'); }
    if (r.status === 401) throw new Error('Ditolak server: kode izin di Cloudflare belum dipasang, atau kata sandi pemantauan berbeda.');
    if (r.status === 503) throw new Error('Server belum selesai diatur (KV / ALLOWED_HASH).');
    if (r.status === 429) throw new Error('Antrean perubahan penuh. Nyalakan internet tablet dulu.');
    if (!r.ok && r.status !== 404) throw new Error('Server sinkron error (' + r.status + ').');
    return r;
  }
  function stable(v) {
    if (Array.isArray(v)) return '[' + v.map(x => stable(x === undefined ? null : x)).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  async function hashOf(v) { return hexOf(await crypto.subtle.digest('SHA-256', enc8(stable(v)))); }
  function dayName(ts) { return 'd' + dkey(ts).replace(/-/g, ''); }

  /* --- TABLET --- */
  async function applyRemoteOp(op) {
    if (!op || typeof op.id !== 'string' || !Array.isArray(op.ops) || !op.ops.length || op.ops.length > 300) throw new Error('Format permintaan tidak valid.');
    const u = S.users.find(x => x.id === op.userId);
    if (!u || u.role !== 'owner' || u.aktif === false) throw new Error('Pengirim bukan owner yang aktif.');
    const ops = [];
    for (const it of op.ops) {
      const [s, o, del, bh] = it || [];
      if (REMOTE_STORES.indexOf(s) < 0) throw new Error('Jenis data "' + s + '" tidak boleh diubah dari HP.');
      if (!o || typeof o !== 'object' || typeof o.id !== 'string' || !o.id || o.id.length > 80) throw new Error('Data tidak valid.');
      const cur = await getOne(s, o.id);
      if (bh == null) {
        if (cur) throw new Error('Data sudah ada di tablet.');
        if (s === 'trx' || del) throw new Error('Transaksi baru hanya bisa dibuat di tablet kasir.');
      } else {
        if (!cur) throw new Error('Data yang diubah tidak ada di tablet.');
        if (await hashOf(cur) !== bh) throw new Error('Data ini sudah berubah di tablet (mis. ada penjualan) sejak HP terakhir diperbarui. Tekan Perbarui di HP lalu ulangi.');
      }
      ops.push([s, sanitize(o, ''), !!del]);
    }
    await commitLocal(ops);
  }
  async function buildChunks() {
    const meta = {}; Object.keys(S.meta).forEach(k => { if (!/^lock|^draft$/.test(k)) meta[k] = S.meta[k]; });
    const out = { master: { meta, users: S.users, bahan: S.bahan, menu: S.menu, shift: S.shift, pelanggan: S.pelanggan } };
    for (const s of ['trx', 'kas', 'mutasi']) {
      (await idbAll(s)).forEach(r => { const n = dayName(num(r.ts)); (out[n] = out[n] || { trx: [], kas: [], mutasi: [] })[s].push(r); });
    }
    return out;
  }
  async function tabletSync(manual) {
    if (!isSyncTablet() || syncBusy) return;
    if (!navigator.onLine) { syncErr = 'Tablet offline — akan dikirim saat internet tersambung.'; return; }
    syncBusy = true;
    try {
      // 1) jalankan permintaan dari HP
      const st = (await syGet('state')) || { id: 'state', hashes: {}, log: [], lastIndex: 0 };
      const list = await (await api('GET', '/ops')).json();
      let applied = 0;
      for (const it of (Array.isArray(list) ? list : []).slice(0, 100)) {
        if (!it || typeof it.id !== 'string' || !/^[a-zA-Z0-9-]{8,64}$/.test(it.id)) continue;
        if (st.log.some(l => l.id === it.id)) { await api('DELETE', '/ops/' + it.id); continue; }
        let op = null, res;
        try { op = await unseal(b64d(it.data), 'op:' + it.id); if (op.id !== it.id) throw new Error('ID tidak cocok.'); await applyRemoteOp(op); res = { ok: true, msg: 'Diterapkan' }; applied++; }
        catch (e) { res = { ok: false, msg: e.message || 'Gagal' }; }
        st.log.unshift({ id: it.id, ts: op ? num(op.ts) : 0, label: op ? str(op.label, 80) : 'Permintaan', by: op ? str(op.userNama, 40) : '', ok: res.ok, msg: res.msg, at: Date.now() });
        st.log = st.log.slice(0, 60);
        await sySet(st);
        await api('DELETE', '/ops/' + it.id);
      }
      if (applied) { toast(applied + ' perubahan dari HP diterapkan', 'ok'); if (session && !$('#modal form')) renderMain(); }
      // 2) kirim data yang berubah
      const ch = await buildChunks(), names = Object.keys(ch), idx = {};
      let sent = 0;
      for (const n of names) {
        const h = await hashOf(ch[n]); idx[n] = h;
        if (st.hashes[n] === h) continue;
        if (sent >= 120) continue; // sisanya dikirim di putaran berikutnya
        await api('PUT', '/c/' + n, await seal(ch[n], 'c:' + n)); st.hashes[n] = h; sent++;
        await sySet(st);
      }
      const done = names.every(n => st.hashes[n] === idx[n]);
      const sig = await hashOf({ idx, log: st.log.slice(0, 30) });
      if (done && (sig !== st.indexSig || Date.now() - num(st.lastIndex) > 30 * 60 * 1000 || manual)) {
        const index = { v: 1, app: APP_VER, usaha: cfg().usaha, ts: Date.now(), chunks: idx, log: st.log.slice(0, 30) };
        await api('PUT', '/c/index', await seal(index, 'c:index'));
        st.indexSig = sig; st.lastIndex = index.ts;
      }
      st.lastOk = Date.now(); await sySet(st);
      syncErr = '';
      if (manual) toast(sent ? 'Terkirim ' + sent + ' bagian data ke server.' : 'Data di server sudah terbaru.', 'ok');
    } catch (e) {
      syncErr = e.message || String(e);
      if (manual) throw e;
    } finally { syncBusy = false; if (page === 'setelan' && session && !$('#modal form')) renderMain(); }
  }

  /* --- HP --- */
  async function mirrorWrite(fn) {
    return new Promise((res, rej) => {
      const t = db.transaction(STORES, 'readwrite'); fn(t);
      t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Gagal menyimpan'));
    });
  }
  async function hpPull(manual) {
    if (!isHp() || hpState.loading) return;
    hpState.loading = true; hpState.err = '';
    if (!S.users.length) render();
    try {
      const r = await api('GET', '/c/index');
      if (r.status === 404) throw new Error('Tablet belum pernah mengirim data. Aktifkan "Pantau dari HP" di Setelan tablet dan pastikan tablet online.');
      const idx = await unseal(await r.arrayBuffer(), 'c:index');
      const st = (await syGet('state')) || { id: 'state', hashes: {}, pending: [] };
      const want = Object.keys(idx.chunks || {}).filter(n => /^(master|d\d{8})$/.test(n));
      const need = want.filter(n => st.hashes[n] !== idx.chunks[n]);
      for (const n of need) {
        const rr = await api('GET', '/c/' + n); if (rr.status === 404) continue;
        const data = await unseal(await rr.arrayBuffer(), 'c:' + n);
        if (n === 'master') {
          const keep = Object.values(S.meta).filter(m => /^lock|^draft$/.test(m.id));
          await mirrorWrite(t => {
            ['meta', 'users', 'bahan', 'menu', 'shift', 'pelanggan'].forEach(s => t.objectStore(s).clear());
            Object.values(data.meta || {}).forEach(m => { if (m && typeof m.id === 'string') t.objectStore('meta').put(m); });
            keep.forEach(m => t.objectStore('meta').put(m));
            ['users', 'bahan', 'menu', 'shift', 'pelanggan'].forEach(s => (data[s] || []).forEach(o => { if (o && typeof o.id === 'string') t.objectStore(s).put(o); }));
          });
        } else {
          const k = n.slice(1), a = new Date(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8)).getTime(), b = a + 864e5 - 1;
          const olds = {}; for (const s of ['trx', 'kas', 'mutasi']) olds[s] = await idbAll(s, 'ts', IDBKeyRange.bound(a, b));
          await mirrorWrite(t => ['trx', 'kas', 'mutasi'].forEach(s => {
            olds[s].forEach(o => t.objectStore(s).delete(o.id));
            (data[s] || []).forEach(o => { if (o && typeof o.id === 'string') t.objectStore(s).put(o); });
          }));
        }
        st.hashes[n] = idx.chunks[n]; await sySet(st);
      }
      const doneIds = new Set((idx.log || []).map(l => l.id));
      st.pending = (st.pending || []).filter(p => !doneIds.has(p.id) && Date.now() - p.ts < 30 * 864e5);
      st.index = { ts: idx.ts, log: idx.log || [], usaha: idx.usaha }; st.pulled = Date.now();
      await sySet(st); SY.state = st;
      await loadAll();
      if (manual) toast(need.length ? 'Data diperbarui dari tablet.' : 'Sudah data terbaru.', 'ok');
    } catch (e) { hpState.err = e.message || String(e); if (manual) toast(hpState.err, 'err'); }
    finally { hpState.loading = false; if (!session) render(); else if (!$('#modal form')) renderMain(); }
  }
  // Di HP: perubahan dikirim ke server sebagai permintaan, lalu juga dicatat di cermin HP (sementara).
  async function hpCommit(ops) {
    const remote = ops.filter(o => o[0] !== 'meta');
    if (remote.length) {
      if (!session || session.role !== 'owner') throw new Error('Hanya owner yang bisa mengubah data dari HP.');
      const items = [];
      for (const [s, o, del] of remote) {
        if (REMOTE_STORES.indexOf(s) < 0) throw new Error('Perubahan ini hanya bisa dilakukan di tablet kasir.');
        const base = await getOne(s, o.id);
        if (s === 'trx' && !base) throw new Error('Transaksi baru hanya bisa dibuat di tablet kasir.');
        items.push([s, o, !!del, base ? await hashOf(base) : null]);
      }
      const kinds = Array.from(new Set(remote.map(o => STORE_LBL[o[0]])));
      const k1 = remote.find(o => o[0] === 'kas'), label = kinds.join(' + ') + (k1 ? ': ' + str(k1[1].kategori, 30) + ' ' + rp(num(k1[1].jumlah)) : '');
      const op = { id: uid(), ts: Date.now(), userId: session.id, userNama: session.nama, label, ops: items };
      await api('POST', '/ops?id=' + encodeURIComponent(op.id), await seal(op, 'op:' + op.id));
      const st = (await syGet('state')) || { id: 'state', hashes: {}, pending: [] };
      (st.pending = st.pending || []).unshift({ id: op.id, ts: op.ts, label }); st.pending = st.pending.slice(0, 100);
      await sySet(st); SY.state = st;
    }
    await commitLocal(ops);
  }
  function hpBar() {
    const st = SY.state || {}, ix = st.index || {}, pend = st.pending || [];
    const rej = (ix.log || []).filter(l => !l.ok && Date.now() - num(l.at) < 3 * 864e5).slice(0, 3);
    const age = ix.ts ? Math.round((Date.now() - ix.ts) / 60000) : null;
    return '<div class="hp-bar"><div><b>Mode HP</b> · data tablet per ' + (ix.ts ? esc(fdt(ix.ts)) : '-') + (age != null && age > 15 ? ' <span class="badge red">' + (age > 120 ? Math.round(age / 60) + ' jam' : age + ' mnt') + ' lalu — tablet offline?</span>' : '') +
      (hpState.err ? '<br><small class="err-text">' + esc(hpState.err) + '</small>' : '') + '</div><button class="btn sm" data-act="hp-pull"' + (hpState.loading ? ' disabled' : '') + '>' + (hpState.loading ? 'Memperbarui…' : 'Perbarui') + '</button></div>' +
      (pend.length ? '<div class="hp-note">' + pend.length + ' perubahan menunggu diterima tablet: ' + pend.slice(0, 3).map(p => esc(p.label)).join(' · ') + (pend.length > 3 ? ' …' : '') + '</div>' : '') +
      rej.map(l => '<div class="hp-note err">Ditolak tablet: <b>' + esc(l.label) + '</b> — ' + esc(l.msg) + '</div>').join('');
  }
  function viewHpWait() {
    return '<div class="auth"><div class="auth-box"><img class="logo" src="icons/logo.png" alt=""><h1 class="wordmark">Mode HP</h1>' +
      (hpState.loading ? '<p class="muted center">Mengambil data dari tablet…</p>' : '<p class="err-text center">' + esc(hpState.err || 'Belum ada data.') + '</p><button class="btn primary block mt" data-act="hp-pull">Coba lagi</button>') +
      '<button class="btn block mt" data-act="hp-exit">Keluar dari mode HP</button><p class="muted center small mt">Developed by iartech · v' + APP_VER + '</p></div></div>';
  }
  function hpSetupModal() {
    openModal('<form data-form="hp-setup" autocomplete="off"><h3>Pakai HP ini untuk memantau tablet</h3>' +
      '<p class="muted small">Isi sama persis dengan yang dipasang di Setelan tablet → Pantau dari HP.</p>' +
      '<label class="lbl">Alamat server</label><input class="inp" name="url" required placeholder="https://renjana-sync.xxx.workers.dev" autocapitalize="off" autocorrect="off" spellcheck="false">' +
      '<label class="lbl">Kata sandi pemantauan</label><input class="inp" name="pass" type="password" required minlength="12" autocomplete="off">' +
      '<p class="muted small">Kata sandi tidak disimpan. Yang disimpan di HP hanya kunci yang tidak bisa dibaca ulang.</p>' +
      '<div class="modal-actions"><button type="button" class="btn" data-act="close">Batal</button><button class="btn primary">Hubungkan</button></div></form>');
  }
  function syncCard() {
    if (isHp()) return '';
    const st = SY && SY.stateT || {};
    if (!isSyncTablet()) {
      return '<div class="card padded"><h3>Pantau dari HP</h3><p class="muted">Kirim data tablet ke server Cloudflare Anda (terkunci dengan kata sandi) supaya bisa dicek dan diubah dari HP. Tablet tetap menjadi data utama.</p>' +
        '<form data-form="sync-setup" autocomplete="off"><label class="lbl">Alamat server (Cloudflare Worker)</label><input class="inp" name="url" required placeholder="https://renjana-sync.xxx.workers.dev" autocapitalize="off" spellcheck="false">' +
        '<div class="grid2"><div><label class="lbl">Kata sandi pemantauan (min. 12 karakter)</label><input class="inp" name="pass" type="password" required minlength="12" autocomplete="new-password"></div>' +
        '<div><label class="lbl">Ulangi kata sandi</label><input class="inp" name="pass2" type="password" required minlength="12" autocomplete="new-password"></div></div>' +
        '<p class="muted small">Kata sandi ini <b>berbeda</b> dari PIN. Simpan di Bitwarden / tempat aman. Kalau lupa, data di server tidak bisa dibuka — tinggal pasang ulang.</p>' +
        '<button class="btn primary mt">Aktifkan</button></form></div>';
    }
    return '<div class="card padded"><h3>Pantau dari HP</h3>' +
      '<p>Server: <b>' + esc(SY.url) + '</b></p>' +
      '<p>Terakhir terkirim: <b>' + (st.lastOk ? esc(fdt(st.lastOk)) : 'belum pernah') + '</b>' + (syncBusy ? ' <span class="muted">(sedang mengirim…)</span>' : '') + '</p>' +
      (syncErr ? '<p class="err-text">' + esc(syncErr) + '</p>' : '') +
      '<label class="lbl">Kode izin server (pasang di Cloudflare sebagai secret <b>ALLOWED_HASH</b>)</label><textarea class="inp code" readonly rows="2">' + esc(SY.allow) + '</textarea>' +
      ((st.log || []).length ? '<h4 class="mt">Perubahan dari HP</h4><table class="tbl compact"><tbody>' + st.log.slice(0, 8).map(l => '<tr><td>' + esc(fdt(l.at)) + '</td><td>' + esc(l.by) + '</td><td>' + esc(l.label) + '</td><td>' + (l.ok ? '<span class="badge green">Diterapkan</span>' : '<span class="badge red">Ditolak</span><br><small>' + esc(l.msg) + '</small>') + '</td></tr>').join('') + '</tbody></table>' : '') +
      '<div class="modal-actions"><button class="btn danger left" data-act="sync-off">Matikan</button><button class="btn primary" data-act="sync-now">Kirim sekarang</button></div></div>';
  }
  async function loadSync() {
    try { SY = (await syGet('cfg')) || null; } catch (e) { SY = null; }
    if (SY && (!SY.key || !SY.token || !SY.url)) SY = null;
    if (SY) { try { const st = await syGet('state'); if (isHp()) SY.state = st || {}; else SY.stateT = st || {}; } catch (e) { /* abaikan */ } }
  }
  function startSync() {
    if (syncTimer) clearInterval(syncTimer);
    if (isSyncTablet()) {
      const run = async () => { await tabletSync(false); try { SY.stateT = (await syGet('state')) || {}; } catch (e) { /* abaikan */ } };
      setTimeout(run, 8000); syncTimer = setInterval(run, SYNC_EVERY);
      window.addEventListener('online', () => setTimeout(run, 3000));
    } else if (isHp()) {
      hpPull(false); syncTimer = setInterval(() => { if (document.visibilityState === 'visible') hpPull(false); }, SYNC_EVERY);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - num(SY.state && SY.state.pulled) > 60000) hpPull(false); });
    }
  }
  function deleteDb(name) { return new Promise(res => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => res(); }); }

  Object.assign(ACT, {
    'hp-setup'() { hpSetupModal(); },
    async 'hp-pull'() { await hpPull(true); },
    async 'hp-exit'() {
      if (!confirm('Keluar dari mode HP? Salinan data di HP ini akan dihapus. Data di tablet tidak terpengaruh.')) return;
      if (db) db.close(); await syClear(); await deleteDb('renjana-pantau'); location.reload();
    },
    async 'sync-now'() { requireOwner(); toast('Mengirim…'); await tabletSync(true); SY.stateT = (await syGet('state')) || {}; renderMain(); },
    async 'sync-off'() {
      requireOwner();
      const wipe = confirm('Hapus juga semua data Renjana di server Cloudflare?\n\nOK = matikan & hapus data di server\nBatal = jangan matikan');
      if (!wipe) return;
      try { await api('DELETE', '/all'); } catch (e) { if (!confirm('Data di server gagal dihapus (' + e.message + '). Tetap matikan di tablet?')) return; }
      if (syncTimer) clearInterval(syncTimer);
      await syClear(); SY = null; syncErr = ''; renderMain(); toast('Pantau dari HP dimatikan.', 'ok');
    },
  });
  Object.assign(FORM, {
    async 'sync-setup'(f, fd) {
      requireOwner();
      const url = cleanSyncUrl(fd.get('url')), pass = String(fd.get('pass') || '');
      if (pass.length < 12) throw new Error('Kata sandi minimal 12 karakter.');
      if (pass !== String(fd.get('pass2') || '')) throw new Error('Kata sandi tidak sama.');
      if (/^(.)\1+$/.test(pass) || /^(0123456789|1234567890|qwertyuiop)/i.test(pass)) throw new Error('Kata sandi terlalu mudah ditebak.');
      toast('Menyiapkan kunci…');
      const d = await deriveSync(pass, url);
      await syClear();
      SY = { id: 'cfg', mode: 'tablet', url, key: d.key, token: d.token, allow: d.allow, at: Date.now() };
      await sySet(SY); SY.stateT = {}; syncErr = 'Belum terkirim. Pasang kode izin di Cloudflare, lalu tekan Kirim sekarang.';
      startSync(); renderMain(); toast('Aktif. Salin kode izin server ke Cloudflare.', 'ok');
    },
    async 'hp-setup'(f, fd) {
      const url = cleanSyncUrl(fd.get('url')), pass = String(fd.get('pass') || '');
      if (pass.length < 12) throw new Error('Kata sandi minimal 12 karakter.');
      toast('Menghubungkan…');
      const d = await deriveSync(pass, url), prev = SY;
      SY = { id: 'cfg', mode: 'hp', url, key: d.key, token: d.token, allow: d.allow, at: Date.now() };
      try {
        const r = await api('GET', '/c/index');
        if (r.status === 404) throw new Error('Server bisa dihubungi, tapi tablet belum pernah mengirim data. Tekan "Kirim sekarang" di Setelan tablet.');
        await unseal(await r.arrayBuffer(), 'c:index');
      } catch (e) { SY = prev; throw e; }
      await syClear(); await sySet(SY);
      closeModal(); toast('Terhubung. Mengambil data…', 'ok');
      setTimeout(() => location.reload(), 600);
    },
  });

  /* ---------- pembaruan aplikasi ---------- */
  let swReg = null;
  function showUpdateBanner() {
    if ($('#update-banner')) return;
    const d = document.createElement('div');
    d.id = 'update-banner'; d.className = 'update-banner'; d.setAttribute('role', 'status');
    d.innerHTML = '<span>Versi baru aplikasi sudah siap. Pesanan yang sedang diketik tetap aman.</span><button class="btn primary sm" data-act="reload-app">Muat ulang sekarang</button>';
    document.body.appendChild(d);
  }
  async function checkUpdate() {
    if (!swReg) throw new Error('Pembaruan hanya bisa dicek saat aplikasi dibuka dari alamat https.');
    if (!navigator.onLine) throw new Error('Tablet sedang offline. Sambungkan internet dulu untuk cek pembaruan.');
    toast('Memeriksa pembaruan…');
    await swReg.update();
    setTimeout(() => { if (!swReg.installing && !swReg.waiting && !$('#update-banner')) toast('Sudah versi terbaru (v' + APP_VER + ').', 'ok'); }, 2500);
  }

  async function init() {
    if (!window.indexedDB || !window.crypto || !crypto.subtle) {
      $('#app').innerHTML = '<p class="pad">Browser ini tidak mendukung penyimpanan aman. Buka aplikasi lewat Chrome versi terbaru (alamat https).</p>';
      return;
    }
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      let had = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) showUpdateBanner(); had = true; });
      navigator.serviceWorker.register('sw.js').then(reg => { swReg = reg; setInterval(() => { if (navigator.onLine) reg.update().catch(() => {}); }, 60 * 60 * 1000); }).catch(() => {});
    }
    await loadSync();
    if (isHp()) DB_NAME = 'renjana-pantau';
    try { db = await openDB(); await loadAll(); }
    catch (e) { $('#app').innerHTML = '<p class="pad">Gagal membuka database: ' + esc(e.message) + '</p>'; return; }
    const d = S.meta.draft;
    if (d && Array.isArray(d.cart)) {
      cart = d.cart.filter(c => c && typeof c.menuId === 'string').map(c => ({ menuId: c.menuId, nama: str(c.nama, 60), harga: Math.max(0, num(c.harga)), qty: Math.max(1, Math.round(num(c.qty))), catatan: str(c.catatan, 60) }));
      if (d.disc) disc = { type: d.disc.type === 'pct' ? 'pct' : 'rp', val: Math.max(0, num(d.disc.val)), approvedBy: d.disc.approvedBy ? str(d.disc.approvedBy, 40) : undefined, approvedPct: num(d.disc.approvedPct) };
      orderName = str(d.orderName, 40);
      member = pelById(d.member) ? d.member : null; useVoucher = !!(member && d.useVoucher);
      obId = d.obId && obList().some(b => b.id === d.obId) ? d.obId : null;
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    bindEvents(); render(); startSync();
  }
  init();
})();
