import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Building2,
  Check,
  Copy,
  Forward,
  Image as ImageIcon,
  Loader2,
  Lock,
  MessageSquare,
  Phone,
  Search,
  Send,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import {
  REPORT_PRIORITIES,
  REPORT_STATUSES,
  calculateSlaDeadlineMs,
  formatTanggalId,
  formatWaktuId,
  isReportOverdue,
  type AdminUser,
  type CategoryItem,
  type DepartmentItem,
  type LampiranItem,
  type ReportPriority,
  type ReportRecord,
  type ReportStatus,
  type UnitItem,
} from '../types';
import { PriorityIndicator, StatusIndicator } from '../components/StatusBadge';
import {
  fetchReportAttachments,
  updateReportFields,
} from '../services/firestoreService';
import { auth } from '../firebase';

interface AdminDashboardPageProps {
  admin: AdminUser;
  reports: ReportRecord[];
  units: UnitItem[];
  categories: CategoryItem[];
  departments: DepartmentItem[];
  onReportsUpdated: (updated: ReportRecord) => void;
  onSyncServer: (reports: ReportRecord[]) => Promise<void>;
}

export function AdminDashboardPage({
  admin,
  reports,
  units,
  categories,
  departments,
  onReportsUpdated,
  onSyncServer,
}: AdminDashboardPageProps) {
  const [filterUnit, setFilterUnit] = useState<string>(
    admin.peran === 'admin_unit' ? admin.unitId : 'ALL',
  );
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterPriority, setFilterPriority] = useState<string>('ALL');
  const [filterClass, setFilterClass] = useState<string>('');
  const [filterDateFrom, setFilterDateFrom] = useState<string>('');
  const [filterDateTo, setFilterDateTo] = useState<string>('');
  const [filterOverdueOnly, setFilterOverdueOnly] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedReport = useMemo(
    () => reports.find((r) => r.id === selectedId) || null,
    [reports, selectedId],
  );

  const [attachments, setAttachments] = useState<LampiranItem[]>([]);
  const [loadingAttachments, setLoadingAttachments] = useState(false);

  // Edit state inside detail drawer
  const [editStatus, setEditStatus] = useState<ReportStatus>('Baru');
  const [editPriority, setEditPriority] = useState<ReportPriority>('Normal');
  const [editCategory, setEditCategory] = useState<string>('');
  const [publicReplyText, setPublicReplyText] = useState<string>('');
  const [internalNoteText, setInternalNoteText] = useState<string>('');
  const [savingDetail, setSavingDetail] = useState(false);
  const [detailMsg, setDetailMsg] = useState<string>('');

  // Forward modal state
  const [showForwardModal, setShowForwardModal] = useState(false);
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [forwarding, setForwarding] = useState(false);
  const [forwardResult, setForwardResult] = useState<{
    waUrl: string;
    followupUrl: string;
    deptName: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Escalate modal state
  const [showEscalateModal, setShowEscalateModal] = useState(false);
  const [escalateReason, setEscalateReason] = useState('');
  const [escalating, setEscalating] = useState(false);

  useEffect(() => {
    if (!selectedReport) {
      setAttachments([]);
      return;
    }
    setEditStatus(selectedReport.status);
    setEditPriority(selectedReport.prioritas);
    setEditCategory(selectedReport.kategori);
    setPublicReplyText('');
    setInternalNoteText('');
    setDetailMsg('');
    setForwardResult(null);

    let active = true;
    setLoadingAttachments(true);
    fetchReportAttachments(selectedReport.id)
      .then((list) => {
        if (active) setAttachments(list);
      })
      .catch((err) => {
        console.error(err);
      })
      .finally(() => {
        if (active) setLoadingAttachments(false);
      });
    return () => {
      active = false;
    };
  }, [selectedReport]);

  const statusCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const st of REPORT_STATUSES) map[st] = 0;
    let overdueCount = 0;
    for (const r of reports) {
      map[r.status] = (map[r.status] || 0) + 1;
      if (isReportOverdue(r.status, r.slaDeadlineMs)) overdueCount += 1;
    }
    return { map, overdueCount };
  }, [reports]);

  const filteredReports = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const clsQ = filterClass.trim().toLowerCase();
    return reports.filter((r) => {
      if (filterUnit !== 'ALL' && r.unitId !== filterUnit) return false;
      if (filterStatus !== 'ALL' && r.status !== filterStatus) return false;
      if (filterCategory !== 'ALL' && r.kategori !== filterCategory) return false;
      if (filterPriority !== 'ALL' && r.prioritas !== filterPriority) return false;
      if (clsQ && !r.kelas.toLowerCase().includes(clsQ)) return false;
      if (filterDateFrom && r.tanggalKejadian < filterDateFrom) return false;
      if (filterDateTo && r.tanggalKejadian > filterDateTo) return false;
      if (filterOverdueOnly && !isReportOverdue(r.status, r.slaDeadlineMs)) return false;
      if (q) {
        const hay = `${r.ticketCode} ${r.judul} ${r.pelaporNama} ${r.kronologi} ${r.kelas}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    reports,
    filterUnit,
    filterStatus,
    filterCategory,
    filterPriority,
    filterClass,
    filterDateFrom,
    filterDateTo,
    filterOverdueOnly,
    searchTerm,
  ]);

  const unitDepartments = useMemo(() => {
    if (!selectedReport) return [];
    return departments.filter((d) => d.aktif && d.unitId === selectedReport.unitId);
  }, [departments, selectedReport]);

  async function handleSaveChanges() {
    if (!selectedReport) return;
    setSavingDetail(true);
    setDetailMsg('');
    try {
      const nowMs = Date.now();
      const changedParts: string[] = [];
      const nextTimeline = [...(selectedReport.linimasa || [])];
      const nextPublic = [...(selectedReport.tanggapanPublik || [])];
      const nextInternal = [...(selectedReport.catatanInternal || [])];
      let nextSla = selectedReport.slaDeadlineMs;

      if (editPriority !== selectedReport.prioritas) {
        changedParts.push(`Prioritas: ${selectedReport.prioritas} -> ${editPriority}`);
        const baseCreated = selectedReport.createdAtMs || nowMs;
        nextSla = calculateSlaDeadlineMs(baseCreated, editPriority);
      }
      if (editCategory !== selectedReport.kategori) {
        changedParts.push(`Kategori: ${selectedReport.kategori} -> ${editCategory}`);
      }
      if (editStatus !== selectedReport.status) {
        changedParts.push(`Status: ${selectedReport.status} -> ${editStatus}`);
        nextTimeline.push({
          id: `tl_${nowMs}`,
          waktuMs: nowMs,
          status: editStatus,
          judul: `Status diperbarui menjadi ${editStatus}`,
          keterangan: `Diperbarui oleh ${admin.nama}.`,
          oleh: admin.nama,
        });
      }
      if (publicReplyText.trim()) {
        const msgText = publicReplyText.trim();
        nextPublic.push({
          id: `pub_${nowMs}`,
          waktuMs: nowMs,
          pengirim: admin.nama,
          peran: 'Admin',
          pesan: msgText,
        });
        nextTimeline.push({
          id: `tl_pub_${nowMs}`,
          waktuMs: nowMs,
          status: editStatus,
          judul: 'Tanggapan resmi admin dikirim',
          keterangan: msgText.slice(0, 200),
          oleh: admin.nama,
        });
        changedParts.push('Menambahkan tanggapan publik');
      }
      if (internalNoteText.trim()) {
        nextInternal.push({
          id: `int_${nowMs}`,
          waktuMs: nowMs,
          penulis: admin.nama,
          catatan: internalNoteText.trim(),
        });
        changedParts.push('Menambahkan catatan internal');
      }

      if (changedParts.length === 0) {
        setDetailMsg('Tidak ada perubahan yang disimpan.');
        setSavingDetail(false);
        return;
      }

      const updates: Partial<ReportRecord> = {
        status: editStatus,
        prioritas: editPriority,
        kategori: editCategory,
        slaDeadlineMs: nextSla,
        tanggapanPublik: nextPublic,
        catatanInternal: nextInternal,
        linimasa: nextTimeline,
      };

      await updateReportFields(
        selectedReport.id,
        selectedReport.unitId,
        selectedReport.ticketCode,
        updates,
        admin,
        'Pembaruan Laporan',
        changedParts.join('; '),
      );

      const updated: ReportRecord = {
        ...selectedReport,
        ...updates,
        updatedAtMs: nowMs,
      };
      onReportsUpdated(updated);
      await onSyncServer([updated]);
      setPublicReplyText('');
      setInternalNoteText('');
      setDetailMsg('Perubahan berhasil disimpan ke Firestore & dicatat di log audit.');
    } catch (err) {
      setDetailMsg(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setSavingDetail(false);
    }
  }

  async function handleForwardToDepartment() {
    if (!selectedReport) return;
    const dept = unitDepartments.find((d) => d.id === selectedDeptId);
    if (!dept) return;

    setForwarding(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error('Sesi login kedaluwarsa.');

      const res = await fetch('/api/admin/followup-token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          ticketCode: selectedReport.ticketCode,
          deptId: dept.id,
          deptName: dept.nama,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal membuat token tindak lanjut.');

      const nowMs = Date.now();
      const nextTimeline = [
        ...(selectedReport.linimasa || []),
        {
          id: `tl_fwd_${nowMs}`,
          waktuMs: nowMs,
          status: 'Diteruskan',
          judul: `Diteruskan ke ${dept.nama}`,
          keterangan: `Tautan tindak lanjut (berlaku 7 hari) dibuat oleh ${admin.nama}.`,
          oleh: admin.nama,
        },
      ];

      const updates: Partial<ReportRecord> = {
        status: 'Diteruskan',
        forwardedDeptId: dept.id,
        forwardedDeptName: dept.nama,
        followupTokenHash: json.tokenHash,
        followupExpiresAtMs: json.expiresAtMs,
        linimasa: nextTimeline,
      };

      await updateReportFields(
        selectedReport.id,
        selectedReport.unitId,
        selectedReport.ticketCode,
        updates,
        admin,
        'Teruskan Laporan',
        `Diteruskan ke bagian "${dept.nama}" dengan tautan 7 hari.`,
      );

      const updated: ReportRecord = {
        ...selectedReport,
        ...updates,
        updatedAtMs: nowMs,
      };
      onReportsUpdated(updated);
      await onSyncServer([updated]);

      const followupUrl = `${window.location.origin}/tindak-lanjut/${json.token}`;
      const cleanWa = dept.noWa.replace(/[^0-9]/g, '').replace(/^0/, '62');
      const waMessage = [
        `*Tindak Lanjut Lapor tadz! — Yayasan Al Madinah*`,
        `Kode Tiket: ${selectedReport.ticketCode}`,
        `Unit / Kelas: ${selectedReport.unitId} / ${selectedReport.kelas}`,
        `Kategori: ${selectedReport.kategori}`,
        `Prioritas: ${selectedReport.prioritas}`,
        `Judul: ${selectedReport.judul}`,
        `Ringkasan: ${selectedReport.kronologi.slice(0, 300)}`,
        ``,
        `Pelapor: ${selectedReport.pelaporNama} (${selectedReport.pelaporPeran})`,
        `No. WA Pelapor: ${selectedReport.pelaporWa}`,
        ``,
        `Silakan catat tindakan & unggah foto bukti (berlaku 7 hari) melalui tautan berikut:`,
        followupUrl,
      ].join('\n');

      setForwardResult({
        waUrl: `https://wa.me/${cleanWa}?text=${encodeURIComponent(waMessage)}`,
        followupUrl,
        deptName: dept.nama,
      });
    } catch (err) {
      setDetailMsg(err instanceof Error ? err.message : 'Gagal meneruskan laporan.');
      setShowForwardModal(false);
    } finally {
      setForwarding(false);
    }
  }

  async function handleEscalate() {
    if (!selectedReport || escalateReason.trim().length < 5) return;
    setEscalating(true);
    try {
      const nowMs = Date.now();
      const reason = escalateReason.trim().slice(0, 500);
      const nextTimeline = [
        ...(selectedReport.linimasa || []),
        {
          id: `tl_esc_${nowMs}`,
          waktuMs: nowMs,
          status: selectedReport.status,
          judul: 'Dieskalasi ke Pengurus Yayasan',
          keterangan: reason,
          oleh: admin.nama,
        },
      ];
      const nextInternal = [
        ...(selectedReport.catatanInternal || []),
        {
          id: `int_esc_${nowMs}`,
          waktuMs: nowMs,
          penulis: admin.nama,
          catatan: `[ESKALASI YAYASAN] ${reason}`,
        },
      ];

      const updates: Partial<ReportRecord> = {
        escalatedToYayasan: true,
        escalationReason: reason,
        linimasa: nextTimeline,
        catatanInternal: nextInternal,
      };

      await updateReportFields(
        selectedReport.id,
        selectedReport.unitId,
        selectedReport.ticketCode,
        updates,
        admin,
        'Eskalasi ke Yayasan',
        `Alasan: ${reason}`,
      );

      const updated: ReportRecord = {
        ...selectedReport,
        ...updates,
        updatedAtMs: nowMs,
      };
      onReportsUpdated(updated);
      await onSyncServer([updated]);
      setShowEscalateModal(false);
      setEscalateReason('');
      setDetailMsg('Laporan berhasil dieskalasi ke Admin Yayasan.');
    } catch (err) {
      setDetailMsg(err instanceof Error ? err.message : 'Gagal melakukan eskalasi.');
    } finally {
      setEscalating(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Kartu Ringkasan per Status */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
        {REPORT_STATUSES.map((st) => {
          const active = filterStatus === st && !filterOverdueOnly;
          return (
            <button
              key={st}
              type="button"
              onClick={() => {
                setFilterOverdueOnly(false);
                setFilterStatus(active ? 'ALL' : st);
              }}
              className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0D5C3B] text-white border-[#0D5C3B]'
                  : 'bg-white text-[#0F2419] border-[#E2EBE6] hover:border-[#0D5C3B]'
              }`}
            >
              <div className={`text-xs font-medium truncate ${active ? 'text-white/85' : 'text-[#4A6355]'}`}>
                {st}
              </div>
              <div className="text-2xl font-extrabold font-mono tabular-nums mt-1">
                {statusCounts.map[st] || 0}
              </div>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setFilterStatus('ALL');
            setFilterOverdueOnly((v) => !v);
          }}
          className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
            filterOverdueOnly
              ? 'bg-red-600 text-white border-red-600'
              : statusCounts.overdueCount > 0
                ? 'bg-red-50 text-red-900 border-red-200 hover:border-red-400'
                : 'bg-white text-[#0F2419] border-[#E2EBE6]'
          }`}
        >
          <div
            className={`text-xs font-semibold truncate ${
              filterOverdueOnly ? 'text-white/90' : statusCounts.overdueCount > 0 ? 'text-red-700' : 'text-[#4A6355]'
            }`}
          >
            Lewat Batas SLA
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums mt-1">
            {statusCounts.overdueCount}
          </div>
        </button>
      </div>

      {/* Filter & Pencarian */}
      <div className="bg-white border border-[#E2EBE6] rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-[#4A6355] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari kode tiket, judul, pelapor, atau isi laporan..."
              className="w-full min-h-[42px] pl-10 pr-3.5 py-2 rounded-xl border border-[#D4E2DA] text-sm focus:outline-none focus:border-[#0D5C3B]"
            />
          </div>

          <select
            value={filterUnit}
            disabled={admin.peran === 'admin_unit'}
            onChange={(e) => setFilterUnit(e.target.value)}
            aria-label="Filter Unit"
            className="min-h-[42px] px-3 py-2 rounded-xl border border-[#D4E2DA] bg-white text-sm disabled:bg-[#F7FAF8] disabled:text-[#4A6355]"
          >
            {admin.peran === 'admin_yayasan' && <option value="ALL">Semua Unit</option>}
            {units.map((u) => (
              <option key={u.id} value={u.kode}>
                Unit {u.kode}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => {
              setFilterOverdueOnly(false);
              setFilterStatus(e.target.value);
            }}
            aria-label="Filter Status"
            className="min-h-[42px] px-3 py-2 rounded-xl border border-[#D4E2DA] bg-white text-sm"
          >
            <option value="ALL">Semua Status</option>
            {REPORT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            aria-label="Filter Kategori"
            className="min-h-[40px] px-3 py-2 rounded-xl border border-[#D4E2DA] bg-white text-xs sm:text-sm"
          >
            <option value="ALL">Semua Kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.nama}>
                {c.nama}
              </option>
            ))}
          </select>

          <select
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            aria-label="Filter Prioritas"
            className="min-h-[40px] px-3 py-2 rounded-xl border border-[#D4E2DA] bg-white text-xs sm:text-sm"
          >
            <option value="ALL">Semua Prioritas</option>
            {REPORT_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            placeholder="Filter kelas (misal 4A)"
            className="min-h-[40px] px-3 py-2 rounded-xl border border-[#D4E2DA] bg-white text-xs sm:text-sm"
          />

          <input
            type="date"
            value={filterDateFrom}
            onChange={(e) => setFilterDateFrom(e.target.value)}
            aria-label="Dari Tanggal"
            className="min-h-[40px] px-3 py-2 rounded-xl border border-[#D4E2DA] bg-white text-xs sm:text-sm"
          />

          <input
            type="date"
            value={filterDateTo}
            onChange={(e) => setFilterDateTo(e.target.value)}
            aria-label="Sampai Tanggal"
            className="min-h-[40px] px-3 py-2 rounded-xl border border-[#D4E2DA] bg-white text-xs sm:text-sm"
          />
        </div>
      </div>

      {/* Daftar Laporan */}
      <div className="bg-white border border-[#E2EBE6] rounded-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2EBE6] flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#0F2419]">
            Daftar Laporan ({filteredReports.length})
          </h2>
          {(filterStatus !== 'ALL' ||
            filterCategory !== 'ALL' ||
            filterPriority !== 'ALL' ||
            filterClass ||
            filterDateFrom ||
            filterDateTo ||
            filterOverdueOnly ||
            searchTerm) && (
            <button
              type="button"
              onClick={() => {
                setFilterStatus('ALL');
                setFilterCategory('ALL');
                setFilterPriority('ALL');
                setFilterClass('');
                setFilterDateFrom('');
                setFilterDateTo('');
                setFilterOverdueOnly(false);
                setSearchTerm('');
              }}
              className="text-xs font-semibold text-[#0D5C3B] hover:underline cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>

        {filteredReports.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#4A6355]">
            Tidak ada laporan yang cocok dengan kriteria filter saat ini.
          </div>
        ) : (
          <div className="divide-y divide-[#EFF5F1]">
            {filteredReports.map((r) => {
              const overdue = isReportOverdue(r.status, r.slaDeadlineMs);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedId(r.id)}
                  className={`w-full text-left p-4 sm:p-5 transition-colors cursor-pointer ${
                    overdue
                      ? 'bg-red-50/70 hover:bg-red-50'
                      : 'hover:bg-[#F7FAF8]'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A6355]">
                        <span className="font-mono font-bold text-[#0F2419] tabular-nums">
                          {r.ticketCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#0D5C3B]">Unit {r.unitId}</span>
                        <span aria-hidden="true">·</span>
                        <span>Kelas {r.kelas}</span>
                        <span aria-hidden="true">·</span>
                        <span>{r.kategori}</span>
                        {r.escalatedToYayasan && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-amber-800">Eskalasi Yayasan</span>
                          </>
                        )}
                      </div>

                      <h3 className={`text-sm sm:text-base font-bold ${overdue ? 'text-red-900' : 'text-[#0F2419]'}`}>
                        {r.judul}
                      </h3>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A6355]">
                        <span>
                          {r.pelaporNama} ({r.pelaporPeran})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Kejadian: {r.tanggalKejadian}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`tabular-nums ${overdue ? 'text-red-700 font-bold' : ''}`}>
                          Batas SLA: {formatTanggalId(r.slaDeadlineMs)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {overdue && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold whitespace-nowrap shrink-0">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Lewat Batas
                        </span>
                      )}
                      <PriorityIndicator prioritas={r.prioritas} />
                      <StatusIndicator status={r.status} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Detail Laporan */}
      {selectedReport && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full max-w-4xl max-h-[92vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col border border-[#E2EBE6] shadow-xl">
            <div className="px-5 sm:px-6 py-4 border-b border-[#E2EBE6] flex items-center justify-between gap-4 bg-[#F7FAF8]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A6355]">
                  <span className="font-mono font-bold text-[#0F2419] tabular-nums">
                    {selectedReport.ticketCode}
                  </span>
                  <span>·</span>
                  <span>Unit {selectedReport.unitId}</span>
                  <span>·</span>
                  <span>Kelas {selectedReport.kelas}</span>
                </div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#0F2419] truncate">
                  {selectedReport.judul}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Tutup detail"
                className="min-w-[40px] min-h-[40px] rounded-xl border border-[#D4E2DA] bg-white flex items-center justify-center text-[#4A6355] hover:text-[#0F2419] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
              {isReportOverdue(selectedReport.status, selectedReport.slaDeadlineMs) && (
                <div className="flex items-center gap-2 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-800 font-semibold">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
                  Laporan ini melewati batas tanggapan SLA ({formatTanggalId(selectedReport.slaDeadlineMs)}).
                </div>
              )}

              {selectedReport.escalatedToYayasan && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
                  <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Dieskalasi ke Yayasan</div>
                    <div className="text-xs mt-0.5">{selectedReport.escalationReason}</div>
                  </div>
                </div>
              )}

              {/* Identitas & Kronologi */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 space-y-3">
                  <div className="text-xs font-semibold text-[#4A6355]">Kronologi Laporan</div>
                  <div className="p-4 rounded-2xl bg-[#F7FAF8] border border-[#E2EBE6] text-sm text-[#0F2419] leading-relaxed whitespace-pre-line">
                    {selectedReport.kronologi}
                  </div>
                </div>
                <div className="bg-[#F7FAF8] border border-[#E2EBE6] rounded-2xl p-4 space-y-2.5 text-sm">
                  <div className="text-xs font-semibold text-[#4A6355]">Data Pelapor</div>
                  <div className="font-bold text-[#0F2419]">{selectedReport.pelaporNama}</div>
                  <div className="text-xs text-[#4A6355]">
                    {selectedReport.pelaporPeran} · Unit {selectedReport.unitId} ({selectedReport.kelas})
                  </div>
                  <a
                    href={`https://wa.me/${selectedReport.pelaporWa.replace(/[^0-9]/g, '').replace(/^0/, '62')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#D4E2DA] text-xs font-semibold text-[#0D5C3B] hover:bg-[#EFF5F1]"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    WA {selectedReport.pelaporWa}
                  </a>
                  <div className="pt-2 border-t border-[#E2EBE6] text-xs text-[#4A6355] space-y-1">
                    <div>Kejadian: {selectedReport.tanggalKejadian}</div>
                    <div className="tabular-nums">
                      Batas SLA: {formatTanggalId(selectedReport.slaDeadlineMs)}
                    </div>
                    {selectedReport.forwardedDeptName && (
                      <div className="text-[#0D5C3B] font-medium">
                        Bagian: {selectedReport.forwardedDeptName}
                      </div>
                    )}
                    {selectedReport.rating > 0 && (
                      <div className="flex items-center gap-1 text-amber-700 font-semibold pt-1">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        Penilaian Pelapor: {selectedReport.rating}/5
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Lampiran Foto */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#4A6355]">
                  <ImageIcon className="w-4 h-4" />
                  Foto Lampiran &amp; Bukti Tindak Lanjut
                </div>
                {loadingAttachments ? (
                  <div className="text-xs text-[#4A6355] flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Memuat lampiran...
                  </div>
                ) : attachments.length === 0 ? (
                  <p className="text-xs text-[#4A6355]">Tidak ada foto terlampir pada laporan ini.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="border border-[#E2EBE6] rounded-2xl overflow-hidden bg-white"
                      >
                        <img
                          src={att.dataUrl}
                          alt={att.namaFile}
                          className="w-full h-36 object-cover"
                        />
                        <div className="p-2.5 text-xs flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-[#0F2419]">{att.namaFile}</span>
                          <span className="font-mono text-[#4A6355] shrink-0">
                            {att.sumber === 'tindak_lanjut' ? 'Bukti' : 'Pelapor'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Aksi Teruskan & Eskalasi */}
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E2EBE6]">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDeptId(unitDepartments[0]?.id || '');
                    setForwardResult(null);
                    setShowForwardModal(true);
                  }}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#EFF5F1] border border-[#CBE0D4] text-sm font-semibold text-[#0D5C3B] hover:bg-[#E2EFE8] cursor-pointer"
                >
                  <Forward className="w-4 h-4" />
                  Teruskan ke Bagian Tujuan
                </button>

                {!selectedReport.escalatedToYayasan && (
                  <button
                    type="button"
                    onClick={() => setShowEscalateModal(true)}
                    className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-sm font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    Eskalasi ke Yayasan
                  </button>
                )}
              </div>

              {/* Ubah Status / Prioritas / Kategori + Tanggapan & Catatan Internal */}
              <div className="border border-[#E2EBE6] rounded-2xl p-4 sm:p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#0F2419]">Penanganan &amp; Pembaruan Admin</h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#4A6355] mb-1">Status</label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as ReportStatus)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D4E2DA] bg-white text-sm"
                    >
                      {REPORT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#4A6355] mb-1">Prioritas</label>
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as ReportPriority)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D4E2DA] bg-white text-sm"
                    >
                      {REPORT_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#4A6355] mb-1">Kategori</label>
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D4E2DA] bg-white text-sm"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.nama}>
                          {c.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-[#0D5C3B] mb-1">
                      <MessageSquare className="w-3.5 h-3.5" />
                      Tanggapan Publik (Terlihat oleh Pelapor)
                    </label>
                    <textarea
                      rows={3}
                      value={publicReplyText}
                      onChange={(e) => setPublicReplyText(e.target.value)}
                      placeholder="Tulis informasi perkembangan atau permintaan info kepada pelapor..."
                      className="w-full px-3 py-2 rounded-xl border border-[#D4E2DA] text-sm focus:outline-none focus:border-[#0D5C3B]"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-[#4A6355] mb-1">
                      <Lock className="w-3.5 h-3.5" />
                      Catatan Internal (Rahasia, tidak terlihat pelapor)
                    </label>
                    <textarea
                      rows={3}
                      value={internalNoteText}
                      onChange={(e) => setInternalNoteText(e.target.value)}
                      placeholder="Catatan koordinasi internal antar petugas..."
                      className="w-full px-3 py-2 rounded-xl border border-[#D4E2DA] bg-[#F7FAF8] text-sm focus:outline-none focus:border-[#0D5C3B]"
                    />
                  </div>
                </div>

                {detailMsg && (
                  <p className="text-xs font-medium text-[#0D5C3B] bg-[#E8F3ED] px-3 py-2 rounded-xl">
                    {detailMsg}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingDetail}
                    onClick={() => void handleSaveChanges()}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold hover:bg-[#09442B] cursor-pointer"
                  >
                    {savingDetail ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    Simpan Pembaruan
                  </button>
                </div>
              </div>

              {/* Catatan Internal & Linimasa */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-[#E2EBE6] rounded-2xl p-4 space-y-2.5">
                  <h4 className="text-xs font-bold text-[#4A6355]">
                    Riwayat Catatan Internal ({selectedReport.catatanInternal.length})
                  </h4>
                  {selectedReport.catatanInternal.length === 0 ? (
                    <p className="text-xs text-[#4A6355]">Belum ada catatan internal.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedReport.catatanInternal.map((n) => (
                        <div key={n.id} className="p-2.5 rounded-xl bg-[#F7FAF8] text-xs">
                          <div className="font-semibold text-[#0F2419]">
                            {n.penulis} · {formatWaktuId(n.waktuMs)}
                          </div>
                          <p className="text-[#4A6355] mt-0.5">{n.catatan}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border border-[#E2EBE6] rounded-2xl p-4 space-y-2.5">
                  <h4 className="text-xs font-bold text-[#4A6355]">
                    Linimasa ({selectedReport.linimasa.length})
                  </h4>
                  <div className="space-y-2">
                    {selectedReport.linimasa.map((tl) => (
                      <div key={tl.id} className="p-2.5 rounded-xl bg-[#F7FAF8] text-xs">
                        <div className="font-semibold text-[#0F2419]">{tl.judul}</div>
                        <div className="text-[#4A6355] mt-0.5">{tl.keterangan}</div>
                        <div className="text-[11px] text-[#4A6355] mt-1 font-mono tabular-nums">
                          {formatWaktuId(tl.waktuMs)} · {tl.oleh}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Teruskan ke Bagian Tujuan */}
      {showForwardModal && selectedReport && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 border border-[#E2EBE6] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F2419]">Teruskan Laporan</h3>
              <button
                type="button"
                onClick={() => setShowForwardModal(false)}
                className="p-1.5 text-[#4A6355] hover:text-[#0F2419] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {forwardResult ? (
              <div className="space-y-4">
                <p className="text-sm text-[#4A6355]">
                  Tautan tindak lanjut (berlaku 7 hari) untuk{' '}
                  <strong className="text-[#0F2419]">{forwardResult.deptName}</strong> siap dikirim:
                </p>
                <div className="p-3 rounded-xl bg-[#F7FAF8] border border-[#D4E2DA] text-xs font-mono break-all text-[#0F2419]">
                  {forwardResult.followupUrl}
                </div>
                <div className="flex flex-col gap-2.5">
                  <a
                    href={forwardResult.waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold hover:bg-[#09442B]"
                  >
                    Buka Tautan WhatsApp (wa.me)
                    <ArrowUpRight className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(forwardResult.followupUrl);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 2000);
                    }}
                    className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-[#D4E2DA] text-sm font-semibold text-[#0F2419] cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-[#0D5C3B]" /> : <Copy className="w-4 h-4" />}
                    {copiedLink ? 'Tautan Tersalin' : 'Salin Tautan Tindak Lanjut'}
                  </button>
                </div>
              </div>
            ) : unitDepartments.length === 0 ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-[#F7FAF8] border border-[#E2EBE6] text-sm text-[#4A6355] space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-[#0F2419]">
                    <Building2 className="w-4 h-4 text-[#0D5C3B]" />
                    Belum ada bagian tujuan untuk Unit {selectedReport.unitId}
                  </div>
                  <p className="text-xs leading-relaxed">
                    Admin unit tetap dapat menangani laporan ini secara langsung melalui form pembaruan
                    status &amp; tanggapan publik, atau hubungi Admin Yayasan untuk menambahkan bagian
                    tujuan di menu Pengaturan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowForwardModal(false)}
                  className="w-full min-h-[44px] rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold cursor-pointer"
                >
                  Tangani Sendiri
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-[#0F2419] mb-1.5">
                    Pilih Bagian Tujuan (Unit {selectedReport.unitId})
                  </label>
                  <select
                    value={selectedDeptId}
                    onChange={(e) => setSelectedDeptId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D4E2DA] text-sm"
                  >
                    {unitDepartments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nama} ({d.noWa})
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-xs text-[#4A6355]">
                  Sistem akan membuat token tindak lanjut acak berlaku 7 hari dan menyiapkan pesan
                  WhatsApp berisi ringkasan laporan serta kontak pelapor.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowForwardModal(false)}
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D4E2DA] text-sm font-semibold text-[#4A6355] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={forwarding}
                    onClick={() => void handleForwardToDepartment()}
                    className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold cursor-pointer"
                  >
                    {forwarding && <Loader2 className="w-4 h-4 animate-spin" />}
                    Buat Tautan &amp; Teruskan
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Eskalasi ke Yayasan */}
      {showEscalateModal && selectedReport && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 border border-[#E2EBE6] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F2419]">Eskalasi ke Yayasan</h3>
              <button
                type="button"
                onClick={() => setShowEscalateModal(false)}
                className="p-1.5 text-[#4A6355] hover:text-[#0F2419] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-[#4A6355]">
              Jelaskan alasan mengapa tiket <strong className="font-mono">{selectedReport.ticketCode}</strong> perlu ditangani atau dipantau langsung oleh Admin Yayasan.
            </p>
            <textarea
              rows={3}
              value={escalateReason}
              onChange={(e) => setEscalateReason(e.target.value)}
              maxLength={500}
              placeholder="Contoh: Membutuhkan persetujuan anggaran perbaikan fasilitas dari pengurus yayasan..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DA] text-sm focus:outline-none focus:border-[#0D5C3B]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEscalateModal(false)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D4E2DA] text-sm font-semibold text-[#4A6355] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={escalating || escalateReason.trim().length < 5}
                onClick={() => void handleEscalate()}
                className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-xl bg-amber-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                {escalating && <Loader2 className="w-4 h-4 animate-spin" />}
                Kirim Eskalasi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
