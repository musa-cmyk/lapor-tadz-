import { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Clock,
  FilePlus2,
  Lock,
  SearchCheck,
  ShieldCheck,
} from 'lucide-react';
import type { UnitItem } from '../types';

interface HomePageProps {
  units: UnitItem[];
  onNavigate: (path: string) => void;
}

export function HomePage({ units, onNavigate }: HomePageProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 space-y-10">
      {/* Hero Section */}
      <section className="bg-white border border-[#E2EBE6] rounded-3xl overflow-hidden shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
            <p className="text-xs sm:text-sm font-semibold text-[#0D5C3B] mb-2">
              Yayasan Al Madinah · Unit KB, TK, SD, SMP &amp; MA
            </p>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-[#0F2419] leading-tight tracking-tight [text-wrap:balance] mb-4">
              Sampaikan Laporan dan Aspirasi Anda dengan Terarah
            </h1>
            <p className="text-sm sm:text-base text-[#4A6355] leading-relaxed max-w-xl mb-6">
              Kanal resmi bagi wali murid dan guru Yayasan Al Madinah untuk menyampaikan pengaduan,
              masukan layanan, maupun apresiasi secara langsung tanpa perlu membuat akun.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-7">
              <button
                type="button"
                onClick={() => onNavigate('/lapor')}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-2xl bg-[#0D5C3B] text-white text-sm font-semibold hover:bg-[#09442B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                Buat Laporan
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/status')}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-2xl bg-[#EFF5F1] text-[#0D5C3B] border border-[#CBE0D4] text-sm font-semibold hover:bg-[#E2EFE8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SearchCheck className="w-4 h-4" />
                Cek Status
              </button>
            </div>

            <div className="pt-5 border-t border-[#E2EBE6]">
              <p className="text-xs font-medium text-[#4A6355] mb-2.5">
                Pilih cepat unit sekolah untuk melapor:
              </p>
              <div className="flex flex-wrap gap-2">
                {units.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => onNavigate(`/lapor?unit=${encodeURIComponent(u.kode)}`)}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#D4E2DA] bg-white text-xs sm:text-sm font-semibold text-[#0F2419] hover:border-[#0D5C3B] hover:text-[#0D5C3B] hover:bg-[#F3F9F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Unit {u.kode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[220px] sm:min-h-[280px] bg-[#E8F3ED]">
            {!imgError ? (
              <img
                src="/src/assets/images/al_madinah_campus_hero_1796779264462.jpg"
                alt="Lingkungan kampus sekolah Yayasan Al Madinah yang asri dan bersih"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover lg:absolute lg:inset-0"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#0D5C3B] to-[#147A50] text-white">
                <Building2 className="w-12 h-12 mb-3 opacity-90" />
                <p className="font-display font-bold text-lg">Yayasan Al Madinah</p>
                <p className="text-xs text-white/80 mt-1">KB · TK · SD · SMP · MA</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Standar Pelayanan / Batas Tanggapan */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2EBE6] rounded-2xl p-5">
          <div className="w-10 h-10 rounded-xl bg-[#E8F3ED] text-[#0D5C3B] flex items-center justify-center mb-3">
            <Clock className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-[#0F2419] mb-1">Komitmen Batas Tanggapan</h2>
          <p className="text-sm text-[#4A6355] leading-relaxed">
            Prioritas Darurat ditanggapi maksimal 1 hari, Tinggi 2 hari kerja, dan Normal 3 hari kerja.
          </p>
        </div>

        <div className="bg-white border border-[#E2EBE6] rounded-2xl p-5">
          <div className="w-10 h-10 rounded-xl bg-[#E8F3ED] text-[#0D5C3B] flex items-center justify-center mb-3">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-[#0F2419] mb-1">Privasi Terjaga dengan Kode Rahasia</h2>
          <p className="text-sm text-[#4A6355] leading-relaxed">
            Status laporan hanya bisa dibuka dengan Kode Tiket dan Kode Rahasia milik Anda. Isi laporan hanya dibaca admin dan bagian yang menanganinya.
          </p>
        </div>

        <div className="bg-white border border-[#E2EBE6] rounded-2xl p-5">
          <div className="w-10 h-10 rounded-xl bg-[#E8F3ED] text-[#0D5C3B] flex items-center justify-center mb-3">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-[#0F2419] mb-1">Pantau Hingga Tuntas</h2>
          <p className="text-sm text-[#4A6355] leading-relaxed">
            Lacak perkembangan di linimasa, jawab permintaan informasi tambahan, dan beri nilai layanan setelah selesai.
          </p>
        </div>
      </section>

      {/* Alur 3 Langkah */}
      <section className="bg-white border border-[#E2EBE6] rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#0F2419]">Alur Pelaporan Mudah</h2>
            <p className="text-sm text-[#4A6355] mt-1">
              Tiga langkah singkat tanpa login untuk menyampaikan laporan ke unit sekolah Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/lapor')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D5C3B] hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            Mulai buat laporan <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-1.5">
            <span className="text-xs font-mono font-semibold text-[#0D5C3B] tabular-nums">01</span>
            <h3 className="text-base font-bold text-[#0F2419]">Isi Identitas &amp; Kronologi</h3>
            <p className="text-sm text-[#4A6355] leading-relaxed">
              Lengkapi nama, peran wali murid atau guru, unit, kelas, nomor WhatsApp, serta kronologi dan foto pendukung.
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-mono font-semibold text-[#0D5C3B] tabular-nums">02</span>
            <h3 className="text-base font-bold text-[#0F2419]">Simpan Kode Tiket &amp; Kode Rahasia</h3>
            <p className="text-sm text-[#4A6355] leading-relaxed">
              Setelah terkirim, Anda menerima kode tiket dan kode rahasia. Simpan keduanya untuk mengecek perkembangan laporan.
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-mono font-semibold text-[#0D5C3B] tabular-nums">03</span>
            <h3 className="text-base font-bold text-[#0F2419]">Cek Status &amp; Beri Penilaian</h3>
            <p className="text-sm text-[#4A6355] leading-relaxed">
              Pantau tanggapan unit, balas bila ada permintaan info tambahan, dan berikan penilaian 1–5 setelah laporan selesai.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
