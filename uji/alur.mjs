// Uji alur lengkap di browser sungguhan memakai emulator Firebase. Semua data karangan.
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const cfg = JSON.parse(readFileSync('firebase-applet-config.json', 'utf8'));
const PEMILIK = readFileSync('src/types.ts', 'utf8').match(/OWNER_ADMIN_EMAIL = '([^']+)'/)[1];
const SITUS = 'http://localhost:3000';
const DB = `http://127.0.0.1:8080/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents`;
const OUT = 'uji/hasil'; mkdirSync(OUT, { recursive: true });
const nilai = (v) => typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(nilai) } } : { stringValue: v };
async function isi(jalur, data) {
  const fields = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, nilai(v)]));
  const r = await fetch(`${DB}/${jalur}`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields }) });
  assert.equal(r.status, 200, await r.text());
}
let server;
async function nyalakan() {
  server = spawn('node', ['--import', 'tsx', 'server.ts'], { env: { ...process.env, NODE_ENV: 'production' }, stdio: 'inherit' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${SITUS}/api/waktu`)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  throw new Error('server tidak menyala');
}
const matikan = () => new Promise((r) => { server.once('exit', r); server.kill('SIGKILL'); });
const ok = (t) => console.log('LULUS', t);

await isi('admins/sd@contoh.id', { email: 'sd@contoh.id', nama: 'Admin Unit SD', peran: 'admin_unit', unitId: 'SD', aktif: true, updatedAt: new Date() });
await isi('admins/smp@contoh.id', { email: 'smp@contoh.id', nama: 'Admin Unit SMP', peran: 'admin_unit', unitId: 'SMP', aktif: true, updatedAt: new Date() });
await isi('departments/sarpras_sd', { unitId: 'SD', nama: 'Sarana Prasarana SD', noWa: '0800000001', aktif: true, updatedAt: new Date() });
// Aturan harus benar-benar berlaku di database ini, bukan hanya di uji terpisah.
assert.equal((await fetch(`${DB}/admins/sd@contoh.id`)).status, 403); ok('aturan akses aktif di database aplikasi');

await nyalakan();
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const masalah = [];
async function buka(jenis) {
  const ctx = await browser.newContext({ viewport: jenis === 'hp' ? { width: 390, height: 844 } : { width: 1280, height: 860 }, deviceScaleFactor: 2, locale: 'id-ID', timezoneId: 'Asia/Jakarta', isMobile: jenis === 'hp', hasTouch: jenis === 'hp' });
  const p = await ctx.newPage(); p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => masalah.push(String(e)));
  return p;
}
const foto = async (p, nama) => {
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
  const lebar = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(lebar <= 0, `${nama}: halaman melebar ${lebar}px`);
  await p.screenshot({ path: `${OUT}/${nama}.png` });
};
async function masuk(email) {
  const p = await buka('laptop');
  await p.goto(`${SITUS}/admin`); await p.getByText('Masuk dengan Google').waitFor();
  await p.evaluate((e) => window.masukUji(e), email);
  return p;
}
const segarkan = async (p) => { await p.getByRole('button', { name: 'Segarkan' }).click(); await p.waitForTimeout(2500); };

// Pelapor ---------------------------------------------------------------
const hp = await buka('hp');
await hp.goto(`${SITUS}/lapor?unit=SD`);
await hp.fill('#pelaporNama', 'Ibu Contoh Rahayu'); await hp.fill('#kelas', '3B'); await hp.fill('#pelaporWa', '080000000000');
assert.equal(await hp.inputValue('#unitId'), 'SD');
await foto(hp, 'lapor-1');
await hp.getByText('Lanjut ke Detail Laporan').click();
await hp.selectOption('#kategori', 'Sarana prasarana & kebersihan');
await hp.fill('#judul', 'Keran wudu di dekat kelas 3 bocor');
await hp.fill('#kronologi', 'Sejak hari Senin satu keran wudu tidak bisa ditutup rapat, sehingga lantainya licin saat anak-anak antre.');
await foto(hp, 'lapor-2');
await hp.getByText('Lanjut ke Lampiran').click();
const gambar = Buffer.from(await hp.evaluate(() => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1800; const x = c.getContext('2d'); for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${i % 360} 40% 60%)`; x.fillRect((i * 97) % 2400, (i * 61) % 1800, 80, 60); } return c.toDataURL('image/jpeg', 0.95).split(',')[1]; }), 'base64');
await hp.setInputFiles('#fotoInput', [1, 2, 3].map((n) => ({ name: `keran-${n}.jpg`, mimeType: 'image/jpeg', buffer: gambar })));
await hp.getByText('(3/3)').waitFor();
await hp.locator('input[type=checkbox]').check();
await hp.getByRole('button', { name: 'Kirim Laporan' }).click();
await hp.getByText('Laporan Berhasil Dikirim').waitFor();
await foto(hp, 'terkirim');
const teks = await hp.locator('main').innerText();
const tiket = teks.match(/LT-SD-\d{4}-[A-Z0-9]{5}/)[0], rahasia = teks.match(/\b[A-Z0-9]{4}-[A-Z0-9]{4}\b(?!-)/g).find((x) => !tiket.includes(x));
ok('laporan dengan tiga foto terkirim');

