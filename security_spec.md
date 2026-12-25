# Spesifikasi Keamanan Firestore — Lapor tadz! (Yayasan Al Madinah)

## 1. Data Invariants
1. Dokumen `reports/{reportId}` dan `reports/{reportId}/lampiran/{lampiranId}` serta `reports/{reportId}/submissions/{submissionId}` hanya boleh dibaca oleh admin aktif dengan `email_verified == true`.
2. `admin_unit` hanya dapat membaca dan mengubah laporan/lampiran/log yang memiliki `unitId` sesuai dengan `unitId` pada profilnya di koleksi `admins`.
3. `admin_yayasan` (serta pemilik aplikasi `musaabdullah782@gmail.com`) dapat membaca dan mengelola semua unit, kategori, bagian tujuan, akun admin, dan seluruh laporan.
4. Pelapor tanpa login hanya dapat membuat (`create`) dokumen laporan baru dengan status wajib `'Baru'`, `persetujuanPrivasi == true`, `rating == 0`, `escalatedToYayasan == false`, dan timestamp server (`request.time`), serta tidak pernah dapat membaca (`read`/`list`), mengubah (`update`), atau menghapus (`delete`) dokumen laporan.
5. Setiap lampiran pada `reports/{reportId}/lampiran/{lampiranId}` wajib terikat pada parent `reports/{reportId}` yang ada (`exists()`), memiliki ukuran `sizeBytes <= 307200` (300 KB), dan format data URL gambar (`^data:image\\/(jpeg|webp|png);base64,`).
6. Pengguna non-admin tidak dapat membaca koleksi `admins` atau `departments` (melindungi email dan nomor WhatsApp).

## 2. "Dirty Dozen" Payloads (Harus Ditolak `PERMISSION_DENIED`)
1. **Unauthenticated Read on Report**: Pembacaan `get(/reports/rep_1)` atau `list(/reports)` tanpa login -> DITOLAK.
2. **Unauthenticated Read on Lampiran**: Pembacaan `get(/reports/rep_1/lampiran/att_1)` tanpa login -> DITOLAK.
3. **Cross-Unit Admin Read**: Admin unit `SD` mencoba membaca laporan milik unit `SMP` -> DITOLAK.
4. **Cross-Unit Admin Update**: Admin unit `SD` mencoba mengubah status laporan milik unit `TK` -> DITOLAK.
5. **Unlisted Google User**: Pengguna login Google dengan email terverifikasi namun tidak terdaftar aktif di `admins` mencoba membaca `reports` atau `admins` -> DITOLAK.
6. **Email Spoofing (`email_verified == false`)**: Token dengan email admin namun `email_verified == false` mencoba membaca/menulis -> DITOLAK.
7. **Shadow Update / Ghost Field**: Admin atau pelapor mengirim field tambahan tak dikenal (misal `isSuperUser: true`) pada `reports` -> DITOLAK oleh `keys().hasOnly(...)` / `affectedKeys().hasOnly(...)`.
8. **Create Report with Bypassed Status**: Pelapor membuat laporan dengan `status: "Selesai"` atau `escalatedToYayasan: true` -> DITOLAK.
9. **Oversized Photo Payload**: Unggahan ke `lampiran` dengan `sizeBytes: 500000` (> 300 KB) atau `dataUrl` bukan `data:image/...` -> DITOLAK.
10. **Self-Privilege Escalation**: Admin unit mencoba membuat/mengubah dokumen di `admins` untuk menjadikan dirinya `admin_yayasan` -> DITOLAK.
11. **Timestamp Tampering**: Pembuatan laporan dengan `createdAt` palsu yang bukan `request.time` -> DITOLAK.
12. **Immortal Field Mutation**: Pembaruan laporan yang mencoba mengubah `ticketCode`, `pinHash`, `unitId`, atau `createdAt` -> DITOLAK.
