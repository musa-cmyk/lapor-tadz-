import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Phone,
  Trash2,
} from 'lucide-react';
import {
  formatTanggalId,
  formatWaktuId,
  type ReportPriority,
  type ReportStatus,
  type TimelineEntry,
} from '../types';
import { PriorityIndicator, StatusIndicator } from '../components/StatusBadge';
import { compressImageTo300KB, type CompressedImageResult } from '../utils/imageCompressor';
import { createPublicSubmissionInFirestore } from '../services/firestoreService';

interface FollowupPayload {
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
  followupExpiresAtMs: number;
  linimasa: TimelineEntry[];
}

export function FollowupPage({
  token,
  onNavigate,
}: {
  token: string;
  onNavigate: (path: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [data, setData] = useState<FollowupPayload | null>(null);

  const [namaPetugas, setNamaPetugas] = useState('');
  const [tindakan, setTindakan] = useState('');
  const [attachments, setAttachments] = useState<CompressedImageResult[]>([]);
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadToken() {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await fetch(`/api/followup/${encodeURIComponent(token)}`);
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || 'Tautan tindak lanjut tidak valid.');
        }
        if (active) setData(json.followup as FollowupPayload);
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat tautan tindak lanjut.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadToken();
    return () => {
      active = false;
    };
  }, [token]);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setErrorMsg('');
    const slots = 3 - attachments.length;
    if (slots <= 0) {
      setErrorMsg('Maksimal 3 foto bukti tindak lanjut.');
      return;
    }
    setCompressing(true);
    try {
      const processed: CompressedImageResult[] = [];
      for (const f of Array.from(files).slice(0, slots)) {
        processed.push(await compressImageTo300KB(f));
      }
      setAttachments((prev) => [...prev, ...processed]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengompres foto.');
    } finally {
      setCompressing(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!data) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await fetch(`/api/followup/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          namaPetugas: namaPetugas.trim(),
          tindakan: tindakan.trim(),
          lampiranCount: attachments.length,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Gagal menyimpan tindak lanjut.');
      }

      await createPublicSubmissionInFirestore(
        json.reportId,
        json.submissionId,
        {
          jenis: 'tindak_lanjut_bagian',
          oleh: json.actorLabel,
          pesan: tindakan.trim(),
          rating: 0,
          lampiranCount: attachments.length,
        },
        data.unitId,
        attachments,
      );

      setSubmitted(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim tindak lanjut.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 pt-16 text-center text-[#4A6355]">
        <Loader2 className="w-7 h-7 animate-spin text-[#0D5C3B] mx-auto mb-3" />
        <p className="text-sm">Memverifikasi tautan tindak lanjut...</p>
      </div>
    );
  }

  if (errorMsg && !data) {
    return (
      <div className="max-w-xl mx-auto px-4 pt-12">
        <div className="bg-white border border-red-200 rounded-3xl p-6 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="text-lg font-bold text-[#0F2419]">Tautan Tidak Dapat Dibuka</h1>
          <p className="text-sm text-[#4A6355]">{errorMsg}</p>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold cursor-pointer"
          >
            Kembali ke Beranda
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  if (submitted) {
    return (
      <div className="max-w-xl mx-auto px-4 pt-12">
        <div className="bg-white border border-[#CBE0D4] rounded-3xl p-6 sm:p-8 text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-[#0D5C3B] mx-auto" />
          <h1 className="text-xl font-bold text-[#0F2419]">Tindak Lanjut Berhasil Dicatat</h1>
          <p className="text-sm text-[#4A6355]">
            Laporan tindakan dan {attachments.length} foto bukti untuk tiket{' '}
            <strong className="font-mono text-[#0F2419]">{data.ticketCode}</strong> telah diteruskan
            ke admin unit.
          </p>
        </div>
      </div>
    );
  }

  const waHref = `https://wa.me/${data.pelaporWa.replace(/[^0-9]/g, '').replace(/^0/, '62')}`;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-6">
      <div>
        <p className="text-xs font-semibold text-[#0D5C3B] mb-1">
          Tindak Lanjut Bagian Tujuan · Berlaku hingga {formatWaktuId(data.followupExpiresAtMs)}
        </p>
        <h1 className="text-2xl font-extrabold text-[#0F2419]">
          {data.forwardedDeptName || 'Bagian Tujuan'}
        </h1>
      </div>

      {/* Ringkasan Laporan */}
      <div className="bg-white border border-[#E2EBE6] rounded-3xl p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-sm font-bold text-[#0F2419] tabular-nums">
            {data.ticketCode} · Unit {data.unitId} · Kelas {data.kelas}
          </span>
          <div className="flex items-center gap-2">
            <PriorityIndicator prioritas={data.prioritas} />
            <StatusIndicator status={data.status} />
          </div>
        </div>
        <h2 className="text-lg font-bold text-[#0F2419]">{data.judul}</h2>
        <p className="text-xs text-[#4A6355]">
          {data.kategori} · Kejadian: {data.tanggalKejadian} · Batas SLA: {formatTanggalId(data.slaDeadlineMs)}
        </p>
        <p className="text-sm text-[#0F2419] leading-relaxed whitespace-pre-line bg-[#F7FAF8] p-4 rounded-2xl border border-[#E2EBE6]">
          {data.kronologi}
        </p>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div>
            <span className="text-[#4A6355]">Pelapor: </span>
            <strong className="text-[#0F2419]">
              {data.pelaporNama} ({data.pelaporPeran})
            </strong>
          </div>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E8F3ED] text-[#0D5C3B] text-xs font-semibold hover:bg-[#D5EBDF]"
          >
            <Phone className="w-3.5 h-3.5" />
            Hubungi WA {data.pelaporWa}
          </a>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2.5 p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Formulir Tindak Lanjut Tanpa Login */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white border border-[#E2EBE6] rounded-3xl p-5 sm:p-6 space-y-4"
      >
        <h3 className="text-lg font-bold text-[#0F2419]">Catat Hasil Tindak Lanjut</h3>

        <div>
          <label className="block text-sm font-semibold text-[#0F2419] mb-1.5" htmlFor="namaPetugas">
            Nama Petugas / Penanggung Jawab <span className="text-red-600">*</span>
          </label>
          <input
            id="namaPetugas"
            type="text"
            required
            minLength={2}
            maxLength={100}
            value={namaPetugas}
            onChange={(e) => setNamaPetugas(e.target.value)}
            placeholder="Contoh: Pak Budi (Sarpras SD)"
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D4E2DA] text-sm focus:outline-none focus:border-[#0D5C3B]"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-[#0F2419] mb-1.5" htmlFor="tindakan">
            Uraian Tindakan yang Dilakukan <span className="text-red-600">*</span>
          </label>
          <textarea
            id="tindakan"
            rows={4}
            required
            minLength={5}
            maxLength={2000}
            value={tindakan}
            onChange={(e) => setTindakan(e.target.value)}
            placeholder="Jelaskan langkah penanganan, pemeriksaan, atau perbaikan yang sudah dikerjakan..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DA] text-sm focus:outline-none focus:border-[#0D5C3B]"
          />
        </div>

        <div>
          <label
            htmlFor="buktiInput"
            className={`flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-5 text-center ${
              attachments.length >= 3 || compressing
                ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                : 'border-[#B7DBC7] bg-[#F7FAF8] hover:border-[#0D5C3B] cursor-pointer'
            }`}
          >
            {compressing ? (
              <Loader2 className="w-6 h-6 text-[#0D5C3B] animate-spin mb-1" />
            ) : (
              <ImagePlus className="w-6 h-6 text-[#0D5C3B] mb-1" />
            )}
            <span className="text-sm font-semibold text-[#0F2419]">
              Unggah Foto Bukti ({attachments.length}/3)
            </span>
            <span className="text-xs text-[#4A6355]">Otomatis dikompres &le; 300 KB per foto</span>
            <input
              id="buktiInput"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={attachments.length >= 3 || compressing}
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>

          {attachments.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
              {attachments.map((img, i) => (
                <div key={i} className="border border-[#E2EBE6] rounded-2xl overflow-hidden">
                  <img src={img.dataUrl} alt={img.namaFile} className="w-full h-28 object-cover" />
                  <div className="p-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[#4A6355] tabular-nums">
                      {Math.round(img.sizeBytes / 1024)} KB
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-red-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting || compressing}
            className="inline-flex items-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold hover:bg-[#09442B] cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Kirim Laporan Tindak Lanjut
          </button>
        </div>
      </form>
    </div>
  );
}
