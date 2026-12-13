# Renjana Sync (Cloudflare Worker)

Server perantara agar data tablet kasir bisa dilihat & diubah dari HP.
Isi data dikunci (AES-GCM 256) di tablet/HP dengan **kata sandi pemantauan** — server hanya menyimpan data acak.

Pemasangan (lewat dashboard Cloudflare, tanpa install apa pun di laptop):
1. Storage & Databases → KV → Create → nama `renjana-sync`.
2. Workers & Pages → Create → Worker → nama `renjana-sync` → Deploy → Edit code → tempel isi `worker.js` → Deploy.
3. Worker → Settings → Bindings → Add → KV namespace → Variable name `SYNC` → pilih `renjana-sync`.
4. Worker → Settings → Variables and Secrets → Add → Type **Secret**, name `ALLOWED_HASH`, value = "Kode izin server" dari Setelan tablet.

Developed by iartech
