# Spesifikasi Keamanan Firestore — Lapor tadz! (Yayasan Al Madinah)

## 1. Data Invariants
1. Dokumen `reports/{reportId}` dan `reports/{reportId}/lampiran/{lampiranId}` serta `reports/{reportId}/submissions/{submissionId}` hanya boleh dibaca oleh admin aktif dengan `email_verified == true`.
2. `admin_unit` hanya dapat membaca dan mengubah laporan/lampiran/log yang memiliki `unitId` sesuai dengan `unitId` pada profilnya di koleksi `admins`.
3. `admin_yayasan` (serta pemilik aplikasi `musaabdullah782@gmail.com`) dapat membaca dan mengelola semua unit, kategori, bagian tujuan, akun admin, dan seluruh laporan.
4. Pelapor tanpa login membuat laporan dalam satu kiriman (batch): `reports`, `statusPublik`, dan paling banyak tiga foto. Status wajib `'Baru'`. Setelah itu pelapor tidak bisa membaca, mengubah, atau menghapus dokumen laporan.
5. Akses tanpa login selalu memakai **kunci** SHA-256: `statusPublik/{kunci}` dari kode tiket + kode rahasia, `tindakLanjut/{kunci}` dari token tautan. Kedua koleksi hanya bisa dibuka satu per satu (`get`), tidak bisa didaftar (`list`). Kode rahasia dan token tidak pernah disimpan.
   - Isi `statusPublik` wajib sama dengan laporan induknya dan tidak memuat kronologi, nomor WhatsApp, atau catatan internal.
   - Balasan hanya diterima saat `Perlu info`, penilaian sekali saat `Selesai`, tindak lanjut selama tautan berlaku (7 hari).
6. Pengguna non-admin tidak dapat membaca koleksi `admins` atau `departments` (melindungi email dan nomor WhatsApp).

## 2. Pembuktian

Semua aturan di atas diuji di `uji/aturan.test.mjs`, dan alur lengkapnya di `uji/alur.mjs`. Keduanya berjalan otomatis lewat `.github/workflows/uji.yml` setiap ada perubahan kode.

## 3. Server

`server.ts` tidak menyimpan data dan tidak punya jalur admin. Semua hak akses diputuskan oleh `firestore.rules`, jadi aturan itu harus ikut dipasang setiap kali berubah.