async function cek(p, k = rahasia) {
  await p.goto(`${SITUS}/status`); await p.fill('#ticketCode', tiket.toLowerCase()); await p.fill('#kodeRahasia', k.toLowerCase());
  await p.getByRole('button', { name: 'Periksa Status' }).click();
}
await cek(hp, 'AAAA-AAAA'); await hp.getByText('tidak cocok').waitFor(); ok('kode rahasia salah ditolak');
await cek(hp, rahasia.replace('-', '')); await hp.getByText('Linimasa Perkembangan').waitFor(); ok('kode benar membuka status, huruf kecil dan tanpa strip pun bisa');
await matikan(); await nyalakan();
await cek(hp); await hp.getByText('Linimasa Perkembangan').waitFor(); ok('status tetap ada setelah server mulai ulang');

// Bukan admin -------------------------------------------------------------
const asing = await masuk('orang.asing@contoh.id'); await asing.getByText('tidak terdaftar atau belum aktif').waitFor(); ok('akun Google biasa ditolak di panel admin');
const lain = await masuk('smp@contoh.id'); await lain.getByText('Daftar Laporan (0)').waitFor(); ok('admin SMP tidak melihat laporan SD');

// Admin unit --------------------------------------------------------------
const adm = await masuk('sd@contoh.id');
await adm.getByText('Keran wudu di dekat kelas 3 bocor').click();
await adm.locator('img[alt="keran-1.jpg"]').waitFor(); assert.equal(await adm.locator('img[alt^="keran-"]').count(), 3);
const dialog = adm.getByRole('dialog');
await dialog.locator('select').first().selectOption('Perlu info');
await dialog.getByPlaceholder('Tulis informasi perkembangan').fill('Mohon info, keran nomor berapa dari pintu masuk?');
await dialog.getByPlaceholder('Catatan koordinasi internal').fill('CATATAN-RAHASIA');
await dialog.getByText('Simpan Pembaruan').click(); await adm.getByText('Perubahan tersimpan').waitFor(); ok('admin menanggapi, pesan berhasil tampil');

await cek(hp); await hp.getByText('keran nomor berapa').first().waitFor();
assert.ok(!(await hp.locator('main').innerText()).includes('CATATAN-RAHASIA')); ok('pelapor melihat tanggapan tanpa catatan internal');
await hp.locator('textarea').fill('Nomor dua dari pintu masuk.'); await hp.getByText('Kirim Balasan').click(); await hp.getByText('Informasi tambahan terkirim').waitFor();

await adm.getByLabel('Tutup detail').click(); await segarkan(adm);
await adm.getByText('Keran wudu di dekat kelas 3 bocor').click(); await adm.getByText('Nomor dua dari pintu masuk.').first().waitFor();
await adm.waitForFunction(() => document.querySelector('[role=dialog] select').value === 'Diproses'); ok('balasan pelapor masuk ke laporan');

