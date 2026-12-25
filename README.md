<p align="center"><img src="docs/gambar/banner.webp" alt="Lapor tadz!, dasbor admin di laptop dan status laporan di HP" width="100%"></p>

# Lapor tadz!

Wali murid dan guru mengirim laporan tanpa membuat akun, lalu memantau penanganannya dengan kode sendiri. Admin unit memeriksa, menanggapi, dan meneruskannya ke bagian yang menangani. Admin yayasan melihat semua unit, dari KB sampai MA.

Dibuat oleh musa-cmyk · Ruang Digital

## Cara melapor

| 1. Isi identitas | 2. Ceritakan kejadiannya | 3. Simpan kedua kode | 4. Cek status |
|---|---|---|---|
| <img src="docs/gambar/lapor-1.webp" alt="Formulir identitas pelapor" width="200"> | <img src="docs/gambar/lapor-2.webp" alt="Formulir isi laporan" width="200"> | <img src="docs/gambar/terkirim.webp" alt="Kode tiket dan kode rahasia setelah laporan terkirim" width="200"> | <img src="docs/gambar/status.webp" alt="Status dan tanggapan laporan" width="200"> |

Semua nama, nomor, dan laporan pada gambar adalah karangan.

## Untuk admin

<img src="docs/gambar/dasbor.webp" alt="Dasbor admin berisi ringkasan status dan daftar laporan" width="100%">

<img src="docs/gambar/rekap.webp" alt="Rekap laporan per bulan, unit, kategori, dan status" width="100%">

## Untuk bagian yang menangani

Bagian tujuan menerima tautan lewat WhatsApp yang berlaku 7 hari. Mereka mencatat tindakan dan mengirim foto bukti tanpa login.

<img src="docs/gambar/tindak-lanjut.webp" alt="Halaman tindak lanjut untuk bagian tujuan" width="240">

## Siapa bisa melihat apa

| Pihak | Yang bisa dilihat |
|---|---|
| Pelapor | Status dan tanggapan laporannya sendiri, dengan kode tiket dan kode rahasia |
| Bagian tujuan | Satu laporan yang diteruskan kepadanya, selama 7 hari |
| Admin unit | Semua laporan di unitnya |
| Admin yayasan | Semua laporan |

Aplikasi ini bukan saluran darurat. Bila keselamatan anak terancam, hubungi sekolah secara langsung.

<details>
<summary>Catatan teknis</summary>

- React, Express, dan Firebase (Firestore serta login Google). Semua hak akses diatur di `firestore.rules`; penjelasannya di `security_spec.md`.
- Setiap kali `firestore.rules` berubah, aturan itu harus dipasang lagi ke Firebase. Mengunggah kode ke GitHub saja tidak cukup.
- Menjalankan di komputer: `npm install --legacy-peer-deps`, lalu `npm run dev`.
- Pengujian berjalan otomatis di GitHub Actions dengan Firebase tiruan dan data karangan (folder `uji`).
- Setelah tampilan berubah, tulis `[gambar]` di pesan commit supaya gambar di halaman ini ikut diperbarui.
- Pengumuman di lonceng aplikasi ditulis di `meta/info.json`.

</details>
