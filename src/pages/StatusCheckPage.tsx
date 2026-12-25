import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  MessageSquarePlus,
  SearchCheck,
  Star,
} from 'lucide-react';
import {
  formatTanggalId,
  formatWaktuId,
  isReportOverdue,
  type PublicReportStatusView,
} from '../types';
import { PriorityIndicator, StatusIndicator } from '../components/StatusBadge';
import { createPublicSubmissionInFirestore } from '../services/firestoreService';

export function StatusCheckPage() {
  const [ticketCode, setTicketCode] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [report, setReport] = useState<PublicReportStatusView | null>(null);

  // Reply when status === 'Perlu info'
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);
  const [replySuccess, setReplySuccess] = useState('');

  // Rating when status === 'Selesai'
  const [ratingVal, setRatingVal] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const [ratingSuccess, setRatingSuccess] = useState('');

  async function handleCheck(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setReplySuccess('');
    setRatingSuccess('');
    setLoading(true);
    try {
      const res = await fetch('/api/status/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketCode: ticketCode.trim().toUpperCase(),
          pin: pin.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReport(null);
        throw new Error(data.error || 'Gagal memeriksa status laporan.');
      }
      setReport(data.report as PublicReportStatusView);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memeriksa status.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendReply(e: FormEvent) {
    e.preventDefault();
    if (!report) return;
    setErrorMsg('');
    setReplySuccess('');
    setReplying(true);
    try {
      const res = await fetch('/api/status/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketCode: report.ticketCode,
          pin: pin.trim(),
          pesan: replyText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengirim balasan.');
      }

      await createPublicSubmissionInFirestore(data.reportId, data.submissionId, {
        jenis: 'balasan_pelapor',
        oleh: data.pelaporNama || 'Pelapor',
        pesan: replyText.trim(),
        rating: 0,
        lampiranCount: 0,
      });

      setReport(data.report as PublicReportStatusView);
      setReplyText('');
      setReplySuccess('Informasi tambahan berhasil dikirim ke admin unit.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim balasan.');
    } finally {
      setReplying(false);
    }
  }

  async function handleSendRating(e: FormEvent) {
    e.preventDefault();
    if (!report) return;
    setErrorMsg('');
    setRatingSuccess('');
    setRatingSubmitting(true);
    try {
      const res = await fetch('/api/status/rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketCode: report.ticketCode,
          pin: pin.trim(),
          rating: ratingVal,
          comment: ratingComment.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan penilaian.');
      }

      await createPublicSubmissionInFirestore(data.reportId, data.submissionId, {
        jenis: 'penilaian_pelapor',
        oleh: data.pelaporNama || 'Pelapor',
        pesan: ratingComment.trim(),
        rating: ratingVal,
        lampiranCount: 0,
      });

      setReport(data.report as PublicReportStatusView);
      setRatingSuccess('Jazakumullahu khairan. Penilaian Anda telah tersimpan.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim penilaian.');
    } finally {
      setRatingSubmitting(false);
    }
  }

  const overdue = report ? isReportOverdue(report.status, report.slaDeadlineMs) : false;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F2419]">Cek Status Laporan</h1>
        <p className="text-sm text-[#4A6355] mt-1">
          Masukkan Kode Tiket dan PIN 4 digit untuk melihat linimasa penanganan dan tanggapan resmi sekolah.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleCheck(e)}
        className="bg-white border border-[#E2EBE6] rounded-3xl p-5 sm:p-6 shadow-xs space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-7">
            <label className="block text-sm font-semibold text-[#0F2419] mb-1.5" htmlFor="ticketCode">
              Kode Tiket
            </label>
            <input
              id="ticketCode"
              type="text"
              required
              value={ticketCode}
              onChange={(e) => setTicketCode(e.target.value.toUpperCase())}
              placeholder="LT-SD-2612-0001"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D4E2DA] bg-white font-mono text-sm uppercase focus:outline-none focus:border-[#0D5C3B]"
            />
          </div>

          <div className="sm:col-span-5">
            <label className="block text-sm font-semibold text-[#0F2419] mb-1.5" htmlFor="pinCode">
              PIN 4 Digit
            </label>
            <input
              id="pinCode"
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D4E2DA] bg-white font-mono text-sm tracking-widest focus:outline-none focus:border-[#0D5C3B]"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="inline-flex items-center gap-1.5 text-xs text-[#4A6355]">
            <Lock className="w-3.5 h-3.5 text-[#0D5C3B]" />
            Keamanan terjaga: maksimal 5 kali percobaan PIN salah per jam.
          </p>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold hover:bg-[#09442B] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <SearchCheck className="w-4 h-4" />}
            Periksa Status
          </button>
        </div>
      </form>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-800"
        >
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {report && (
        <div className="space-y-5">
          {/* Header Ringkasan Tiket */}
          <div
            className={`bg-white border rounded-3xl p-5 sm:p-6 shadow-xs ${
              overdue ? 'border-red-300 bg-red-50/30' : 'border-[#E2EBE6]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2 text-xs text-[#4A6355]">
                <span className="font-mono font-semibold text-[#0F2419] tabular-nums">
                  {report.ticketCode}
                </span>
                <span aria-hidden="true">·</span>
                <span>Unit {report.unitId}</span>
                <span aria-hidden="true">·</span>
                <span>Kelas {report.kelas}</span>
              </div>
              <div className="flex items-center gap-2">
                <PriorityIndicator prioritas={report.prioritas} />
                <StatusIndicator status={report.status} />
              </div>
            </div>

            <h2 className="text-xl font-bold text-[#0F2419] mb-2">{report.judul}</h2>
            <p className="text-xs sm:text-sm text-[#4A6355]">
              {report.kategori} · Kejadian: {report.tanggalKejadian} · Batas tanggapan:{' '}
              <span className={`font-semibold tabular-nums ${overdue ? 'text-red-700' : 'text-[#0F2419]'}`}>
                {formatTanggalId(report.slaDeadlineMs)}
              </span>
            </p>

            {overdue && (
              <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 bg-red-100/80 border border-red-200 px-3 py-1.5 rounded-lg">
                <AlertCircle className="w-4 h-4" />
                Melewati batas waktu tanggapan SLA
              </div>
            )}

            {report.forwardedDeptName && (
              <p className="mt-3 text-xs sm:text-sm text-[#0D5C3B] font-medium">
                Ditangani bersama bagian: {report.forwardedDeptName}
              </p>
            )}
          </div>

          {/* Tanggapan Publik */}
          <div className="bg-white border border-[#E2EBE6] rounded-3xl p-5 sm:p-6">
            <h3 className="text-base font-bold text-[#0F2419] mb-4">Tanggapan Resmi &amp; Komunikasi</h3>
            {report.tanggapanPublik.length === 0 ? (
              <p className="text-sm text-[#4A6355]">
                Belum ada tanggapan publik. Tim unit terkait sedang meninjau laporan Anda.
              </p>
            ) : (
              <div className="space-y-3">
                {report.tanggapanPublik.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-4 rounded-2xl border ${
                      msg.peran === 'Pelapor'
                        ? 'bg-[#F7FAF8] border-[#D4E2DA]'
                        : 'bg-white border-[#E2EBE6]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4A6355] mb-1.5">
                      <span className="font-semibold text-[#0F2419]">
                        {msg.pengirim} ({msg.peran})
                      </span>
                      <span className="tabular-nums">{formatWaktuId(msg.waktuMs)}</span>
                    </div>
                    <p className="text-sm text-[#0F2419] leading-relaxed whitespace-pre-line">
                      {msg.pesan}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Form Balasan jika Status === "Perlu info" */}
          {report.status === 'Perlu info' && (
            <form
              onSubmit={(e) => void handleSendReply(e)}
              className="bg-orange-50/60 border border-orange-200 rounded-3xl p-5 sm:p-6 space-y-3"
            >
              <div className="flex items-center gap-2 text-orange-900 font-bold text-base">
                <MessageSquarePlus className="w-5 h-5 text-orange-700" />
                Kirim Informasi Tambahan
              </div>
              <p className="text-xs sm:text-sm text-orange-800">
                Admin meminta informasi tambahan untuk melanjutkan penanganan laporan Anda.
              </p>
              <textarea
                rows={3}
                required
                minLength={3}
                maxLength={2000}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Tuliskan jawaban atau informasi tambahan di sini..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 bg-white text-sm focus:outline-none focus:border-[#0D5C3B]"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={replying}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold hover:bg-[#09442B] cursor-pointer"
                >
                  {replying && <Loader2 className="w-4 h-4 animate-spin" />}
                  Kirim Balasan
                </button>
              </div>
            </form>
          )}

          {replySuccess && (
            <div className="flex items-center gap-2 p-4 rounded-2xl bg-[#E8F3ED] border border-[#B7DBC7] text-sm text-[#0D5C3B] font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {replySuccess}
            </div>
          )}

          {/* Penilaian 1-5 jika Status === "Selesai" */}
          {report.status === 'Selesai' && (
            <div className="bg-white border border-[#CBE0D4] rounded-3xl p-5 sm:p-6 space-y-4">
              <h3 className="text-base font-bold text-[#0F2419]">Penilaian Layanan Penanganan</h3>
              {report.rating > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((num) => (
                      <Star
                        key={num}
                        className={`w-5 h-5 ${
                          num <= report.rating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                        }`}
                      />
                    ))}
                    <span className="ml-2 text-sm font-semibold text-[#0F2419] tabular-nums">
                      {report.rating}/5
                    </span>
                  </div>
                  {report.ratingComment && (
                    <p className="text-sm text-[#4A6355]">"{report.ratingComment}"</p>
                  )}
                </div>
              ) : (
                <form onSubmit={(e) => void handleSendRating(e)} className="space-y-3">
                  <p className="text-xs sm:text-sm text-[#4A6355]">
                    Laporan telah diselesaikan. Berikan nilai 1 sampai 5 atas pelayanan tim kami:
                  </p>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setRatingVal(num)}
                        aria-label={`Beri nilai ${num} bintang`}
                        className={`min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                          num <= ratingVal
                            ? 'bg-amber-50 border-amber-300 text-amber-500'
                            : 'bg-white border-[#D4E2DA] text-slate-300'
                        }`}
                      >
                        <Star className={`w-5 h-5 ${num <= ratingVal ? 'fill-amber-400' : ''}`} />
                      </button>
                    ))}
                    <span className="ml-2 text-sm font-semibold text-[#0F2419] tabular-nums">
                      {ratingVal} / 5
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={ratingComment}
                    onChange={(e) => setRatingComment(e.target.value)}
                    placeholder="Komentar atau saran tambahan (opsional)..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DA] bg-white text-sm focus:outline-none focus:border-[#0D5C3B]"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={ratingSubmitting}
                      className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold hover:bg-[#09442B] cursor-pointer"
                    >
                      {ratingSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      Kirim Penilaian
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {ratingSuccess && (
            <div className="flex items-center gap-2 p-4 rounded-2xl bg-[#E8F3ED] border border-[#B7DBC7] text-sm text-[#0D5C3B] font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {ratingSuccess}
            </div>
          )}

          {/* Linimasa Status */}
          <div className="bg-white border border-[#E2EBE6] rounded-3xl p-5 sm:p-6">
            <h3 className="text-base font-bold text-[#0F2419] mb-4">Linimasa Perkembangan</h3>
            <ol className="space-y-4">
              {report.linimasa.map((item) => (
                <li key={item.id} className="flex items-start gap-3 pb-4 border-b border-[#EFF5F1] last:border-b-0 last:pb-0">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#0D5C3B] mt-1.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#0F2419]">{item.judul}</span>
                      <span className="text-xs font-mono text-[#4A6355] tabular-nums">
                        {formatWaktuId(item.waktuMs)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#4A6355] mt-0.5">{item.keterangan}</p>
                    <p className="text-xs text-[#4A6355] mt-1">
                      Status: <strong className="text-[#0F2419]">{item.status}</strong> · Oleh {item.oleh}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
