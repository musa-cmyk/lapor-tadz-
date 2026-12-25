import { useMemo } from 'react';
import { Download } from 'lucide-react';
import {
  REPORT_STATUSES,
  isReportOverdue,
  type CategoryItem,
  type ReportRecord,
  type UnitItem,
} from '../types';

interface AdminRekapPageProps {
  reports: ReportRecord[];
  units: UnitItem[];
  categories: CategoryItem[];
}

function HorizontalBarGroup({
  title,
  items,
  colorClass = 'bg-[#0D5C3B]',
}: {
  title: string;
  items: Array<{ label: string; value: number }>;
  colorClass?: string;
}) {
  const maxVal = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="bg-white border border-[#E2EBE6] rounded-3xl p-5 sm:p-6 space-y-4">
      <h2 className="text-base font-bold text-[#0F2419]">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-[#4A6355]">Belum ada data laporan.</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const pct = Math.round((item.value / maxVal) * 100);
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="font-medium text-[#0F2419] truncate">{item.label}</span>
                  <span className="font-mono font-bold text-[#0F2419] tabular-nums shrink-0">
                    {item.value}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#EFF5F1] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${colorClass}`}
                    style={{ width: `${Math.max(item.value > 0 ? 4 : 0, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AdminRekapPage({ reports, units, categories }: AdminRekapPageProps) {
  const byMonth = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of reports) {
      const ym = r.tanggalKejadian?.slice(0, 7) || 'Lainnya';
      map.set(ym, (map.get(ym) || 0) + 1);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, value]) => ({ label, value }));
  }, [reports]);

  const byUnit = useMemo(() => {
    return units.map((u) => ({
      label: `Unit ${u.kode}`,
      value: reports.filter((r) => r.unitId === u.kode).length,
    }));
  }, [reports, units]);

  const byCategory = useMemo(() => {
    return categories.map((c) => ({
      label: c.nama,
      value: reports.filter((r) => r.kategori === c.nama).length,
    }));
  }, [reports, categories]);

  const byStatus = useMemo(() => {
    return REPORT_STATUSES.map((st) => ({
      label: st,
      value: reports.filter((r) => r.status === st).length,
    }));
  }, [reports]);

  const summaryMetrics = useMemo(() => {
    const total = reports.length;
    const selesai = reports.filter((r) => r.status === 'Selesai').length;
    const overdue = reports.filter((r) => isReportOverdue(r.status, r.slaDeadlineMs)).length;
    const rated = reports.filter((r) => r.rating > 0);
    const avgRating =
      rated.length > 0
        ? (rated.reduce((acc, r) => acc + r.rating, 0) / rated.length).toFixed(1)
        : '-';
    return { total, selesai, overdue, avgRating };
  }, [reports]);

  function handleExportCsv() {
    const headers = [
      'Kode Tiket',
      'Unit',
      'Kelas',
      'Nama Pelapor',
      'Peran',
      'No WA',
      'Kategori',
      'Judul',
      'Tanggal Kejadian',
      'Prioritas',
      'Status',
      'Lewat Batas SLA',
      'Bagian Tujuan',
      'Eskalasi Yayasan',
      'Nilai Kepuasan',
    ];
    const escapeCell = (val: unknown) => {
      let str = String(val ?? '').replace(/"/g, '""');
      // Isian pelapor yang diawali tanda ini bisa dijalankan Excel sebagai rumus.
      if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
      return `"${str}"`;
    };
    const rows = reports.map((r) => [
      r.ticketCode,
      r.unitId,
      r.kelas,
      r.pelaporNama,
      r.pelaporPeran,
      r.pelaporWa,
      r.kategori,
      r.judul,
      r.tanggalKejadian,
      r.prioritas,
      r.status,
      isReportOverdue(r.status, r.slaDeadlineMs) ? 'Ya' : 'Tidak',
      r.forwardedDeptName || '-',
      r.escalatedToYayasan ? 'Ya' : 'Tidak',
      r.rating > 0 ? r.rating : '-',
    ]);
    const csvContent =
      '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rekap-lapor-tadz-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2419]">Rekap &amp; Statistik</h1>
          <p className="text-sm text-[#4A6355]">
            Ringkasan laporan berdasarkan bulan, unit sekolah, kategori, dan status penyelesaian.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold hover:bg-[#09442B] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Ekspor CSV
        </button>
      </div>

      {/* KPI Ringkas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2EBE6] rounded-2xl p-4">
          <div className="text-xs font-medium text-[#4A6355]">Total Laporan</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#0F2419] mt-1">
            {summaryMetrics.total}
          </div>
        </div>
        <div className="bg-white border border-[#E2EBE6] rounded-2xl p-4">
          <div className="text-xs font-medium text-[#4A6355]">Laporan Selesai</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#0D5C3B] mt-1">
            {summaryMetrics.selesai}
          </div>
        </div>
        <div className="bg-white border border-[#E2EBE6] rounded-2xl p-4">
          <div className="text-xs font-medium text-[#4A6355]">Lewat Batas SLA</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-red-700 mt-1">
            {summaryMetrics.overdue}
          </div>
        </div>
        <div className="bg-white border border-[#E2EBE6] rounded-2xl p-4">
          <div className="text-xs font-medium text-[#4A6355]">Rata-rata Penilaian</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#0F2419] mt-1">
            {summaryMetrics.avgRating} / 5
          </div>
        </div>
      </div>

      {/* Grafik Per Bulan, Per Unit, Per Kategori, Per Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <HorizontalBarGroup title="Grafik Laporan per Bulan" items={byMonth} />
        <HorizontalBarGroup title="Grafik Laporan per Unit" items={byUnit} />
        <HorizontalBarGroup title="Grafik Laporan per Kategori" items={byCategory} />
        <HorizontalBarGroup title="Grafik Laporan per Status" items={byStatus} />
      </div>
    </div>
  );
}
