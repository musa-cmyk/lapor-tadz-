import { APLIKASI } from '../standar/config';

export function TentangPage() {
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
      <div className="bg-white border border-[#E2EBE6] rounded-3xl p-6 sm:p-8 space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F2419]">{APLIKASI.nama}</h1>
          <p className="text-sm text-[#4A6355] mt-1">Versi {APLIKASI.versi} · Yayasan Al Madinah</p>
        </div>
        <p className="text-sm text-[#4A6355] leading-relaxed">
          Kanal pengaduan, masukan, dan apresiasi bagi wali murid dan guru. Isi laporan hanya dibaca admin
          dan bagian yang menanganinya. Aplikasi ini bukan saluran darurat: bila keselamatan anak terancam,
          hubungi sekolah secara langsung.
        </p>
        <div className="pt-4 border-t border-[#E2EBE6] text-sm text-[#0F2419] space-y-1">
          <p className="font-semibold">{APLIKASI.atribusi}</p>
          <a href={APLIKASI.repo} target="_blank" rel="noopener noreferrer" className="text-[#0D5C3B] font-medium break-all">
            {APLIKASI.repo.replace('https://', '')}
          </a>
        </div>
      </div>
    </div>
  );
}
