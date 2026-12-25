import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  OWNER_ADMIN_EMAIL,
  type PublicReportStatusView,
  type ReportPriority,
  type ReportRecord,
  type ReportStatus,
  calculateSlaDeadlineMs,
} from './src/types.ts';
import { buildSampleReports } from './src/data/seedData.ts';

dotenv.config();

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const VAULT_FILE = path.join(DATA_DIR, 'server-vault.json');
const PIN_MAX_ATTEMPTS_PER_HOUR = 5;
const ONE_HOUR_MS = 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

interface ServerVault {
  counters: Record<string, number>;
  tickets: Record<string, ReportRecord>;
  rateLimits: Record<string, number[]>;
  pendingSubmissions: Record<string, Array<{
    id: string;
    reportId: string;
    jenis: 'balasan_pelapor' | 'penilaian_pelapor' | 'tindak_lanjut_bagian';
    oleh: string;
    pesan: string;
    rating: number;
    lampiranCount: number;
    waktuMs: number;
  }>>;
}

// Initialize Firebase Admin ONLY for verifyIdToken() (no IAM needed)
let adminAuth: ReturnType<typeof getAuth> | null = null;
try {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const firebaseCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    if (firebaseCfg.projectId && firebaseCfg.projectId !== 'remixed-project-id') {
      const fbAdminApp = getApps().length
        ? getApp()
        : initializeApp({ projectId: firebaseCfg.projectId });
      adminAuth = getAuth(fbAdminApp);
    }
  }
} catch (err) {
  console.error('Gagal inisialisasi Firebase Admin Auth verifier:', err);
}

function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPinHash(pin: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(pin, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function hashFollowupToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function loadVault(): ServerVault {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(VAULT_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(VAULT_FILE, 'utf-8')) as ServerVault;
      if (parsed && parsed.tickets && Object.keys(parsed.tickets).length > 0) {
        return {
          counters: parsed.counters || {},
          tickets: parsed.tickets || {},
          rateLimits: parsed.rateLimits || {},
          pendingSubmissions: parsed.pendingSubmissions || {},
        };
      }
    } catch {
      // Fallback to fresh seed vault
    }
  }

  const now = Date.now();
  const samplePinHash = hashPin('1234');
  const sampleReports = buildSampleReports(now, samplePinHash);
  const tickets: Record<string, ReportRecord> = {};
  for (const rep of sampleReports) {
    tickets[rep.ticketCode] = rep;
  }

  const initial: ServerVault = {
    counters: {
      'LT-SD-2612': 1,
      'LT-SMP-2612': 1,
      'LT-MA-2612': 1,
      'LT-TK-2612': 1,
      'LT-KB-2612': 1,
    },
    tickets,
    rateLimits: {},
    pendingSubmissions: {},
  };
  saveVault(initial);
  return initial;
}

function saveVault(vault: ServerVault): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(VAULT_FILE, JSON.stringify(vault, null, 2), 'utf-8');
}

const vault = loadVault();
const preparedTickets = new Map<string, { reportId: string; pinHash: string; unitId: string; slaDeadlineMs: number; createdAtMs: number }>();

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function pruneAttempts(attempts: number[], nowMs: number): number[] {
  return attempts.filter((ts) => nowMs - ts < ONE_HOUR_MS);
}

function checkRateLimit(rateKey: string, nowMs: number): { allowed: boolean; remainingMinutes: number; failedCount: number } {
  const existing = pruneAttempts(vault.rateLimits[rateKey] || [], nowMs);
  vault.rateLimits[rateKey] = existing;
  if (existing.length >= PIN_MAX_ATTEMPTS_PER_HOUR) {
    const oldest = existing[0];
    const remainingMs = Math.max(1000, ONE_HOUR_MS - (nowMs - oldest));
    return {
      allowed: false,
      remainingMinutes: Math.ceil(remainingMs / 60000),
      failedCount: existing.length,
    };
  }
  return { allowed: true, remainingMinutes: 0, failedCount: existing.length };
}