await adm.getByText('Eskalasi ke Yayasan').click(); await adm.getByPlaceholder('Membutuhkan persetujuan').fill('ALASAN-INTERNAL perlu anggaran'); await adm.getByText('Kirim Eskalasi').click(); await adm.getByText('berhasil dieskalasi').waitFor();
await adm.getByText('Teruskan ke Bagian Tujuan').click(); await adm.getByText('Buat Tautan & Teruskan').click();
const alamat = await adm.locator('.break-all').innerText(); assert.match(alamat, /tindak-lanjut\/[a-f0-9]{48}$/); ok('tautan tindak lanjut dibuat dan tetap tampil');

// Bagian tujuan -------------------------------------------------------------
const bag = await buka('hp'); await bag.goto(alamat); await bag.getByText('Catat Hasil Tindak Lanjut').waitFor(); await foto(bag, 'tindak-lanjut');
await bag.fill('#namaPetugas', 'Pak Contoh Budi'); await bag.fill('#tindakan', 'Karet keran sudah diganti dan lantai dikeringkan.');
await bag.setInputFiles('#buktiInput', { name: 'bukti.jpg', mimeType: 'image/jpeg', buffer: gambar }); await bag.getByText('(1/3)').waitFor();
await bag.getByRole('button', { name: 'Kirim Laporan Tindak Lanjut' }).click(); await bag.getByText('Berhasil Dicatat').waitFor(); ok('bagian tujuan mengirim tindakan dan foto tanpa login');
await bag.goto(alamat.slice(0, -4) + '0000'); await bag.getByText('Tautan Tidak Dapat Dibuka').waitFor(); ok('tautan yang salah ditolak');

await adm.reload(); await adm.getByText('Keran wudu di dekat kelas 3 bocor').click(); await adm.getByText('Karet keran sudah diganti').first().waitFor();
await adm.locator('img[alt="bukti.jpg"]').waitFor();
await adm.getByText('Teruskan ke Bagian Tujuan').click(); await adm.getByText('Buat Tautan & Teruskan').click(); await adm.locator('.break-all').waitFor();
await bag.goto(alamat); await bag.getByText('Tautan Tidak Dapat Dibuka').waitFor(); ok('tautan lama mati setelah diteruskan ulang');
await adm.locator('div.fixed').last().getByRole('button').first().click();
await dialog.locator('select').first().selectOption('Selesai'); await dialog.getByPlaceholder('Tulis informasi perkembangan').fill('Keran sudah diperbaiki. Terima kasih atas laporannya.');
await dialog.getByText('Simpan Pembaruan').click(); await adm.getByText('Perubahan tersimpan').waitFor();

// Penilaian -----------------------------------------------------------------
await cek(hp); await hp.getByText('Penilaian Layanan Penanganan').waitFor();
assert.ok(!(await hp.locator('main').innerText()).includes('ALASAN-INTERNAL')); ok('alasan eskalasi tidak terlihat pelapor');
await foto(hp, 'status');
await hp.getByRole('button', { name: 'Kirim Penilaian' }).click(); await hp.getByText('Penilaian Anda telah tersimpan').waitFor();
await cek(hp); await hp.getByRole('button', { name: 'Kirim Penilaian' }).click(); await hp.getByText('Permintaan ditolak').waitFor(); ok('penilaian kedua ditolak');
await adm.getByLabel('Tutup detail').click(); await segarkan(adm); await cek(hp); await hp.getByText('5/5').first().waitFor(); ok('nilai tampil setelah diproses');

