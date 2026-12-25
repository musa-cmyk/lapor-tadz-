// Uji firestore.rules: apa yang boleh dan tidak boleh dilakukan setiap pihak. Semua data karangan.
import { test, before, beforeEach, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { initializeTestEnvironment, assertFails as tolak, assertSucceeds as boleh } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch, deleteDoc } from 'firebase/firestore';

const sidik = (s) => createHash('sha256').update(s).digest('hex');
const PEMILIK = readFileSync('src/types.ts', 'utf8').match(/OWNER_ADMIN_EMAIL = '([^']+)'/)[1];
const HARI = 86400000;
let env;
const umum = () => env.unauthenticatedContext().firestore();
const akun = (email, verified = true) => env.authenticatedContext(email, { email, email_verified: verified }).firestore();
const paksa = (f) => env.withSecurityRulesDisabled((c) => f(c.firestore()));

const KUNCI = sidik('LT-SD-2612-ABCDE|K7M4-Q9XP');
const TOKEN = sidik('token-uji');
const laporan = (ubah = {}) => ({
  ticketCode: 'LT-SD-2612-ABCDE', kunciStatus: KUNCI, pelaporNama: 'Ibu Contoh', pelaporPeran: 'Wali Murid', unitId: 'SD',
  kelas: '3B', pelaporWa: '0800000000', persetujuanPrivasi: true, kategori: 'Saran & apresiasi', judul: 'Judul karangan',
  kronologi: 'Kronologi karangan yang rahasia', tanggalKejadian: '2026-12-20', status: 'Baru', prioritas: 'Normal',
  slaDeadlineMs: Date.now() + 3 * HARI, lampiranCount: 0, tanggapanPublik: [], catatanInternal: [],
  linimasa: [{ id: 'tl_1', waktuMs: Date.now(), status: 'Baru', judul: 'Laporan diterima', keterangan: '-', oleh: 'Sistem' }],
  escalatedToYayasan: false, escalationReason: '', forwardedDeptId: '', forwardedDeptName: '', followupTokenHash: '',
  followupExpiresAtMs: 0, rating: 0, ratingComment: '', ...ubah,
});
const salinan = (r, id = 'rep_1', ubah = {}) => {
  const s = { reportId: id, updatedAt: serverTimestamp() };
  for (const k of ['ticketCode', 'unitId', 'kelas', 'kategori', 'judul', 'tanggalKejadian', 'status', 'prioritas', 'slaDeadlineMs',
    'tanggapanPublik', 'linimasa', 'rating', 'ratingComment', 'forwardedDeptName']) s[k] = r[k];
  return { ...s, ...ubah };
};
const foto = (ubah = {}) => ({
  reportId: 'rep_1', unitId: 'SD', sumber: 'pelapor', kunci: KUNCI, namaFile: 'a.jpg', mimeType: 'image/jpeg', sizeBytes: 300000,
  dataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(400000), createdAt: serverTimestamp(), ...ubah,
});
const kiriman = (ubah = {}) => ({
  reportId: 'rep_1', jenis: 'balasan_pelapor', kunci: KUNCI, oleh: 'Pelapor', pesan: 'Balasan karangan', rating: 0,
  lampiranCount: 0, processed: false, createdAt: serverTimestamp(), ...ubah,
});
function kirimLaporan(db, r = laporan(), { status = salinan(r), jumlahFoto = 0, id = 'rep_1' } = {}) {
  const b = writeBatch(db);
  b.set(doc(db, 'reports', id), { ...r, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  if (status) b.set(doc(db, 'statusPublik', r.kunciStatus), status);
  for (let i = 1; i <= jumlahFoto; i++) b.set(doc(db, 'reports', id, 'lampiran', `foto_${i}`), foto());
  return b.commit();
}
const isi = (ubah = {}, id = 'rep_1') => paksa(async (db) => {
  const r = laporan(ubah);
  await setDoc(doc(db, 'reports', id), { ...r, createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
  await setDoc(doc(db, 'statusPublik', r.kunciStatus), { ...salinan(r, id), updatedAt: Timestamp.now() });
});
const tautan = (r, ubah = {}) => ({
  reportId: 'rep_1', ticketCode: r.ticketCode, unitId: r.unitId, kelas: r.kelas, kategori: r.kategori, judul: r.judul,
  kronologi: r.kronologi, tanggalKejadian: r.tanggalKejadian, pelaporNama: r.pelaporNama, pelaporPeran: r.pelaporPeran,
  pelaporWa: r.pelaporWa, status: 'Diteruskan', prioritas: r.prioritas, slaDeadlineMs: r.slaDeadlineMs, forwardedDeptName: 'Sarpras',
  berlakuSampai: Timestamp.fromMillis(r.followupExpiresAtMs), updatedAt: serverTimestamp(), ...ubah,
});

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'uji-aturan', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await paksa(async (db) => {
    for (const [email, unitId, aktif] of [['sd@contoh.id', 'SD', true], ['smp@contoh.id', 'SMP', true], ['mantan@contoh.id', 'SD', false]])
      await setDoc(doc(db, 'admins', email), { email, nama: 'Admin', peran: 'admin_unit', unitId, aktif, updatedAt: Timestamp.now() });
    await setDoc(doc(db, 'departments', 'd1'), { unitId: 'SD', nama: 'Sarpras', noWa: '0800000001', aktif: true, updatedAt: Timestamp.now() });
  });
});

test('pelapor mengirim laporan, tanpa dan dengan tiga foto', async () => {
  await boleh(kirimLaporan(umum()));
  await env.clearFirestore();
  await boleh(kirimLaporan(umum(), laporan({ lampiranCount: 3 }), { jumlahFoto: 3 }));
});
test('laporan ditolak bila salinan status tidak ada, berbeda, atau membawa isi rahasia', async () => {
  const r = laporan();
  await tolak(kirimLaporan(umum(), r, { status: null }));
  await tolak(kirimLaporan(umum(), r, { status: salinan(r, 'rep_1', { judul: 'Lain' }) }));
  await tolak(kirimLaporan(umum(), r, { status: salinan(r, 'rep_1', { kronologi: r.kronologi }) }));
});
test('laporan ditolak bila statusnya dipalsukan', async () => {
  for (const u of [{ status: 'Selesai' }, { rating: 5 }, { escalatedToYayasan: true }, { followupTokenHash: TOKEN }, { persetujuanPrivasi: false },
    { slaDeadlineMs: Date.now() + 60 * HARI }, { isSuperUser: true }]) await tolak(kirimLaporan(umum(), laporan(u)));
});
test('foto tidak bisa ditambah setelah laporan terkirim atau melebihi 300 KB', async () => {
  await isi();
  await tolak(setDoc(doc(umum(), 'reports/rep_1/lampiran/foto_2'), foto()));
  await env.clearFirestore();
  const db = umum(), r = laporan(), b = writeBatch(db);
  b.set(doc(db, 'reports/rep_1'), { ...r, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  b.set(doc(db, 'statusPublik', KUNCI), salinan(r));
  b.set(doc(db, 'reports/rep_1/lampiran/foto_1'), foto({ sizeBytes: 500000 }));
  await tolak(b.commit());
});
test('publik tidak bisa membaca laporan atau mendaftar apa pun', async () => {
  await isi({ followupTokenHash: TOKEN, followupExpiresAtMs: Date.now() + HARI });
  for (const db of [umum(), akun('orang.asing@contoh.id'), akun('mantan@contoh.id')]) {
    await tolak(getDoc(doc(db, 'reports/rep_1')));
    await tolak(getDocs(collection(db, 'reports/rep_1/lampiran')));
    await tolak(getDocs(collection(db, 'reports/rep_1/submissions')));
    for (const k of ['reports', 'statusPublik', 'tindakLanjut', 'admins', 'departments', 'auditLogs']) await tolak(getDocs(collection(db, k)));
  }
});
test('status hanya terbuka dengan kunci yang tepat', async () => {
  await isi();
  const s = await boleh(getDoc(doc(umum(), 'statusPublik', KUNCI)));
  if (s.data().kronologi || s.data().pelaporWa) throw new Error('isi rahasia terbawa');
  if ((await boleh(getDoc(doc(umum(), 'statusPublik', sidik('salah'))))).exists()) throw new Error('kunci salah terbuka');
  await tolak(updateDoc(doc(umum(), 'statusPublik', KUNCI), { status: 'Selesai' }));
  await tolak(deleteDoc(doc(umum(), 'statusPublik', KUNCI)));
});
test('akun bukan admin tidak bisa membuat tautan atau mengubah laporan', async () => {
  await isi();
  for (const db of [umum(), akun('orang.asing@contoh.id'), akun('mantan@contoh.id'), akun('smp@contoh.id'), akun(PEMILIK, false)]) {
    const r = laporan({ followupTokenHash: TOKEN, followupExpiresAtMs: Date.now() + HARI });
    await tolak(updateDoc(doc(db, 'reports/rep_1'), { status: 'Selesai', updatedAt: serverTimestamp() }));
    await tolak(setDoc(doc(db, 'tindakLanjut', TOKEN), tautan(r)));
  }
});
test('admin unit hanya menjangkau unitnya', async () => {
  await isi();
  await boleh(getDoc(doc(akun('sd@contoh.id'), 'reports/rep_1')));
  await boleh(getDocs(query(collection(akun('sd@contoh.id'), 'reports'), where('unitId', '==', 'SD'))));
  await tolak(getDocs(collection(akun('sd@contoh.id'), 'reports')));
  await tolak(getDoc(doc(akun('smp@contoh.id'), 'reports/rep_1')));
  await boleh(getDocs(collection(akun(PEMILIK), 'reports')));
  await tolak(updateDoc(doc(akun('sd@contoh.id'), 'admins/sd@contoh.id'), { peran: 'admin_yayasan', updatedAt: serverTimestamp() }));
});
test('admin memperbarui laporan bersama salinan statusnya; identitas laporan terkunci', async () => {
  await isi();
  const db = akun('sd@contoh.id');
  const r = (await getDoc(doc(db, 'reports/rep_1'))).data();
  const b = writeBatch(db);
  b.update(doc(db, 'reports/rep_1'), { status: 'Perlu info', updatedAt: serverTimestamp() });
  b.set(doc(db, 'statusPublik', KUNCI), salinan({ ...r, status: 'Perlu info' }));
  await boleh(b.commit());
  for (const u of [{ kunciStatus: sidik('x') }, { unitId: 'SMP' }, { ticketCode: 'LT-SD-2612-ZZZZZ' }, { pelaporNama: 'Lain' }])
    await tolak(updateDoc(doc(db, 'reports/rep_1'), { ...u, updatedAt: serverTimestamp() }));
});
test('tautan tindak lanjut: dibuat admin, terbuka selama berlaku, tertutup setelah lewat', async () => {
  await isi();
  const db = akun('sd@contoh.id');
  const r = { ...(await getDoc(doc(db, 'reports/rep_1'))).data(), status: 'Diteruskan', forwardedDeptId: 'd1', forwardedDeptName: 'Sarpras', followupTokenHash: TOKEN, followupExpiresAtMs: Date.now() + 7 * HARI };
  const b = writeBatch(db);
  b.update(doc(db, 'reports/rep_1'), { status: r.status, forwardedDeptId: 'd1', forwardedDeptName: 'Sarpras', followupTokenHash: TOKEN, followupExpiresAtMs: r.followupExpiresAtMs, updatedAt: serverTimestamp() });
  b.set(doc(db, 'statusPublik', KUNCI), salinan(r));
  b.set(doc(db, 'tindakLanjut', TOKEN), tautan(r));
  await boleh(b.commit());
  await boleh(getDoc(doc(umum(), 'tindakLanjut', TOKEN)));
  await paksa((d) => updateDoc(doc(d, 'tindakLanjut', TOKEN), { berlakuSampai: Timestamp.fromMillis(Date.now() - 1000) }));
  await tolak(getDoc(doc(umum(), 'tindakLanjut', TOKEN)));
});
test('balasan hanya dari pemegang kunci dan hanya saat status Perlu info', async () => {
  await isi();
  const kirim = (id, u) => setDoc(doc(umum(), 'reports/rep_1/submissions', id), kiriman(u));
  await tolak(kirim('balas_1'));
  await isi({ status: 'Perlu info' });
  await tolak(kirim('balas_1', { kunci: sidik('salah') }));
  await tolak(kirim('balas_1', { processed: true }));
  await boleh(kirim('balas_1'));
  await tolak(kirim('balas_2', { createdAt: Timestamp.fromMillis(Date.now() - HARI) }));
  const proses = (db) => updateDoc(doc(db, 'reports/rep_1/submissions/balas_1'), { processed: true });
  await tolak(proses(umum()));
  await tolak(proses(akun('smp@contoh.id')));
  await boleh(proses(akun('sd@contoh.id')));
  await tolak(updateDoc(doc(akun('sd@contoh.id'), 'reports/rep_1/submissions/balas_1'), { pesan: 'Diubah' }));
});
test('penilaian hanya sekali dan hanya setelah Selesai', async () => {
  const nilai = (id = 'penilaian', u = {}) => setDoc(doc(umum(), 'reports/rep_1/submissions', id), kiriman({ jenis: 'penilaian_pelapor', rating: 5, pesan: '', ...u }));
  await isi();
  await tolak(nilai());
  await isi({ status: 'Selesai' });
  await tolak(nilai('lain'));
  await tolak(nilai('penilaian', { rating: 0 }));
  await boleh(nilai());
  await tolak(nilai('penilaian', { rating: 1 }));
});
test('tindak lanjut dan foto bukti hanya lewat tautan yang berlaku', async () => {
  const kirim = (kunci) => {
    const db = umum(), b = writeBatch(db);
    b.set(doc(db, 'reports/rep_1/submissions/tl_1'), kiriman({ jenis: 'tindak_lanjut_bagian', kunci, oleh: 'Pak Contoh', lampiranCount: 3 }));
    for (let i = 1; i <= 3; i++) b.set(doc(db, `reports/rep_1/lampiran/tl_1_${i}`), foto({ sumber: 'tindak_lanjut', kunci }));
    return b.commit();
  };
  await isi();
  await tolak(kirim(TOKEN));
  await isi({ followupTokenHash: TOKEN, followupExpiresAtMs: Date.now() - 1000 });
  await tolak(kirim(TOKEN));
  await isi({ followupTokenHash: TOKEN, followupExpiresAtMs: Date.now() + HARI });
  await tolak(kirim(KUNCI));
  await boleh(kirim(TOKEN));
});
