import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ImagePlus,
  Loader2,
  SearchCheck,
  Trash2,
} from 'lucide-react';
import {
  REPORT_PRIORITIES,
  REPORTER_ROLES,
  type CategoryItem,
  type ReportPriority,
  type ReporterRole,
  type UnitItem,
} from '../types';
import { compressImageTo300KB, type CompressedImageResult } from '../utils/imageCompressor';
import { createPublicReportInFirestore } from '../services/firestoreService';

interface ReportFormPageProps {
  units: UnitItem[];
  categories: CategoryItem[];
  initialUnitParam: string;
  onNavigate: (path: string) => void;
}

export function ReportFormPage({
  units,
  categories,
  initialUnitParam,
  onNavigate,
}: ReportFormPageProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Langkah 1: Identitas wajib (tanpa opsi anonim)
  const [pelaporNama, setPelaporNama] = useState('');
  const [pelaporPeran, setPelaporPeran] = useState<ReporterRole>('Wali Murid');
  const [unitId, setUnitId] = useState('');
  const [kelas, setKelas] = useState('');
  const [pelaporWa, setPelaporWa] = useState('');

  // Langkah 2: Detail laporan
  const [kategori, setKategori] = useState('');
  const [judul, setJudul] = useState('');
  const [kronologi, setKronologi] = useState('');
  const [tanggalKejadian, setTanggalKejadian] = useState(
    () => new Date().toISOString().slice(0, 10),
  );
  const [prioritas, setPrioritas] = useState<ReportPriority>('Normal');

  // Langkah 3: Lampiran maks 3 foto <= 300 KB + persetujuan privasi
  const [attachments, setAttachments] = useState<CompressedImageResult[]>([]);
  const [compressing, setCompressing] = useState(false);
  const [persetujuanPrivasi, setPersetujuanPrivasi] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<{
    ticketCode: string;
    pin: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'pin' | 'both' | null>(null);

  useEffect(() => {
    if (units.length === 0) return;
    const paramUpper = initialUnitParam.trim().toUpperCase();
    const matched = units.find((u) => u.kode.toUpperCase() === paramUpper);
    if (matched) {
      setUnitId(matched.kode);
    } else if (!unitId) {
      setUnitId(units[0].kode);
    }
  }, [initialUnitParam, units, unitId]);

  useEffect(() => {
    if (categories.length > 0 && !kategori) {
      setKategori(categories[0].nama);
    }
  }, [categories, kategori]);

  function validateStep1(): string | null {
    if (pelaporNama.trim().length < 2) return 'Nama lengkap wajib diisi (minimal 2 karakter).';
    if (!unitId) return 'Silakan pilih unit sekolah.';
    if (kelas.trim().length < 1) return 'Kelas wajib diisi (contoh: 4A atau TK B1).';
    const waClean = pelaporWa.replace(/\s+/g, '');
    if (!/^[0-9+-]{8,25}$/.test(waClean)) {
      return 'Nomor WhatsApp wajib diisi dengan format nomor yang benar (contoh: 081234567890).';
    }
    return null;
  }

  function validateStep2(): string | null {
    if (!kategori) return 'Silakan pilih kategori laporan.';
    if (judul.trim().length < 4) return 'Judul laporan wajib diisi minimal 4 karakter.';
    if (kronologi.trim().length < 10) return 'Kronologi kejadian wajib diisi minimal 10 karakter.';
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(tanggalKejadian)) {
      return 'Tanggal kejadian wajib diisi dengan benar.';
    }
    return null;
  }

  function handleNextStep() {
    setErrorMsg('');
    if (step === 1) {
      const err = validateStep1();
      if (err) {
        setErrorMsg(err);
        return;
      }
      setStep(2);
    } else if (step === 2) {
      const err = validateStep2();
      if (err) {
        setErrorMsg(err);
        return;
      }
      setStep(3);
    }
  }

  async function handleFileSelect(files: FileList | null) {
    if (!files || files.length === 0) return;
    setErrorMsg('');
    const remainingSlots = 3 - attachments.length;
    if (remainingSlots <= 0) {
      setErrorMsg('Maksimal 3 foto lampiran per laporan.');
      return;
    }

    const toProcess = Array.from(files).slice(0, remainingSlots);
    setCompressing(true);
    try {
      const results: CompressedImageResult[] = [];
      for (const file of toProcess) {
        const compressed = await compressImageTo300KB(file);
        results.push(compressed);
      }
      setAttachments((prev) => [...prev, ...results]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses foto lampiran.');
    } finally {
      setCompressing(false);
    }
  }

  async function handleSubmitReport() {
    setErrorMsg('');
    const err1 = validateStep1();
    if (err1) {
      setStep(1);
      setErrorMsg(err1);
      return;
    }
    const err2 = validateStep2();
    if (err2) {
      setStep(2);
      setErrorMsg(err2);
      return;
    }
    if (!persetujuanPrivasi) {
      setErrorMsg('Centang persetujuan privasi terlebih dahulu sebelum mengirim laporan.');
      return;
    }

    setSubmitting(true);
    try {
      const prepRes = await fetch('/api/reports/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unitId, prioritas }),
      });
      const prepData = await prepRes.json();
      if (!prepRes.ok) {
        throw new Error(prepData.error || 'Gagal menyiapkan kode tiket.');
      }

      const nowMs = prepData.createdAtMs as number;
      const reportPayload = {
        id: prepData.reportId as string,
        ticketCode: prepData.ticketCode as string,
        pinHash: prepData.pinHash as string,
        pelaporNama: pelaporNama.trim().slice(0, 120),
        pelaporPeran,
        unitId,
        kelas: kelas.trim().slice(0, 40),
        pelaporWa: pelaporWa.trim().slice(0, 25),
        persetujuanPrivasi: true,
        kategori,
        judul: judul.trim().slice(0, 160),
        kronologi: kronologi.trim().slice(0, 4000),
        tanggalKejadian,
        status: 'Baru' as const,
        prioritas,
        slaDeadlineMs: prepData.slaDeadlineMs as number,
        lampiranCount: attachments.length,
        tanggapanPublik: [],
        catatanInternal: [],
        linimasa: [
          {
            id: `tl_${nowMs}`,
            waktuMs: nowMs,
            status: 'Baru',
            judul: 'Laporan diterima sistem',
            keterangan: `Laporan dikirim oleh ${pelaporNama.trim()} (${pelaporPeran} ${unitId} Kelas ${kelas.trim()}).`,
            oleh: 'Sistem Lapor tadz!',
          },
        ],
        escalatedToYayasan: false,
        escalationReason: '',
        forwardedDeptId: '',
        forwardedDeptName: '',
        followupTokenHash: '',
        followupExpiresAtMs: 0,
        rating: 0,
        ratingComment: '',
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      };

      await createPublicReportInFirestore(reportPayload, attachments);

      await fetch('/api/reports/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report: reportPayload }),
      });

      setSubmittedTicket({
        ticketCode: prepData.ticketCode,
        pin: prepData.pin,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Terjadi kendala saat mengirim laporan. Coba lagi.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function copyText(text: string, field: 'code' | 'pin' | 'both') {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2200);
    } catch {
      // Fallback ignored
    }
  }

  if (submittedTicket) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-8">
        <div className="bg-white border border-[#CBE0D4] rounded-3xl p-6 sm:p-8 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-[#E8F3ED] text-[#0D5C3B] flex items-center justify-center mb-4">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-[#0F2419] mb-2">
            Laporan Berhasil Dikirim
          </h1>
          <p className="text-sm text-[#4A6355] leading-relaxed mb-6">
            Simpan baik-baik <strong>Kode Tiket</strong> dan <strong>PIN 4 digit</strong> di bawah
            ini. Keduanya diperlukan untuk memantau perkembangan laporan Anda di halaman Cek Status.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
            <div className="bg-[#F7FAF8] border border-[#D4E2DA] rounded-2xl p-4">
              <p className="text-xs font-medium text-[#4A6355] mb-1">Kode Tiket</p>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-lg font-bold text-[#0F2419] tabular-nums">
                  {submittedTicket.ticketCode}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(submittedTicket.ticketCode, 'code')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#D4E2DA] text-xs font-semibold text-[#0D5C3B] hover:bg-[#EFF5F1] cursor-pointer"
                >
                  {copiedField === 'code' ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Salin
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="bg-[#F7FAF8] border border-[#D4E2DA] rounded-2xl p-4">
              <p className="text-xs font-medium text-[#4A6355] mb-1">PIN Akses (4 Digit)</p>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-2xl font-bold tracking-widest text-[#0D5C3B] tabular-nums">
                  {submittedTicket.pin}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(submittedTicket.pin, 'pin')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#D4E2DA] text-xs font-semibold text-[#0D5C3B] hover:bg-[#EFF5F1] cursor-pointer"
                >
                  {copiedField === 'pin' ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Salin
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() =>
                copyText(
                  `Kode Tiket: ${submittedTicket.ticketCode}\nPIN: ${submittedTicket.pin}`,
                  'both',
                )
              }
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#D4E2DA] bg-white text-sm font-semibold text-[#0F2419] hover:bg-[#F7FAF8] cursor-pointer"
            >
              {copiedField === 'both' ? (
                <>
                  <Check className="w-4 h-4 text-[#0D5C3B]" /> Kode &amp; PIN Tersalin
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#0D5C3B]" /> Salin Kode &amp; PIN
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/status')}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold hover:bg-[#09442B] cursor-pointer"
            >
              <SearchCheck className="w-4 h-4" />
              Buka Cek Status
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F2419]">Buat Laporan</h1>
        <p className="text-sm text-[#4A6355] mt-1">
          Formulir resmi Yayasan Al Madinah · Identitas pelapor wajib diisi untuk tindak lanjut yang akurat.
        </p>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-3 gap-2 mb-6">
        {[
          { num: 1, title: '1. Identitas' },
          { num: 2, title: '2. Laporan' },
          { num: 3, title: '3. Lampiran' },
        ].map((item) => {
          const active = step === item.num;
          const completed = step > item.num;
          return (
            <button
              key={item.num}
              type="button"
              onClick={() => {
                if (item.num < step) setStep(item.num as 1 | 2 | 3);
              }}
              className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold text-left transition-colors ${
                active
                  ? 'bg-[#0D5C3B] text-white border-[#0D5C3B]'
                  : completed
                    ? 'bg-[#E8F3ED] text-[#0D5C3B] border-[#B7DBC7] cursor-pointer'
                    : 'bg-white text-[#4A6355] border-[#E2EBE6]'
              }`}
            >
              {item.title}
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-800"
        >
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="bg-white border border-[#E2EBE6] rounded-3xl p-5 sm:p-8 shadow-xs">
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#0F2419]">Langkah 1: Identitas Pelapor</h2>
              <p className="text-xs sm:text-sm text-[#4A6355] mt-0.5">
                Semua kolom identitas wajib diisi. Data Anda dijaga kerahasiaannya oleh admin sekolah.
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#0F2419] mb-1.5" htmlFor="pelaporNama">
                Nama Lengkap <span className="text-red-600">*</span>
              </label>
              <input
                id="pelaporNama"
                type="text"
                value={pelaporNama}
                onChange={(e) => setPelaporNama(e.target.value)}
                maxLength={120}
                placeholder="Contoh: Ibu Siti Rahmawati"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D4E2DA] bg-white text-sm focus:outline-none focus:border-[#0D5C3B]"
              />
            </div>

            <div>
              <span className="block text-sm font-semibold text-[#0F2419] mb-1.5">
                Peran Pelapor <span className="text-red-600">*</span>
              </span>
              <div className="grid grid-cols-2 gap-3">
                {REPORTER_ROLES.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setPelaporPeran(role)}
                    className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                      pelaporPeran === role
                        ? 'bg-[#E8F3ED] border-[#0D5C3B] text-[#0D5C3B]'
                        : 'bg-white border-[#D4E2DA] text-[#4A6355] hover:bg-[#F7FAF8]'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-[#0F2419] mb-1.5" htmlFor="unitId">
                  Unit Sekolah <span className="text-red-600">*</span>
                </label>
                <select
                  id="unitId"
                  value={unitId}
                  onChange={(e) => setUnitId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D4E2DA] bg-white text-sm focus:outline-none focus:border-[#0D5C3B]"
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.kode}>
                      {u.kode} — {u.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#0F2419] mb-1.5" htmlFor="kelas">
                  Kelas <span className="text-red-600">*</span>
                </label>
                <input
                  id="kelas"
                  type="text"
                  value={kelas}
                  onChange={(e) => setKelas(e.target.value)}
                  maxLength={40}
                  placeholder="Contoh: 4A / TK B2 / 8B"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D4E2DA] bg-white text-sm focus:outline-none focus:border-[#0D5C3B]"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#0F2419] mb-1.5" htmlFor="pelaporWa">
                Nomor WhatsApp Aktif <span className="text-red-600">*</span>
              </label>
              <input
                id="pelaporWa"
                type="tel"
                value={pelaporWa}
                onChange={(e) => setPelaporWa(e.target.value)}
                maxLength={25}
                placeholder="Contoh: 081234567890"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D4E2DA] bg-white text-sm font-mono focus:outline-none focus:border-[#0D5C3B]"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold hover:bg-[#09442B] cursor-pointer"
              >
                Lanjut ke Detail Laporan
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#0F2419]">Langkah 2: Isi Laporan</h2>
              <p className="text-xs sm:text-sm text-[#4A6355] mt-0.5">
                Jelaskan peristiwa atau masukan secara objektif agar unit dapat segera menindaklanjuti.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-[#0F2419] mb-1.5" htmlFor="kategori">
                  Kategori <span className="text-red-600">*</span>
                </label>
                <select
                  id="kategori"
                  value={kategori}
                  onChange={(e) => setKategori(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D4E2DA] bg-white text-sm focus:outline-none focus:border-[#0D5C3B]"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.nama}>
                      {c.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#0F2419] mb-1.5" htmlFor="tanggalKejadian">
                  Tanggal Kejadian <span className="text-red-600">*</span>
                </label>
                <input
                  id="tanggalKejadian"
                  type="date"
                  value={tanggalKejadian}
                  onChange={(e) => setTanggalKejadian(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D4E2DA] bg-white text-sm focus:outline-none focus:border-[#0D5C3B]"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#0F2419] mb-1.5" htmlFor="judul">
                Judul Singkat Laporan <span className="text-red-600">*</span>
              </label>
              <input
                id="judul"
                type="text"
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
                maxLength={160}
                placeholder="Contoh: AC ruang kelas 4A kurang dingin saat siang hari"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D4E2DA] bg-white text-sm focus:outline-none focus:border-[#0D5C3B]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#0F2419] mb-1.5" htmlFor="kronologi">
                Kronologi / Uraian Lengkap <span className="text-red-600">*</span>
              </label>
              <textarea
                id="kronologi"
                rows={5}
                value={kronologi}
                onChange={(e) => setKronologi(e.target.value)}
                maxLength={4000}
                placeholder="Tuliskan detail waktu, lokasi, pihak terkait, dan harapan tindak lanjut..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DA] bg-white text-sm leading-relaxed focus:outline-none focus:border-[#0D5C3B]"
              />
              <p className="text-xs text-[#4A6355] mt-1 tabular-nums">{kronologi.length}/4000 karakter</p>
            </div>

            <div>
              <span className="block text-sm font-semibold text-[#0F2419] mb-1.5">
                Tingkat Urgensi / Prioritas
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {REPORT_PRIORITIES.map((p) => {
                  const slaHint =
                    p === 'Darurat' ? 'Maks. 1 hari' : p === 'Tinggi' ? 'Maks. 2 hari kerja' : 'Maks. 3 hari kerja';
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPrioritas(p)}
                      className={`min-h-[48px] px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        prioritas === p
                          ? 'bg-[#E8F3ED] border-[#0D5C3B] text-[#0D5C3B]'
                          : 'bg-white border-[#D4E2DA] text-[#4A6355] hover:bg-[#F7FAF8]'
                      }`}
                    >
                      <div className="text-sm font-semibold">{p}</div>
                      <div className="text-xs opacity-80">{slaHint}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-[#D4E2DA] bg-white text-sm font-semibold text-[#4A6355] hover:bg-[#F7FAF8] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Kembali
              </button>
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold hover:bg-[#09442B] cursor-pointer"
              >
                Lanjut ke Lampiran
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#0F2419]">Langkah 3: Lampiran &amp; Persetujuan</h2>
              <p className="text-xs sm:text-sm text-[#4A6355] mt-0.5">
                Unggah maksimal 3 foto pendukung (opsional). Sistem otomatis mengompres foto menjadi maks. 300 KB.
              </p>
            </div>

            <div>
              <label
                htmlFor="fotoInput"
                className={`flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-6 text-center transition-colors ${
                  attachments.length >= 3 || compressing
                    ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                    : 'border-[#B7DBC7] bg-[#F7FAF8] hover:border-[#0D5C3B] cursor-pointer'
                }`}
              >
                {compressing ? (
                  <>
                    <Loader2 className="w-7 h-7 text-[#0D5C3B] animate-spin mb-2" />
                    <span className="text-sm font-semibold text-[#0F2419]">Mengompres foto di browser...</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="w-7 h-7 text-[#0D5C3B] mb-2" />
                    <span className="text-sm font-semibold text-[#0F2419]">
                      Pilih Foto Lampiran ({attachments.length}/3)
                    </span>
                    <span className="text-xs text-[#4A6355] mt-1">
                      Format JPG, PNG, atau WEBP · Otomatis dikompres &le; 300 KB per foto
                    </span>
                  </>
                )}
                <input
                  id="fotoInput"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={attachments.length >= 3 || compressing}
                  onChange={(e) => {
                    void handleFileSelect(e.target.files);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
              </label>

              {attachments.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
                  {attachments.map((img, idx) => (
                    <div
                      key={`${img.namaFile}-${idx}`}
                      className="border border-[#E2EBE6] rounded-2xl overflow-hidden bg-white"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.namaFile}
                        className="w-full h-32 object-cover"
                      />
                      <div className="p-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#0F2419] truncate">{img.namaFile}</p>
                          <p className="text-[11px] font-mono text-[#4A6355] tabular-nums">
                            {Math.round(img.sizeBytes / 1024)} KB
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setAttachments((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                          }
                          aria-label={`Hapus foto ${img.namaFile}`}
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Ringkasan singkat sebelum kirim */}
            <div className="bg-[#F7FAF8] border border-[#E2EBE6] rounded-2xl p-4 text-xs sm:text-sm space-y-1.5">
              <div className="font-semibold text-[#0F2419]">Ringkasan Laporan</div>
              <div className="text-[#4A6355]">
                {pelaporNama} · {pelaporPeran} · Unit {unitId} ({kelas})
              </div>
              <div className="text-[#4A6355]">
                {kategori} · Prioritas {prioritas} · Kejadian {tanggalKejadian}
              </div>
              <div className="font-medium text-[#0F2419]">{judul}</div>
            </div>

            <label className="flex items-start gap-3 p-4 rounded-2xl border border-[#D4E2DA] bg-white cursor-pointer">
              <input
                type="checkbox"
                checked={persetujuanPrivasi}
                onChange={(e) => setPersetujuanPrivasi(e.target.checked)}
                className="mt-0.5 w-5 h-5 accent-[#0D5C3B] rounded cursor-pointer shrink-0"
              />
              <span className="text-xs sm:text-sm text-[#0F2419] leading-relaxed">
                Saya menyatakan data identitas dan kronologi yang disampaikan adalah benar, serta
                menyetujui Yayasan Al Madinah memproses laporan ini secara rahasia untuk keperluan
                penanganan internal.
              </span>
            </label>

            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={submitting}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-[#D4E2DA] bg-white text-sm font-semibold text-[#4A6355] hover:bg-[#F7FAF8] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Kembali
              </button>
              <button
                type="button"
                disabled={submitting || compressing}
                onClick={() => void handleSubmitReport()}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-2.5 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold hover:bg-[#09442B] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Mengirim Laporan...
                  </>
                ) : (
                  'Kirim Laporan'
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
