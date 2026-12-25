export const OWNER_ADMIN_EMAIL = 'musaabdullah782@gmail.com';

export const REPORT_STATUSES = [
  'Baru',
  'Diverifikasi',
  'Diteruskan',
  'Diproses',
  'Perlu info',
  'Selesai',
  'Ditolak/Duplikat',
] as const;

export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_PRIORITIES = ['Darurat', 'Tinggi', 'Normal'] as const;
export type ReportPriority = (typeof REPORT_PRIORITIES)[number];

export const REPORTER_ROLES = ['Wali Murid', 'Guru'] as const;
export type ReporterRole = (typeof REPORTER_ROLES)[number];

export type AdminRole = 'admin_unit' | 'admin_yayasan';

export interface UnitItem {
  id: string;
  kode: string;
  nama: string;
  aktif: boolean;
  urutan: number;
  updatedAt?: unknown;
}

export interface CategoryItem {
  id: string;
  nama: string;
  deskripsi: string;
  aktif: boolean;
  urutan: number;
  updatedAt?: unknown;
}

export interface DepartmentItem {
  id: string;
  unitId: string;
  nama: string;
  noWa: string;
  aktif: boolean;
  updatedAt?: unknown;
}

export interface AdminUser {
  id: string;
  email: string;
  nama: string;
  peran: AdminRole;
  unitId: string;
  aktif: boolean;
  updatedAt?: unknown;
}

export interface TimelineEntry {
  id: string;
  waktuMs: number;
  status: string;
  judul: string;
  keterangan: string;
  oleh: string;
}

export interface PublicResponseEntry {
  id: string;
  waktuMs: number;
  pengirim: string;
  peran: 'Admin' | 'Pelapor' | 'Bagian Tujuan';
  pesan: string;
}

export interface InternalNoteEntry {
  id: string;
  waktuMs: number;
  penulis: string;
  catatan: string;
}

export interface ReportRecord {
  id: string;
  ticketCode: string;
  /** SHA-256 dari kode tiket + kode rahasia; juga ID dokumen di statusPublik. */
  kunciStatus: string;
  pelaporNama: string;
  pelaporPeran: ReporterRole;
  unitId: string;
  kelas: string;
  pelaporWa: string;
  persetujuanPrivasi: boolean;
  kategori: string;
  judul: string;
  kronologi: string;
  tanggalKejadian: string;
  status: ReportStatus;
  prioritas: ReportPriority;
  slaDeadlineMs: number;
  lampiranCount: number;
  tanggapanPublik: PublicResponseEntry[];
  catatanInternal: InternalNoteEntry[];
  linimasa: TimelineEntry[];
  escalatedToYayasan: boolean;
  escalationReason: string;
  forwardedDeptId: string;
  forwardedDeptName: string;
  followupTokenHash: string;
  followupExpiresAtMs: number;
  rating: number;
  ratingComment: string;
  createdAtMs?: number;
  updatedAtMs?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicReportStatusView {
  reportId: string;
  ticketCode: string;
  unitId: string;
  kelas: string;
  kategori: string;
  judul: string;
  tanggalKejadian: string;
  status: ReportStatus;
  prioritas: ReportPriority;
  slaDeadlineMs: number;
  tanggapanPublik: PublicResponseEntry[];
  linimasa: TimelineEntry[];
  rating: number;
  ratingComment: string;
  forwardedDeptName: string;
}

/** Yang boleh dilihat bagian tujuan lewat tautan tindak lanjut. */
export interface FollowupView {
  reportId: string;
  ticketCode: string;
  unitId: string;
  kelas: string;
  kategori: string;
  judul: string;
  kronologi: string;
  tanggalKejadian: string;
  pelaporNama: string;
  pelaporPeran: string;
  pelaporWa: string;
  status: ReportStatus;
  prioritas: ReportPriority;
  slaDeadlineMs: number;
  forwardedDeptName: string;
  berlakuSampaiMs: number;
}

export interface LampiranItem {
  id: string;
  reportId: string;
  unitId: string;
  sumber: 'pelapor' | 'tindak_lanjut';
  namaFile: string;
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  sizeBytes: number;
  dataUrl: string;
  createdAt?: unknown;
}

export interface ReportSubmissionItem {
  id: string;
  reportId: string;
  jenis: 'balasan_pelapor' | 'penilaian_pelapor' | 'tindak_lanjut_bagian';
  oleh: string;
  pesan: string;
  rating: number;
  lampiranCount: number;
  processed: boolean;
  createdAt?: unknown;
}

export interface AuditLogItem {
  id: string;
  aksi: string;
  entitas: string;
  entitasId: string;
  unitId: string;
  aktorEmail: string;
  aktorNama: string;
  detail: string;
  createdAt?: unknown;
  createdAtMs?: number;
}

/**
 * Hitung batas waktu tanggapan SLA:
 * - Darurat: 1 hari kalender (24 jam)
 * - Tinggi: 2 hari kerja (Senin - Jumat)
 * - Normal: 3 hari kerja (Senin - Jumat)
 */
export function calculateSlaDeadlineMs(startMs: number, prioritas: ReportPriority): number {
  if (prioritas === 'Darurat') {
    return startMs + 24 * 60 * 60 * 1000;
  }
  const targetWorkdays = prioritas === 'Tinggi' ? 2 : 3;
  const date = new Date(startMs);
  let added = 0;
  while (added < targetWorkdays) {
    date.setDate(date.getDate() + 1);
    const day = date.getDay();
    if (day !== 0 && day !== 6) {
      added += 1;
    }
  }
  return date.getTime();
}

export function isReportOverdue(status: ReportStatus, slaDeadlineMs: number, nowMs = Date.now()): boolean {
  if (status === 'Selesai' || status === 'Ditolak/Duplikat') {
    return false;
  }
  return nowMs > slaDeadlineMs;
}

export function formatTanggalId(ms: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ms));
}

export function formatWaktuId(ms: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}
