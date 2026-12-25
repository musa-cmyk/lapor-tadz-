import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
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
  type LampiranItem,
  type ReportRecord,
  type ReportSubmissionItem,
  type UnitItem,
} from '../types';
import {
  SEED_ADMINS,
  SEED_CATEGORIES,
  SEED_DEPARTMENTS,
  SEED_UNITS,
} from '../data/seedData';
import { OperationType, handleFirestoreError } from './firestoreErrors';
import type { CompressedImageResult } from '../utils/imageCompressor';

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

export async function createPublicReportInFirestore(
  report: Omit<ReportRecord, 'createdAt' | 'updatedAt'>,
  attachments: CompressedImageResult[],
): Promise<void> {
  const reportPath = `reports/${report.id}`;
  try {
    const docPayload = {
      ticketCode: report.ticketCode,
      pinHash: report.pinHash,
      pelaporNama: report.pelaporNama,
      pelaporPeran: report.pelaporPeran,
      unitId: report.unitId,
      kelas: report.kelas,
      pelaporWa: report.pelaporWa,
      persetujuanPrivasi: true,
      kategori: report.kategori,
      judul: report.judul,
      kronologi: report.kronologi,
      tanggalKejadian: report.tanggalKejadian,
      status: 'Baru',
      prioritas: report.prioritas,
      slaDeadlineMs: report.slaDeadlineMs,
      lampiranCount: attachments.length,
      tanggapanPublik: [],
      catatanInternal: [],
      linimasa: report.linimasa,
      escalatedToYayasan: false,
      escalationReason: '',
      forwardedDeptId: '',
      forwardedDeptName: '',
      followupTokenHash: '',
      followupExpiresAtMs: 0,
      rating: 0,
      ratingComment: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'reports', report.id), docPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, reportPath);
  }

  for (let i = 0; i < attachments.length; i++) {
    const img = attachments[i];
    const attId = `att_${Date.now()}_${i}`;
    const attPath = `reports/${report.id}/lampiran/${attId}`;
    try {
      await setDoc(doc(db, 'reports', report.id, 'lampiran', attId), {
        reportId: report.id,
        unitId: report.unitId,
        sumber: 'pelapor',
        namaFile: img.namaFile,
        mimeType: img.mimeType,
        sizeBytes: img.sizeBytes,
        dataUrl: img.dataUrl,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, attPath);
    }
  }
}