function recordFailedAttempt(rateKey: string, nowMs: number): number {
  const existing = pruneAttempts(vault.rateLimits[rateKey] || [], nowMs);
  existing.push(nowMs);
  vault.rateLimits[rateKey] = existing;
  saveVault(vault);
  return existing.length;
}

function clearRateLimit(rateKey: string): void {
  if (vault.rateLimits[rateKey]) {
    delete vault.rateLimits[rateKey];
    saveVault(vault);
  }
}

function toPublicView(rep: ReportRecord): PublicReportStatusView {
  return {
    reportId: rep.id,
    ticketCode: rep.ticketCode,
    unitId: rep.unitId,
    kelas: rep.kelas,
    kategori: rep.kategori,
    judul: rep.judul,
    tanggalKejadian: rep.tanggalKejadian,
    status: rep.status,
    prioritas: rep.prioritas,
    slaDeadlineMs: rep.slaDeadlineMs,
    tanggapanPublik: rep.tanggapanPublik || [],
    linimasa: rep.linimasa || [],
    rating: rep.rating || 0,
    ratingComment: rep.ratingComment || '',
    forwardedDeptName: rep.forwardedDeptName || '',
    createdAtMs: rep.createdAtMs || Date.now(),
    updatedAtMs: rep.updatedAtMs || Date.now(),
  };
}

async function verifyAdminBearer(req: express.Request): Promise<{ uid: string; email: string } | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || !adminAuth) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email || decoded.email_verified !== true) return null;
    return { uid: decoded.uid, email: decoded.email.toLowerCase() };
  } catch {
    return null;
  }
}

