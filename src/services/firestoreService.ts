import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
  where,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  OWNER_ADMIN_EMAIL,
  type AdminUser,
  type AuditLogItem,
  type CategoryItem,
  type DepartmentItem,
  type FollowupView,
  type LampiranItem,
  type PublicReportStatusView,
  type ReportRecord,
  type ReportSubmissionItem,
  type UnitItem,
} from '../types';
import {
  SEED_ADMINS,
  SEED_CATEGORIES,
  SEED_UNITS,
} from '../data/seedData';
import { OperationType, handleFirestoreError } from './firestoreErrors';
import type { CompressedImageResult } from '../utils/imageCompressor';
import { buatId, buatToken, hitungKunciStatus, sidik } from '../utils/kode';

const TUJUH_HARI_MS = 7 * 24 * 60 * 60 * 1000;

function toMillis(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val) {
    const s = (val as { seconds: number }).seconds;
    return s * 1000;
  }
  return Date.now();
}

export async function fetchActiveUnits(): Promise<UnitItem[]> {
  try {
    const q = query(collection(db, 'units'), where('aktif', '==', true), limit(30));
    const snap = await getDocs(q);
    if (snap.empty) return SEED_UNITS;
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UnitItem, 'id'>) }));
    return list.sort((a, b) => a.urutan - b.urutan);
  } catch (error) {
    // Jika belum ada izin atau data awal belum diseed, fallback aman ke daftar unit standar
    console.warn('Menggunakan daftar unit bawaan:', error);
    return SEED_UNITS;
  }
}

export async function fetchActiveCategories(): Promise<CategoryItem[]> {
  try {
    const q = query(collection(db, 'categories'), where('aktif', '==', true), limit(50));
    const snap = await getDocs(q);
    if (snap.empty) return SEED_CATEGORIES;
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryItem, 'id'>) }));
    return list.sort((a, b) => a.urutan - b.urutan);
  } catch (error) {
    console.warn('Menggunakan daftar kategori bawaan:', error);
    return SEED_CATEGORIES;
  }
}

export async function checkAdminAuthorization(email: string, displayName: string): Promise<AdminUser | null> {
  const normalized = email.trim().toLowerCase();
  const path = `admins/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'admins', normalized));
    if (snap.exists()) {
      const data = snap.data() as Omit<AdminUser, 'id'>;
      if (!data.aktif) return null;
      return { id: snap.id, ...data };
    }
    if (normalized === OWNER_ADMIN_EMAIL) {
      return {
        id: normalized,
        email: normalized,
        nama: displayName || 'Admin Yayasan Al Madinah',
        peran: 'admin_yayasan',
        unitId: '',
        aktif: true,
      };
    }
    return null;
  } catch (error) {
    if (normalized === OWNER_ADMIN_EMAIL) {
      return {
        id: normalized,
        email: normalized,
        nama: displayName || 'Admin Yayasan Al Madinah',
        peran: 'admin_yayasan',
        unitId: '',
        aktif: true,
      };
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/** Bagian laporan yang boleh dilihat pelapor. Aturan database menolak isi lain. */
function salinanStatus(r: Omit<ReportRecord, 'createdAt' | 'updatedAt'>): PublicReportStatusView {
  return {
    reportId: r.id,
    ticketCode: r.ticketCode,
    unitId: r.unitId,
    kelas: r.kelas,
    kategori: r.kategori,
    judul: r.judul,
    tanggalKejadian: r.tanggalKejadian,
    status: r.status,
    prioritas: r.prioritas,
    slaDeadlineMs: r.slaDeadlineMs,
    tanggapanPublik: r.tanggapanPublik,
    linimasa: r.linimasa,
    rating: r.rating,
    ratingComment: r.ratingComment,
    forwardedDeptName: r.forwardedDeptName,
  };
}

/** Laporan, salinan status, dan foto dikirim sekaligus: semuanya masuk atau tidak sama sekali. */
export async function createPublicReportInFirestore(
  report: Omit<ReportRecord, 'createdAt' | 'updatedAt'>,
  attachments: CompressedImageResult[],
): Promise<void> {
  const { id, createdAtMs: _c, updatedAtMs: _u, ...isi } = report;
  const batch = writeBatch(db);
  const ref = doc(db, 'reports', id);
  batch.set(ref, { ...isi, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  batch.set(doc(db, 'statusPublik', report.kunciStatus), { ...salinanStatus(report), updatedAt: serverTimestamp() });
  attachments.slice(0, 3).forEach((img, i) => {
    batch.set(doc(ref, 'lampiran', `foto_${i + 1}`), {
      reportId: id,
      unitId: report.unitId,
      sumber: 'pelapor',
      kunci: report.kunciStatus,
      namaFile: img.namaFile,
      mimeType: img.mimeType,
      sizeBytes: img.sizeBytes,
      dataUrl: img.dataUrl,
      createdAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${id}`);
  }
}