export async function createPublicSubmissionInFirestore(
  reportId: string,
  submissionId: string,
  payload: {
    jenis: 'balasan_pelapor' | 'penilaian_pelapor' | 'tindak_lanjut_bagian';
    oleh: string;
    pesan: string;
    rating: number;
    lampiranCount: number;
  },
  unitId?: string,
  attachments: CompressedImageResult[] = [],
): Promise<void> {
  const subPath = `reports/${reportId}/submissions/${submissionId}`;
  try {
    await setDoc(doc(db, 'reports', reportId, 'submissions', submissionId), {
      reportId,
      jenis: payload.jenis,
      oleh: payload.oleh.slice(0, 100),
      pesan: payload.pesan.slice(0, 2000),
      rating: payload.rating,
      lampiranCount: payload.lampiranCount,
      processed: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, subPath);
  }

  if (unitId && attachments.length > 0) {
    for (let i = 0; i < attachments.length; i++) {
      const img = attachments[i];
      const attId = `tl_${Date.now()}_${i}`;
      const attPath = `reports/${reportId}/lampiran/${attId}`;
      try {
        await setDoc(doc(db, 'reports', reportId, 'lampiran', attId), {
          reportId,
          unitId,
          sumber: 'tindak_lanjut',
          namaFile: img.namaFile,
          mimeType: img.mimeType,
          sizeBytes: img.sizeBytes,
          dataUrl: img.dataUrl,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, attPath);
      }
    }
  }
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

export async function seedInitialFirestoreDataIfEmpty(
  admin: AdminUser,
  sampleReports: Omit<ReportRecord, 'createdAt' | 'updatedAt'>[],
): Promise<void> {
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

    const deptSnap = await getDocs(query(collection(db, 'departments'), limit(1)));
    if (deptSnap.empty) {
      for (const d of SEED_DEPARTMENTS) {
        await setDoc(doc(db, 'departments', d.id), {
          unitId: d.unitId,
          nama: d.nama,
          noWa: d.noWa,
          aktif: d.aktif,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const repSnap = await getDocs(query(collection(db, 'reports'), limit(1)));
    if (repSnap.empty && sampleReports.length > 0) {
      for (const r of sampleReports) {
        await setDoc(doc(db, 'reports', r.id), {
          ticketCode: r.ticketCode,
          pinHash: r.pinHash,
          pelaporNama: r.pelaporNama,
          pelaporPeran: r.pelaporPeran,
          unitId: r.unitId,
          kelas: r.kelas,
          pelaporWa: r.pelaporWa,
          persetujuanPrivasi: r.persetujuanPrivasi,
          kategori: r.kategori,
          judul: r.judul,
          kronologi: r.kronologi,
          tanggalKejadian: r.tanggalKejadian,
          status: r.status,
          prioritas: r.prioritas,
          slaDeadlineMs: r.slaDeadlineMs,
          lampiranCount: r.lampiranCount,
          tanggapanPublik: r.tanggapanPublik,
          catatanInternal: r.catatanInternal,
          linimasa: r.linimasa,
          escalatedToYayasan: r.escalatedToYayasan,
          escalationReason: r.escalationReason,
          forwardedDeptId: r.forwardedDeptId,
          forwardedDeptName: r.forwardedDeptName,
          followupTokenHash: r.followupTokenHash,
          followupExpiresAtMs: r.followupExpiresAtMs,
          rating: r.rating,
          ratingComment: r.ratingComment,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await recordAuditLog(admin, {
        aksi: 'Inisialisasi Data Contoh',
        entitas: 'sistem',
        entitasId: 'seed_v1',
        unitId: '',
        detail: 'Menambahkan 5 unit, 9 kategori, 3 bagian tujuan, dan 5 laporan contoh.',
      });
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
      const timeline = Array.isArray(data.linimasa) ? data.linimasa : [];
      const firstTimelineMs = timeline[0]?.waktuMs;
      return {
        id: d.id,
        ...(data as Omit<ReportRecord, 'id'>),
        createdAtMs: typeof firstTimelineMs === 'number' ? firstTimelineMs : toMillis(data.createdAt),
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
    const q = query(collection(db, 'reports', reportId, 'lampiran'), limit(10));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LampiranItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function reconcilePendingSubmissions(
  report: ReportRecord,
  admin: AdminUser,
  serverPending: Array<{
    id: string;
    reportId: string;
    jenis: 'balasan_pelapor' | 'penilaian_pelapor' | 'tindak_lanjut_bagian';
    oleh: string;
    pesan: string;
    rating: number;
    lampiranCount: number;
    waktuMs: number;
  }> = [],
): Promise<ReportRecord> {
  const subPath = `reports/${report.id}/submissions`;
  let firestoreSubs: ReportSubmissionItem[] = [];
  try {
    const q = query(
      collection(db, 'reports', report.id, 'submissions'),
      where('processed', '==', false),
      limit(20),
    );
    const snap = await getDocs(q);
    firestoreSubs = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ReportSubmissionItem, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, subPath);
  }

  // Combine Firestore unprocessed submissions & server pending queue deduplicated by ID
  const combined = new Map<string, {
    id: string;
    jenis: ReportSubmissionItem['jenis'];
    oleh: string;
    pesan: string;
    rating: number;
    lampiranCount: number;
    waktuMs: number;
    inFirestore: boolean;
  }>();

  for (const s of firestoreSubs) {
    combined.set(s.id, {
      id: s.id,
      jenis: s.jenis,
      oleh: s.oleh,
      pesan: s.pesan,
      rating: s.rating,
      lampiranCount: s.lampiranCount,
      waktuMs: toMillis(s.createdAt),
      inFirestore: true,
    });
  }
  for (const s of serverPending) {
    if (!combined.has(s.id)) {
      combined.set(s.id, {
        id: s.id,
        jenis: s.jenis,
        oleh: s.oleh,
        pesan: s.pesan,
        rating: s.rating,
        lampiranCount: s.lampiranCount,
        waktuMs: s.waktuMs,
        inFirestore: false,
      });
    }
  }

  if (combined.size === 0) return report;

  let nextStatus = report.status;
  const nextPublic = [...(report.tanggapanPublik || [])];
  const nextTimeline = [...(report.linimasa || [])];
  let nextRating = report.rating;
  let nextRatingComment = report.ratingComment;
  let nextLampiranCount = report.lampiranCount;

  const sorted = Array.from(combined.values()).sort((a, b) => a.waktuMs - b.waktuMs);
  for (const sub of sorted) {
    if (sub.jenis === 'balasan_pelapor') {
      nextPublic.push({
        id: `pub_${sub.id}`,
        waktuMs: sub.waktuMs,
        pengirim: sub.oleh,
        peran: 'Pelapor',
        pesan: sub.pesan,
      });
      nextTimeline.push({
        id: `tl_${sub.id}`,
        waktuMs: sub.waktuMs,
        status: 'Diproses',
        judul: 'Pelapor mengirim informasi tambahan',
        keterangan: sub.pesan.slice(0, 220),
        oleh: sub.oleh,
      });
      if (nextStatus === 'Perlu info') nextStatus = 'Diproses';
    } else if (sub.jenis === 'penilaian_pelapor') {
      nextRating = sub.rating;
      nextRatingComment = sub.pesan;
      nextTimeline.push({
        id: `tl_${sub.id}`,
        waktuMs: sub.waktuMs,
        status: 'Selesai',
        judul: `Pelapor memberi nilai ${sub.rating}/5`,
        keterangan: sub.pesan || 'Penilaian kepuasan dikirim pelapor.',
        oleh: sub.oleh,
      });
    } else if (sub.jenis === 'tindak_lanjut_bagian') {
      nextPublic.push({
        id: `pub_${sub.id}`,
        waktuMs: sub.waktuMs,
        pengirim: sub.oleh,
        peran: 'Bagian Tujuan',
        pesan: sub.pesan + (sub.lampiranCount > 0 ? ` [${sub.lampiranCount} foto bukti]` : ''),
      });
      nextTimeline.push({
        id: `tl_${sub.id}`,
        waktuMs: sub.waktuMs,
        status: nextStatus === 'Diteruskan' ? 'Diproses' : nextStatus,
        judul: 'Tindak lanjut dari Bagian Tujuan',
        keterangan: sub.pesan.slice(0, 220),
        oleh: sub.oleh,
      });
      if (nextStatus === 'Diteruskan' || nextStatus === 'Baru' || nextStatus === 'Diverifikasi') {
        nextStatus = 'Diproses';
      }
      nextLampiranCount += sub.lampiranCount;
    }

    if (sub.inFirestore) {
      try {
        await updateDoc(doc(db, 'reports', report.id, 'submissions', sub.id), {
          processed: true,
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${subPath}/${sub.id}`);
      }
    }
  }

  try {
    await updateDoc(doc(db, 'reports', report.id), {
      status: nextStatus,
      tanggapanPublik: nextPublic,
      linimasa: nextTimeline,
      rating: nextRating,
      ratingComment: nextRatingComment,
      lampiranCount: nextLampiranCount,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog(admin, {
      aksi: 'Sinkronisasi Kiriman Publik',
      entitas: 'reports',
      entitasId: report.id,
      unitId: report.unitId,
      detail: `Memproses ${sorted.length} pembaruan dari pelapor/bagian tujuan pada tiket ${report.ticketCode}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${report.id}`);
  }

  return {
    ...report,
    status: nextStatus,
    tanggapanPublik: nextPublic,
    linimasa: nextTimeline,
    rating: nextRating,
    ratingComment: nextRatingComment,
    lampiranCount: nextLampiranCount,
    updatedAtMs: Date.now(),
  };
}

export async function updateReportFields(
  reportId: string,
  unitId: string,
  ticketCode: string,
  updates: Partial<ReportRecord>,
  admin: AdminUser,
  auditAksi: string,
  auditDetail: string,
): Promise<void> {
  const path = `reports/${reportId}`;
  try {
    const cleanUpdates = { ...updates, updatedAt: serverTimestamp() };
    delete cleanUpdates.id;
    delete cleanUpdates.createdAt;
    delete cleanUpdates.createdAtMs;
    delete cleanUpdates.updatedAtMs;
    await updateDoc(doc(db, 'reports', reportId), cleanUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await recordAuditLog(admin, {
    aksi: auditAksi,
    entitas: 'reports',
    entitasId: reportId,
    unitId,
    detail: `${ticketCode}: ${auditDetail}`,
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