function generateTicketCode(unitId: string, nowMs: number): string {
  const cleanUnit = unitId.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'UMUM';
  const d = new Date(nowMs);
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const prefix = `LT-${cleanUnit}-${yy}${mm}`;
  const nextNum = (vault.counters[prefix] || 0) + 1;
  vault.counters[prefix] = nextNum;
  const seq = String(nextNum).padStart(4, '0');
  return `${prefix}-${seq}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // 1. Public: Prepare ticket code, random 4-digit PIN & hashed PIN before writing to Firestore
  app.post('/api/reports/prepare', (req, res) => {
    const unitId = typeof req.body?.unitId === 'string' ? req.body.unitId.trim().toUpperCase() : '';
    const prioritas: ReportPriority =
      req.body?.prioritas === 'Darurat' || req.body?.prioritas === 'Tinggi' ? req.body.prioritas : 'Normal';
    if (!unitId || !/^[A-Z0-9_-]{1,20}$/.test(unitId)) {
      res.status(400).json({ error: 'Unit sekolah tidak valid.' });
      return;
    }

    const nowMs = Date.now();
    const reportId = `rep_${crypto.randomBytes(10).toString('hex')}`;
    const ticketCode = generateTicketCode(unitId, nowMs);
    const pinNum = crypto.randomInt(1000, 10000);
    const pin = String(pinNum);
    const pinHash = hashPin(pin);
    const slaDeadlineMs = calculateSlaDeadlineMs(nowMs, prioritas);

    preparedTickets.set(ticketCode, { reportId, pinHash, unitId, slaDeadlineMs, createdAtMs: nowMs });
    saveVault(vault);
    res.json({
      reportId,
      ticketCode,
      pin,
      pinHash,
      slaDeadlineMs,
      createdAtMs: nowMs,
    });
  });

  // 2. Public: Confirm created report metadata into server lookup vault
  app.post('/api/reports/confirm', (req, res) => {
    const report = req.body?.report as ReportRecord | undefined;
    if (!report || typeof report.ticketCode !== 'string' || typeof report.pinHash !== 'string') {
      res.status(400).json({ error: 'Data laporan tidak lengkap.' });
      return;
    }
    const prepared = preparedTickets.get(report.ticketCode);
    if (
      !prepared ||
      vault.tickets[report.ticketCode] ||
      report.id !== prepared.reportId ||
      report.pinHash !== prepared.pinHash
    ) {
      res.status(403).json({ error: 'Konfirmasi tiket tidak valid.' });
      return;
    }
    preparedTickets.delete(report.ticketCode);
    vault.tickets[report.ticketCode] = {
      ...report,
      status: 'Baru',
      createdAtMs: prepared.createdAtMs,
      updatedAtMs: prepared.createdAtMs,
    };
    saveVault(vault);
    res.json({ ok: true });
  });

  // 3. Public: Check status with ticketCode + PIN (server-side hash verify + 5 wrong attempts/hour limit)
  app.post('/api/status/check', (req, res) => {
    const rawCode = typeof req.body?.ticketCode === 'string' ? req.body.ticketCode.trim().toUpperCase() : '';
    const rawPin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!rawCode || !/^[0-9]{4}$/.test(rawPin)) {
      res.status(400).json({ error: 'Masukkan kode tiket dan PIN 4 digit yang valid.' });
      return;
    }

    const nowMs = Date.now();
    const clientIp = getClientIp(req);
    const ipRateKey = `${clientIp}:${rawCode}`;
    const ticketRateKey = `ticket:${rawCode}`;

    const ipCheck = checkRateLimit(ipRateKey, nowMs);
    const ticketCheck = checkRateLimit(ticketRateKey, nowMs);
    if (!ipCheck.allowed || !ticketCheck.allowed) {
      const waitMin = Math.max(ipCheck.remainingMinutes, ticketCheck.remainingMinutes);
      res.status(429).json({
        error: `Terlalu banyak percobaan PIN yang salah (maksimal 5 kali per jam). Silakan coba lagi dalam ${waitMin} menit.`,
      });
      return;
    }

    const rep = vault.tickets[rawCode];
    if (!rep || !verifyPinHash(rawPin, rep.pinHash)) {
      const failedIp = recordFailedAttempt(ipRateKey, nowMs);
      const failedTicket = recordFailedAttempt(ticketRateKey, nowMs);
      const maxFailed = Math.max(failedIp, failedTicket);
      const sisa = Math.max(0, PIN_MAX_ATTEMPTS_PER_HOUR - maxFailed);
      if (sisa === 0) {
        res.status(429).json({
          error: 'Percobaan PIN salah mencapai batas 5 kali per jam. Silakan coba lagi dalam 60 menit.',
        });
        return;
      }
      res.status(401).json({
        error: `Kode tiket atau PIN tidak sesuai. Sisa percobaan: ${sisa} kali dalam 1 jam.`,
      });
      return;
    }

    clearRateLimit(ipRateKey);
    clearRateLimit(ticketRateKey);
    res.json({ report: toPublicView(rep) });
  });

  // 4. Public: Reply when status is "Perlu info"
  app.post('/api/status/reply', (req, res) => {
    const rawCode = typeof req.body?.ticketCode === 'string' ? req.body.ticketCode.trim().toUpperCase() : '';
    const rawPin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const pesan = typeof req.body?.pesan === 'string' ? req.body.pesan.trim() : '';

    if (!rawCode || !/^[0-9]{4}$/.test(rawPin)) {
      res.status(400).json({ error: 'Kode tiket dan PIN wajib diisi.' });
      return;
    }
    if (pesan.length < 3 || pesan.length > 2000) {
      res.status(400).json({ error: 'Balasan harus antara 3 hingga 2000 karakter.' });
      return;
    }

    const nowMs = Date.now();
    const rateKey = `${getClientIp(req)}:${rawCode}`;
    const limitCheck = checkRateLimit(rateKey, nowMs);
    if (!limitCheck.allowed) {
      res.status(429).json({
        error: `Batas percobaan PIN tercapai. Coba lagi dalam ${limitCheck.remainingMinutes} menit.`,
      });
      return;
    }

    const rep = vault.tickets[rawCode];
    if (!rep || !verifyPinHash(rawPin, rep.pinHash)) {
      recordFailedAttempt(rateKey, nowMs);
      res.status(401).json({ error: 'Verifikasi kode tiket dan PIN gagal.' });
      return;
    }

    if (rep.status !== 'Perlu info') {
      res.status(400).json({ error: 'Balasan pelapor hanya tersedia saat status laporan adalah Perlu info.' });
      return;
    }

    const replyEntry = {
      id: `pub_${crypto.randomBytes(6).toString('hex')}`,
      waktuMs: nowMs,
      pengirim: rep.pelaporNama,
      peran: 'Pelapor' as const,
      pesan,
    };
    const timelineEntry = {
      id: `tl_${crypto.randomBytes(6).toString('hex')}`,
      waktuMs: nowMs,
      status: 'Diproses' as ReportStatus,
      judul: 'Pelapor memberikan informasi tambahan',
      keterangan: pesan.slice(0, 220),
      oleh: rep.pelaporNama,
    };

    rep.tanggapanPublik = [...(rep.tanggapanPublik || []), replyEntry];
    rep.linimasa = [...(rep.linimasa || []), timelineEntry];
    rep.status = 'Diproses';
    rep.updatedAtMs = nowMs;

    const subId = `sub_${crypto.randomBytes(8).toString('hex')}`;
    vault.pendingSubmissions[rep.id] = [
      ...(vault.pendingSubmissions[rep.id] || []),
      {
        id: subId,
        reportId: rep.id,
        jenis: 'balasan_pelapor',
        oleh: rep.pelaporNama,
        pesan,
        rating: 0,
        lampiranCount: 0,
        waktuMs: nowMs,
      },
    ];
    saveVault(vault);

    res.json({
      ok: true,
      reportId: rep.id,
      submissionId: subId,
      pelaporNama: rep.pelaporNama,
      report: toPublicView(rep),
    });
  });

  // 5. Public: Submit 1-5 rating when status is "Selesai"
  app.post('/api/status/rate', (req, res) => {
    const rawCode = typeof req.body?.ticketCode === 'string' ? req.body.ticketCode.trim().toUpperCase() : '';
    const rawPin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const rating = Number(req.body?.rating);
    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim().slice(0, 500) : '';

    if (!rawCode || !/^[0-9]{4}$/.test(rawPin)) {
      res.status(400).json({ error: 'Kode tiket dan PIN wajib diisi.' });
      return;
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Nilai kepuasan harus berupa angka 1 sampai 5.' });
      return;
    }

    const nowMs = Date.now();
    const rateKey = `${getClientIp(req)}:${rawCode}`;
    const limitCheck = checkRateLimit(rateKey, nowMs);
    if (!limitCheck.allowed) {
      res.status(429).json({
        error: `Batas percobaan PIN tercapai. Coba lagi dalam ${limitCheck.remainingMinutes} menit.`,
      });
      return;
    }

    const rep = vault.tickets[rawCode];
    if (!rep || !verifyPinHash(rawPin, rep.pinHash)) {
      recordFailedAttempt(rateKey, nowMs);
      res.status(401).json({ error: 'Verifikasi kode tiket dan PIN gagal.' });
      return;
    }
    if (rep.status !== 'Selesai') {
      res.status(400).json({ error: 'Penilaian hanya dapat diberikan setelah status laporan Selesai.' });
      return;
    }

    rep.rating = rating;
    rep.ratingComment = comment;
    rep.updatedAtMs = nowMs;
    rep.linimasa = [
      ...(rep.linimasa || []),
      {
        id: `tl_${crypto.randomBytes(6).toString('hex')}`,
        waktuMs: nowMs,
        status: 'Selesai',
        judul: `Pelapor memberi penilaian ${rating}/5`,
        keterangan: comment || 'Terima kasih atas penilaian layanan kami.',
        oleh: rep.pelaporNama,
      },
    ];

    const subId = `sub_${crypto.randomBytes(8).toString('hex')}`;
    vault.pendingSubmissions[rep.id] = [
      ...(vault.pendingSubmissions[rep.id] || []),
      {
        id: subId,
        reportId: rep.id,
        jenis: 'penilaian_pelapor',
        oleh: rep.pelaporNama,
        pesan: comment,
        rating,
        lampiranCount: 0,
        waktuMs: nowMs,
      },
    ];
    saveVault(vault);

    res.json({
      ok: true,
      reportId: rep.id,
      submissionId: subId,
      pelaporNama: rep.pelaporNama,
      report: toPublicView(rep),
    });
  });

  // 6. Admin (Verified Bearer Token): Generate 7-day follow-up token & store hash on server
  app.post('/api/admin/followup-token', async (req, res) => {
    const verified = await verifyAdminBearer(req);
    if (!verified) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    const ticketCode = typeof req.body?.ticketCode === 'string' ? req.body.ticketCode.trim().toUpperCase() : '';
    const deptId = typeof req.body?.deptId === 'string' ? req.body.deptId.trim() : '';
    const deptName = typeof req.body?.deptName === 'string' ? req.body.deptName.trim() : '';
    if (!ticketCode || !deptName) {
      res.status(400).json({ error: 'Kode tiket dan bagian tujuan wajib diisi.' });
      return;
    }

    const token = crypto.randomBytes(18).toString('hex');
    const tokenHash = hashFollowupToken(token);
    const expiresAtMs = Date.now() + SEVEN_DAYS_MS;

    const existing = vault.tickets[ticketCode];
    if (existing) {
      existing.forwardedDeptId = deptId;
      existing.forwardedDeptName = deptName;
      existing.followupTokenHash = tokenHash;
      existing.followupExpiresAtMs = expiresAtMs;
      existing.status = 'Diteruskan';
      existing.updatedAtMs = Date.now();
      saveVault(vault);
    }

    res.json({
      token,
      tokenHash,
      expiresAtMs,
    });
  });

  // 7. Admin (Verified Bearer Token): Sync reports from Firestore <-> server vault & pull sample seed reports
  app.post('/api/admin/sync', async (req, res) => {
    const verified = await verifyAdminBearer(req);
    if (!verified) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }

    const reports = Array.isArray(req.body?.reports) ? (req.body.reports as ReportRecord[]) : [];
    for (const r of reports) {
      if (!r || !r.ticketCode) continue;
      const current = vault.tickets[r.ticketCode];
      // Merge server-side newer updates or store Firestore copy
      if (!current || (r.updatedAtMs || 0) >= (current.updatedAtMs || 0)) {
        vault.tickets[r.ticketCode] = {
          ...r,
          // Keep server pinHash if Firestore somehow lacks it
          pinHash: r.pinHash || current?.pinHash || hashPin('1234'),
        };
      }
    }
    saveVault(vault);

    const sampleReports = Object.values(vault.tickets).filter((r) => r.id.startsWith('rep_sample_'));
    res.json({
      ok: true,
      sampleReports,
      pendingSubmissions: vault.pendingSubmissions,
      isOwner: verified.email === OWNER_ADMIN_EMAIL,
    });
  });

  app.post('/api/admin/clear-submissions', async (req, res) => {
    const verified = await verifyAdminBearer(req);
    if (!verified) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    const reportId = typeof req.body?.reportId === 'string' ? req.body.reportId : '';
    if (reportId && vault.pendingSubmissions[reportId]) {
      delete vault.pendingSubmissions[reportId];
      saveVault(vault);
    }
    res.json({ ok: true });
  });

  // 8. Public Follow-up Page (/tindak-lanjut/:token): Verify 7-day token hash on server
  app.get('/api/followup/:token', (req, res) => {
    const token = (req.params.token || '').trim();
    if (!/^[a-f0-9]{16,128}$/i.test(token)) {
      res.status(404).json({ error: 'Tautan tindak lanjut tidak valid.' });
      return;
    }
    const tokenHash = hashFollowupToken(token);
    const nowMs = Date.now();
    const rep = Object.values(vault.tickets).find((t) => t.followupTokenHash === tokenHash);
    if (!rep) {
      res.status(404).json({ error: 'Tautan tindak lanjut tidak ditemukan atau sudah tidak berlaku.' });
      return;
    }
    if (!rep.followupExpiresAtMs || nowMs > rep.followupExpiresAtMs) {
      res.status(410).json({ error: 'Masa berlaku tautan tindak lanjut (7 hari) telah berakhir.' });
      return;
    }

    res.json({
      followup: {
        reportId: rep.id,
        ticketCode: rep.ticketCode,
        unitId: rep.unitId,
        kelas: rep.kelas,
        kategori: rep.kategori,
        judul: rep.judul,
        kronologi: rep.kronologi,
        tanggalKejadian: rep.tanggalKejadian,
        pelaporNama: rep.pelaporNama,
        pelaporPeran: rep.pelaporPeran,
        pelaporWa: rep.pelaporWa,
        status: rep.status,
        prioritas: rep.prioritas,
        slaDeadlineMs: rep.slaDeadlineMs,
        forwardedDeptName: rep.forwardedDeptName,
        followupExpiresAtMs: rep.followupExpiresAtMs,
        linimasa: rep.linimasa || [],
      },
    });
  });

  // 9. Public Follow-up Submit (/tindak-lanjut/:token): Record action + proof photo count
  app.post('/api/followup/:token', (req, res) => {
    const token = (req.params.token || '').trim();
    const tokenHash = hashFollowupToken(token);
    const nowMs = Date.now();
    const rep = Object.values(vault.tickets).find((t) => t.followupTokenHash === tokenHash);

    if (!rep) {
      res.status(404).json({ error: 'Tautan tindak lanjut tidak ditemukan.' });
      return;
    }
    if (!rep.followupExpiresAtMs || nowMs > rep.followupExpiresAtMs) {
      res.status(410).json({ error: 'Tautan tindak lanjut sudah kedaluwarsa (lebih dari 7 hari).' });
      return;
    }

    const namaPetugas = typeof req.body?.namaPetugas === 'string' ? req.body.namaPetugas.trim() : '';
    const tindakan = typeof req.body?.tindakan === 'string' ? req.body.tindakan.trim() : '';
    const lampiranCount = Math.min(3, Math.max(0, Number(req.body?.lampiranCount || 0)));

    if (namaPetugas.length < 2 || namaPetugas.length > 100) {
      res.status(400).json({ error: 'Nama petugas tindak lanjut wajib diisi (2-100 karakter).' });
      return;
    }
    if (tindakan.length < 5 || tindakan.length > 2000) {
      res.status(400).json({ error: 'Uraian tindakan wajib diisi (5-2000 karakter).' });
      return;
    }

    const actorLabel = `${namaPetugas} (${rep.forwardedDeptName || 'Bagian Tujuan'})`;
    const publicMsg = {
      id: `pub_${crypto.randomBytes(6).toString('hex')}`,
      waktuMs: nowMs,
      pengirim: actorLabel,
      peran: 'Bagian Tujuan' as const,
      pesan: tindakan + (lampiranCount > 0 ? ` [${lampiranCount} foto bukti terlampir]` : ''),
    };
    const nextStatus: ReportStatus = rep.status === 'Diteruskan' || rep.status === 'Baru' || rep.status === 'Diverifikasi'
      ? 'Diproses'
      : rep.status;
    const tlEntry = {
      id: `tl_${crypto.randomBytes(6).toString('hex')}`,
      waktuMs: nowMs,
      status: nextStatus,
      judul: `Tindak lanjut oleh ${rep.forwardedDeptName || 'Bagian Tujuan'}`,
      keterangan: tindakan.slice(0, 220),
      oleh: actorLabel,
    };

    rep.tanggapanPublik = [...(rep.tanggapanPublik || []), publicMsg];
    rep.linimasa = [...(rep.linimasa || []), tlEntry];
    rep.status = nextStatus;
    rep.lampiranCount = (rep.lampiranCount || 0) + lampiranCount;
    rep.updatedAtMs = nowMs;

    const subId = `sub_${crypto.randomBytes(8).toString('hex')}`;
    vault.pendingSubmissions[rep.id] = [
      ...(vault.pendingSubmissions[rep.id] || []),
      {
        id: subId,
        reportId: rep.id,
        jenis: 'tindak_lanjut_bagian',
        oleh: actorLabel,
        pesan: tindakan,
        rating: 0,
        lampiranCount,
        waktuMs: nowMs,
      },
    ];
    saveVault(vault);

    res.json({
      ok: true,
      reportId: rep.id,
      unitId: rep.unitId,
      submissionId: subId,
      actorLabel,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server Lapor tadz! berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer();