/** Mengembalikan null bila kode tiket atau kode rahasianya tidak cocok. */
export async function fetchPublicStatus(kodeTiket: string, kodeRahasia: string): Promise<PublicReportStatusView | null> {
  const kunci = await hitungKunciStatus(kodeTiket, kodeRahasia);
  try {
    const snap = await getDoc(doc(db, 'statusPublik', kunci));
    return snap.exists() ? (snap.data() as PublicReportStatusView) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'statusPublik');
  }
}

async function kirimTanpaLogin(
  reportId: string,
  id: string,
  isi: { jenis: ReportSubmissionItem['jenis']; kunci: string; oleh: string; pesan: string; rating: number },
  unitId = '',
  attachments: CompressedImageResult[] = [],
): Promise<void> {
  const batch = writeBatch(db);
  const induk = doc(db, 'reports', reportId);
  batch.set(doc(induk, 'submissions', id), {
    ...isi,
    reportId,
    lampiranCount: attachments.length,
    processed: false,
    createdAt: serverTimestamp(),
  });
  attachments.forEach((img, i) => {
    batch.set(doc(induk, 'lampiran', `${id}_${i + 1}`), {
      reportId,
      unitId,
      sumber: 'tindak_lanjut',
      kunci: isi.kunci,
      namaFile: img.namaFile,
      mimeType: img.mimeType,
      sizeBytes: img.sizeBytes,
      dataUrl: img.dataUrl,
      createdAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}/submissions`);
  }
}

export async function kirimBalasan(reportId: string, kunci: string, pesan: string): Promise<void> {
  await kirimTanpaLogin(reportId, buatId('balas'), {
    jenis: 'balasan_pelapor', kunci, oleh: 'Pelapor', pesan: pesan.trim().slice(0, 2000), rating: 0,
  });
}

/** ID tetap 'penilaian', jadi satu laporan hanya bisa dinilai sekali. */
export async function kirimPenilaian(reportId: string, kunci: string, rating: number, komentar: string): Promise<void> {
  await kirimTanpaLogin(reportId, 'penilaian', {
    jenis: 'penilaian_pelapor', kunci, oleh: 'Pelapor', pesan: komentar.trim().slice(0, 500), rating,
  });
}

/** Mengembalikan null bila tautannya salah, sudah diganti, atau sudah lewat 7 hari. */
export async function fetchFollowup(token: string): Promise<{ kunci: string; data: FollowupView } | null> {
  if (!/^[a-f0-9]{32,128}$/.test(token)) return null;
  const kunci = await sidik(token);
  try {
    const snap = await getDoc(doc(db, 'tindakLanjut', kunci));
    if (!snap.exists()) return null;
    const isi = snap.data();
    return { kunci, data: { ...(isi as FollowupView), berlakuSampaiMs: toMillis(isi.berlakuSampai) } };
  } catch (error) {
    if ((error as { code?: string }).code === 'permission-denied') return null;
    handleFirestoreError(error, OperationType.GET, 'tindakLanjut');
  }
}

export async function kirimTindakLanjut(
  data: FollowupView,
  kunci: string,
  namaPetugas: string,
  tindakan: string,
  attachments: CompressedImageResult[],
): Promise<void> {
  await kirimTanpaLogin(
    data.reportId,
    buatId('tl'),
    {
      jenis: 'tindak_lanjut_bagian',
      kunci,
      oleh: `${namaPetugas.trim()} (${data.forwardedDeptName || 'Bagian Tujuan'})`.slice(0, 100),
      pesan: tindakan.trim().slice(0, 2000),
      rating: 0,
    },
    data.unitId,
    attachments,
  );
}

export async function recordAuditLog(
  admin: AdminUser,
  entry: { aksi: string; entitas: string; entitasId: string; unitId: string; detail: string },
): Promise<void> {
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const logPath = `auditLogs/${logId}`;
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      aksi: entry.aksi.slice(0, 100),
      entitas: entry.entitas.slice(0, 60),
      entitasId: entry.entitasId.slice(0, 100),
      unitId: entry.unitId.slice(0, 20),
      aktorEmail: admin.email.toLowerCase(),
      aktorNama: admin.nama.slice(0, 120),
      detail: entry.detail.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, logPath);
  }
}

export async function seedInitialFirestoreDataIfEmpty(admin: AdminUser): Promise<void> {
  if (admin.peran !== 'admin_yayasan') return;

  try {
    // Ensure owner admin doc exists in Firestore
    const ownerSnap = await getDoc(doc(db, 'admins', OWNER_ADMIN_EMAIL));
    if (!ownerSnap.exists()) {
      for (const a of SEED_ADMINS) {
        await setDoc(doc(db, 'admins', a.id), {
          email: a.email,
          nama: a.nama,
          peran: a.peran,
          unitId: a.unitId,
          aktif: a.aktif,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const unitSnap = await getDocs(query(collection(db, 'units'), limit(1)));
    if (unitSnap.empty) {
      for (const u of SEED_UNITS) {
        await setDoc(doc(db, 'units', u.id), {
          kode: u.kode,
          nama: u.nama,
          aktif: u.aktif,
          urutan: u.urutan,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const catSnap = await getDocs(query(collection(db, 'categories'), limit(1)));
    if (catSnap.empty) {
      for (const c of SEED_CATEGORIES) {
        await setDoc(doc(db, 'categories', c.id), {
          nama: c.nama,
          deskripsi: c.deskripsi,
          aktif: c.aktif,
          urutan: c.urutan,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed');
  }
}

export async function fetchAdminReports(admin: AdminUser): Promise<ReportRecord[]> {
  const path = 'reports';
  try {
    const q =
      admin.peran === 'admin_yayasan'
        ? query(collection(db, path), orderBy('updatedAt', 'desc'), limit(150))
        : query(
            collection(db, path),
            where('unitId', '==', admin.unitId),
            limit(150),
          );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ...(data as Omit<ReportRecord, 'id'>),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
    return list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchReportAttachments(reportId: string): Promise<LampiranItem[]> {
  const path = `reports/${reportId}/lampiran`;
  try {
    const q = query(collection(db, 'reports', reportId, 'lampiran'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LampiranItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/** Memasukkan balasan, penilaian, dan tindak lanjut yang belum diproses ke laporan induknya. */
export async function reconcilePendingSubmissions(report: ReportRecord, admin: AdminUser): Promise<ReportRecord> {
  const ref = doc(db, 'reports', report.id);
  const subPath = `reports/${report.id}/submissions`;
  let hasil: { laporan: ReportRecord; jumlah: number } | null = null;
  try {
    const menunggu = await getDocs(query(collection(ref, 'submissions'), where('processed', '==', false), limit(20)));
    if (menunggu.empty) return report;

    // Transaksi, supaya dua admin yang membuka dasbor bersamaan tidak mencatat kiriman yang sama dua kali.
    hasil = await runTransaction(db, async (tx) => {
      const induk = await tx.get(ref);
      const kiriman = await Promise.all(menunggu.docs.map((d) => tx.get(d.ref)));
      if (!induk.exists()) return null;
      const r = { ...(induk.data() as Omit<ReportRecord, 'id'>), id: report.id };
      const baru = kiriman
        .filter((d) => d.exists() && d.data().processed === false)
        .map((d) => ({ ref: d.ref, id: d.id, ...(d.data() as Omit<ReportSubmissionItem, 'id'>) }))
        .map((k) => ({ ...k, waktuMs: toMillis(k.createdAt) }))
        .sort((x, y) => x.waktuMs - y.waktuMs);
      if (baru.length === 0) return null;

      const publik = [...r.tanggapanPublik];
      const linimasa = [...r.linimasa];
      let { status, rating, ratingComment, lampiranCount } = r;
      for (const k of baru) {
        const oleh = k.jenis === 'tindak_lanjut_bagian' ? k.oleh : r.pelaporNama;
        if (k.jenis === 'penilaian_pelapor') {
          rating = k.rating;
          ratingComment = k.pesan.slice(0, 500);
          linimasa.push({
            id: `tl_${k.id}`, waktuMs: k.waktuMs, status, oleh,
            judul: `Pelapor memberi nilai ${k.rating}/5`,
            keterangan: k.pesan.slice(0, 220) || 'Penilaian kepuasan dikirim pelapor.',
          });
          continue;
        }
        const dariBagian = k.jenis === 'tindak_lanjut_bagian';
        if (dariBagian ? ['Baru', 'Diverifikasi', 'Diteruskan'].includes(status) : status === 'Perlu info') status = 'Diproses';
        publik.push({
          id: `pub_${k.id}`, waktuMs: k.waktuMs, pengirim: oleh,
          peran: dariBagian ? 'Bagian Tujuan' : 'Pelapor',
          pesan: k.pesan + (k.lampiranCount > 0 ? ` [${k.lampiranCount} foto bukti]` : ''),
        });
        linimasa.push({
          id: `tl_${k.id}`, waktuMs: k.waktuMs, status, oleh,
          judul: dariBagian ? 'Tindak lanjut dari Bagian Tujuan' : 'Pelapor mengirim informasi tambahan',
          keterangan: k.pesan.slice(0, 220),
        });
        lampiranCount = Math.min(10, lampiranCount + k.lampiranCount);
        tx.update(k.ref, { processed: true });
      }
      for (const k of baru) if (k.jenis === 'penilaian_pelapor') tx.update(k.ref, { processed: true });

      const perubahan = {
        status, rating, ratingComment, lampiranCount,
        // Aturan database membatasi panjang riwayat; yang tertua dilepas lebih dulu.
        tanggapanPublik: publik.slice(-50),
        linimasa: linimasa.slice(-60),
      };
      const laporan = { ...r, ...perubahan };
      tx.update(ref, { ...perubahan, updatedAt: serverTimestamp() });
      tx.set(doc(db, 'statusPublik', r.kunciStatus), { ...salinanStatus(laporan), updatedAt: serverTimestamp() });
      return { laporan, jumlah: baru.length };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, subPath);
  }
  if (!hasil) return report;

  await recordAuditLog(admin, {
    aksi: 'Sinkronisasi Kiriman Publik',
    entitas: 'reports',
    entitasId: report.id,
    unitId: report.unitId,
    detail: `Memproses ${hasil.jumlah} pembaruan dari pelapor/bagian tujuan pada tiket ${report.ticketCode}.`,
  });
  return { ...hasil.laporan, createdAtMs: report.createdAtMs, updatedAtMs: Date.now() };
}

/** Laporan dan salinan statusnya selalu berubah bersama. */
export async function updateReportFields(
  report: ReportRecord,
  updates: Partial<ReportRecord>,
  admin: AdminUser,
  auditAksi: string,
  auditDetail: string,
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'reports', report.id), { ...updates, updatedAt: serverTimestamp() });
  batch.set(doc(db, 'statusPublik', report.kunciStatus), {
    ...salinanStatus({ ...report, ...updates }),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${report.id}`);
  }
  await recordAuditLog(admin, {
    aksi: auditAksi,
    entitas: 'reports',
    entitasId: report.id,
    unitId: report.unitId,
    detail: `${report.ticketCode}: ${auditDetail}`,
  });
}

/** Membuat tautan 7 hari untuk bagian tujuan. Tautan sebelumnya langsung tidak berlaku. */
export async function teruskanLaporan(
  report: ReportRecord,
  dept: DepartmentItem,
  admin: AdminUser,
): Promise<{ token: string; updates: Partial<ReportRecord> }> {
  const token = buatToken();
  const kunci = await sidik(token);
  const nowMs = Date.now();
  const berlakuSampaiMs = nowMs + TUJUH_HARI_MS;
  const updates: Partial<ReportRecord> = {
    status: 'Diteruskan',
    forwardedDeptId: dept.id,
    forwardedDeptName: dept.nama,
    followupTokenHash: kunci,
    followupExpiresAtMs: berlakuSampaiMs,
    linimasa: [
      ...report.linimasa,
      {
        id: `tl_fwd_${nowMs}`,
        waktuMs: nowMs,
        status: 'Diteruskan',
        judul: `Diteruskan ke ${dept.nama}`,
        keterangan: `Diteruskan oleh ${admin.nama} untuk ditindaklanjuti.`,
        oleh: admin.nama,
      },
    ],
  };
  const batch = writeBatch(db);
  batch.update(doc(db, 'reports', report.id), { ...updates, updatedAt: serverTimestamp() });
  batch.set(doc(db, 'statusPublik', report.kunciStatus), {
    ...salinanStatus({ ...report, ...updates }),
    updatedAt: serverTimestamp(),
  });
  if (report.followupTokenHash) batch.delete(doc(db, 'tindakLanjut', report.followupTokenHash));
  batch.set(doc(db, 'tindakLanjut', kunci), {
    reportId: report.id,
    ticketCode: report.ticketCode,
    unitId: report.unitId,
    kelas: report.kelas,
    kategori: report.kategori,
    judul: report.judul,
    kronologi: report.kronologi,
    tanggalKejadian: report.tanggalKejadian,
    pelaporNama: report.pelaporNama,
    pelaporPeran: report.pelaporPeran,
    pelaporWa: report.pelaporWa,
    status: 'Diteruskan',
    prioritas: report.prioritas,
    slaDeadlineMs: report.slaDeadlineMs,
    forwardedDeptName: dept.nama,
    berlakuSampai: Timestamp.fromMillis(berlakuSampaiMs),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${report.id}`);
  }
  await recordAuditLog(admin, {
    aksi: 'Teruskan Laporan',
    entitas: 'reports',
    entitasId: report.id,
    unitId: report.unitId,
    detail: `${report.ticketCode}: Diteruskan ke bagian "${dept.nama}" dengan tautan 7 hari.`,
  });
  return { token, updates };
}

/** Laporan dari versi awal (termasuk lima laporan contoh) belum punya kode rahasia dan tidak bisa diperbarui. */
export function laporanVersiAwal(r: ReportRecord): boolean {
  return !r.kunciStatus;
}

const BAGIAN_CONTOH = ['dept_sd_sarpras', 'dept_smp_kesiswaan', 'dept_ma_tahfidz'];

export function bagianContoh(d: DepartmentItem): boolean {
  return BAGIAN_CONTOH.includes(d.id) && d.noWa.startsWith('6281234567');
}

export async function hapusDataVersiAwal(
  reports: ReportRecord[],
  departments: DepartmentItem[],
  actor: AdminUser,
): Promise<void> {
  const lama = reports.filter(laporanVersiAwal);
  const bagian = departments.filter(bagianContoh);
  try {
    for (const r of lama) {
      const ref = doc(db, 'reports', r.id);
      for (const anak of ['lampiran', 'submissions']) {
        for (const d of (await getDocs(collection(ref, anak))).docs) await deleteDoc(d.ref);
      }
      await deleteDoc(ref);
    }
    for (const d of bagian) await deleteDoc(doc(db, 'departments', d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'reports');
  }
  await recordAuditLog(actor, {
    aksi: 'Hapus Data Versi Awal',
    entitas: 'sistem',
    entitasId: 'versi_awal',
    unitId: '',
    detail: `Menghapus ${lama.length} laporan dan ${bagian.length} bagian tujuan contoh dari versi awal.`,
  });
}

export async function fetchAllUnitsAdmin(): Promise<UnitItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'units'), limit(50)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<UnitItem, 'id'>) }))
      .sort((a, b) => a.urutan - b.urutan);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'units');
  }
}

export async function fetchAllCategoriesAdmin(): Promise<CategoryItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'categories'), limit(80)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryItem, 'id'>) }))
      .sort((a, b) => a.urutan - b.urutan);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  }
}

export async function fetchDepartmentsAdmin(admin: AdminUser): Promise<DepartmentItem[]> {
  try {
    const q =
      admin.peran === 'admin_yayasan'
        ? query(collection(db, 'departments'), limit(100))
        : query(collection(db, 'departments'), where('unitId', '==', admin.unitId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DepartmentItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'departments');
  }
}

export async function fetchAdminsList(): Promise<AdminUser[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminUser, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function fetchAuditLogs(admin: AdminUser): Promise<AuditLogItem[]> {
  try {
    const q =
      admin.peran === 'admin_yayasan'
        ? query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(100))
        : query(
            collection(db, 'auditLogs'),
            where('unitId', '==', admin.unitId),
            limit(100),
          );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ...(data as Omit<AuditLogItem, 'id'>),
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

export async function saveUnitAdmin(unit: UnitItem, actor: AdminUser): Promise<void> {
  const path = `units/${unit.id}`;
  try {
    await setDoc(doc(db, 'units', unit.id), {
      kode: unit.kode.toUpperCase(),
      nama: unit.nama,
      aktif: unit.aktif,
      urutan: Number(unit.urutan) || 1,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog(actor, {
      aksi: 'Kelola Unit',
      entitas: 'units',
      entitasId: unit.id,
      unitId: unit.kode.toUpperCase(),
      detail: `Menyimpan unit ${unit.kode} (${unit.nama}), status aktif: ${unit.aktif}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUnitAdmin(unitId: string, actor: AdminUser): Promise<void> {
  try {
    await deleteDoc(doc(db, 'units', unitId));
    await recordAuditLog(actor, {
      aksi: 'Hapus Unit',
      entitas: 'units',
      entitasId: unitId,
      unitId,
      detail: `Menghapus unit ${unitId}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `units/${unitId}`);
  }
}

export async function saveCategoryAdmin(cat: CategoryItem, actor: AdminUser): Promise<void> {
  const path = `categories/${cat.id}`;
  try {
    await setDoc(doc(db, 'categories', cat.id), {
      nama: cat.nama,
      deskripsi: cat.deskripsi,
      aktif: cat.aktif,
      urutan: Number(cat.urutan) || 1,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog(actor, {
      aksi: 'Kelola Kategori',
      entitas: 'categories',
      entitasId: cat.id,
      unitId: '',
      detail: `Menyimpan kategori "${cat.nama}" (aktif: ${cat.aktif}).`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCategoryAdmin(catId: string, actor: AdminUser): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', catId));
    await recordAuditLog(actor, {
      aksi: 'Hapus Kategori',
      entitas: 'categories',
      entitasId: catId,
      unitId: '',
      detail: `Menghapus kategori ${catId}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${catId}`);
  }
}

export async function saveDepartmentAdmin(dept: DepartmentItem, actor: AdminUser): Promise<void> {
  const path = `departments/${dept.id}`;
  try {
    await setDoc(doc(db, 'departments', dept.id), {
      unitId: dept.unitId,
      nama: dept.nama,
      noWa: dept.noWa,
      aktif: dept.aktif,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog(actor, {
      aksi: 'Kelola Bagian Tujuan',
      entitas: 'departments',
      entitasId: dept.id,
      unitId: dept.unitId,
      detail: `Menyimpan bagian "${dept.nama}" untuk unit ${dept.unitId}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDepartmentAdmin(dept: DepartmentItem, actor: AdminUser): Promise<void> {
  try {
    await deleteDoc(doc(db, 'departments', dept.id));
    await recordAuditLog(actor, {
      aksi: 'Hapus Bagian Tujuan',
      entitas: 'departments',
      entitasId: dept.id,
      unitId: dept.unitId,
      detail: `Menghapus bagian "${dept.nama}".`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `departments/${dept.id}`);
  }
}

export async function saveAdminUser(target: AdminUser, actor: AdminUser): Promise<void> {
  const emailKey = target.email.trim().toLowerCase();
  const path = `admins/${emailKey}`;
  try {
    await setDoc(doc(db, 'admins', emailKey), {
      email: emailKey,
      nama: target.nama,
      peran: target.peran,
      unitId: target.peran === 'admin_yayasan' ? '' : target.unitId,
      aktif: target.aktif,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog(actor, {
      aksi: 'Kelola Akun Admin',
      entitas: 'admins',
      entitasId: emailKey,
      unitId: target.peran === 'admin_yayasan' ? '' : target.unitId,
      detail: `Menyimpan admin ${emailKey} sebagai ${target.peran} (${target.aktif ? 'Aktif' : 'Nonaktif'}).`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAdminUser(emailKey: string, actor: AdminUser): Promise<void> {
  const normalized = emailKey.trim().toLowerCase();
  try {
    await deleteDoc(doc(db, 'admins', normalized));
    await recordAuditLog(actor, {
      aksi: 'Hapus Akun Admin',
      entitas: 'admins',
      entitasId: normalized,
      unitId: '',
      detail: `Menghapus akses admin untuk ${normalized}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${normalized}`);
  }
}