// Pemilik + sisa versi awal --------------------------------------------------
for (const [i, judul, unit, status, pr] of [[1, 'Jadwal penjemputan saat hujan', 'TK', 'Baru', 'Tinggi'], [2, 'Terima kasih atas pendampingan tahfidz', 'MA', 'Selesai', 'Normal']])
  await isi(`reports/lama_${i}`, { ticketCode: `LT-${unit}-2612-000${i}`, pinHash: 'x'.repeat(40), pelaporNama: 'Contoh', pelaporPeran: 'Guru', unitId: unit, kelas: 'A', pelaporWa: '0800000000', persetujuanPrivasi: true, kategori: 'Saran & apresiasi', judul, kronologi: 'Data karangan versi awal', tanggalKejadian: '2026-12-10', status, prioritas: pr, slaDeadlineMs: Date.now() + 9e7, lampiranCount: 0, tanggapanPublik: [], catatanInternal: [], linimasa: [], escalatedToYayasan: false, escalationReason: '', forwardedDeptId: '', forwardedDeptName: '', followupTokenHash: '', followupExpiresAtMs: 0, rating: 0, ratingComment: '', createdAt: new Date(), updatedAt: new Date() });
await isi('departments/dept_sd_sarpras', { unitId: 'SD', nama: 'Contoh', noWa: '6281234567001', aktif: true, updatedAt: new Date() });
const pem = await masuk(PEMILIK); await pem.getByText('Daftar Laporan (3)').waitFor(); ok('dasbor terbuka walau ada laporan versi awal');
await pem.getByText('Pengaturan').first().click(); await pem.getByText('2 laporan').waitFor();
await pem.getByText('Hapus data versi awal').click(); await pem.getByText('Ya, hapus permanen').click(); await pem.getByText('Data versi awal sudah dihapus').waitFor();
await pem.getByText('2 laporan').waitFor({ state: 'detached' });
await pem.goto(`${SITUS}/admin`); await pem.getByText('Daftar Laporan (1)').waitFor(); ok('data versi awal terhapus, laporan baru tetap ada');

// Lonceng, Tentang, dan gambar dasbor ------------------------------------------
await hp.goto(SITUS); await hp.getByRole('button', { name: /belum dibaca/ }).click(); await hp.getByText('Kode Rahasia menggantikan PIN').waitFor(); await foto(hp, 'lonceng');
await hp.reload(); await hp.getByRole('button', { name: 'Pemberitahuan', exact: true }).waitFor(); ok('lonceng: tanda belum dibaca hilang setelah dibuka');
await hp.goto(`${SITUS}/tentang`); await hp.locator('main').getByText('Dibuat oleh musa-cmyk · Ruang Digital').waitFor(); await foto(hp, 'tentang'); await foto(hp, 'tentang');
for (const [unit, kelas, kat, judul, pr] of [['TK', 'TK B2', 'Antar-jemput & keamanan', 'Jadwal penjemputan saat hujan deras', 'Tinggi'], ['SMP', '8A', 'Kantin & katering', 'Usul menu buah di kantin SMP', 'Normal'], ['SD', '5A', 'Saran & apresiasi', 'Terima kasih atas pendampingan lomba', 'Normal']]) {
  const p = await buka('hp'); await p.goto(`${SITUS}/lapor?unit=${unit}`);
  await p.fill('#pelaporNama', 'Pelapor Contoh'); await p.fill('#kelas', kelas); await p.fill('#pelaporWa', '080000000000'); await p.getByText('Lanjut ke Detail Laporan').click();
  await p.selectOption('#kategori', kat); await p.fill('#judul', judul); await p.fill('#kronologi', 'Uraian karangan untuk contoh tampilan.'); await p.getByRole('button', { name: new RegExp(`^${pr}`) }).click();
  await p.getByText('Lanjut ke Lampiran').click(); await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Kirim Laporan' }).click(); await p.getByText('Laporan Berhasil Dikirim').waitFor(); await p.context().close();
}
await segarkan(pem); await pem.getByText('Daftar Laporan (4)').waitFor(); await foto(pem, 'dasbor');
await pem.getByText('Rekap & Grafik').first().click(); await pem.getByText('Rekap & Statistik').waitFor(); await foto(pem, 'rekap');

assert.deepEqual(masalah, []); ok('tidak ada kesalahan JavaScript');
await browser.close(); await matikan();
console.log('SEMUA LULUS'); process.exit(0);
