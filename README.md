# Renjana Coffee — Kasir Offline

Aplikasi kasir untuk tablet Android. Developed by iartech · v1.13.2

## Fitur
- **Kasir (POS)**: menu per kategori, cari menu, catatan pesanan, diskon Rp/% (kasir dibatasi, di atasnya wajib PIN owner), bayar Tunai/QRIS/Transfer, kembalian otomatis, pesanan tidak hilang walau aplikasi tertutup.
- **Struk online**: kirim ke WhatsApp pelanggan (nomor tidak disimpan) atau bagikan/simpan sebagai gambar. Tombol cetak bisa dinyalakan di Setelan saat printer sudah ada.
- **Shift**: buka shift dengan modal laci; tutup shift *buta* untuk kasir (kasir hanya isi uang fisik, selisih hanya dilihat owner).
- **Stok bahan**: stok terpotong otomatis sesuai resep, stok masuk (harga rata-rata), stok opname, riwayat mutasi, peringatan stok menipis.
- **Bahan tidak dilacak**: es batu, air, atau bahan yang belum dihitung tetap masuk HPP tanpa memotong stok/memicu peringatan.
- **Menu & resep**: harga jual, HPP per porsi, margin.
- **Kas**: kas masuk/keluar; catatan tidak bisa dihapus, hanya dibatalkan dengan alasan (jejak tetap ada). Kasir hanya melihat kas shift berjalan.
- **Import Excel (.xlsx / .csv)**: masukkan bahan/stok, menu & harga, dan resep sekaligus. Judul kolom dikenali otomatis, ada pratinjau sebelum masuk. Template: `templates/template-import-renjana.xlsx`.
- **Laporan**: penjualan, laba rugi perkiraan, menu terlaris, metode bayar, pengeluaran, riwayat shift, export CSV.
- **Keamanan**: login PIN 6 angka per pengguna (disimpan ter-hash PBKDF2), peran Owner/Kasir, pembatalan transaksi wajib PIN owner, kunci otomatis 15 menit, PIN salah 5x → dikunci sementara (per pengguna; terpisah dari PIN persetujuan owner; tahan terhadap jam tablet dimundurkan).
- **Backup terenkripsi** (AES-256, dikunci kata sandi) & pulihkan (wajib kata sandi + PIN owner).

## Penting
- Semua data tersimpan **di tablet itu saja** (IndexedDB). Tidak ada server, tidak ada internet.
- **Rutin Download Backup** (menu Setelan) dan simpan file-nya di tempat lain.
- Jangan "Hapus data situs/aplikasi" di Chrome — data kasir ikut terhapus.

## Isi folder
| File | Fungsi |
|---|---|
| index.html | Halaman utama |
| app.js | Seluruh logika aplikasi |
| style.css | Tampilan |
| sw.js | Membuat aplikasi bisa dibuka offline |
| manifest.webmanifest | Supaya bisa di-install ke layar utama Android |
| icons/ | Ikon aplikasi |

## Cara merilis update / perbaikan bug
1. Ubah kode, lalu naikkan **dua** nomor versi yang sama:
   - `app.js` → `const APP_VER = '1.4.2'`
   - `sw.js`  → `const CACHE = 'renjana-kasir-v1.4.2'`
2. Uji dulu di laptop (aplikasi contoh, bukan data asli kafe).
3. Upload semua file ke hosting yang **sama** (alamat jangan diganti — data tablet terikat ke alamat itu).
4. Di tablet (online): aplikasi cek otomatis tiap jam, atau Setelan → **Cek pembaruan** → muncul "Versi baru siap" → **Muat ulang sekarang**.
5. Data (transaksi, stok, pesanan yang belum dibayar) tidak tersentuh oleh update.

Kalau versi baru bermasalah: upload ulang file versi sebelumnya dengan nomor versi **lebih tinggi** (mis. 1.4.3), jangan menurunkan nomor.
