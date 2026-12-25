import { useEffect, useRef, useState } from 'react';
import { Bell, RefreshCw } from 'lucide-react';
import { ambilPengumuman, sudahDibaca, tandaiDibaca, type Pengumuman } from './info';

export function Lonceng() {
  const [daftar, setDaftar] = useState<Pengumuman[]>([]);
  const [dibaca, setDibaca] = useState<string[]>(sudahDibaca);
  const [buka, setBuka] = useState(false);
  const [memeriksa, setMemeriksa] = useState(false);
  const wadah = useRef<HTMLDivElement>(null);
  const belum = daftar.filter((p) => !dibaca.includes(p.id)).length;

  useEffect(() => {
    void ambilPengumuman().then(setDaftar);
  }, []);

  useEffect(() => {
    if (!buka) return;
    const tutup = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !wadah.current?.contains(e.target as Node)) setBuka(false);
    };
    document.addEventListener('mousedown', tutup);
    document.addEventListener('keydown', tutup);
    return () => {
      document.removeEventListener('mousedown', tutup);
      document.removeEventListener('keydown', tutup);
    };
  }, [buka]);

  function klik() {
    if (!buka) {
      const semua = [...new Set([...dibaca, ...daftar.map((p) => p.id)])];
      tandaiDibaca(semua);
      setDibaca(semua);
    }
    setBuka(!buka);
  }

  async function periksa() {
    setMemeriksa(true);
    setDaftar(await ambilPengumuman(true));
    setMemeriksa(false);
  }

  return (
    <div ref={wadah} className="relative">
      <button
        type="button"
        onClick={klik}
        aria-expanded={buka}
        aria-label={belum > 0 ? `Pemberitahuan, ${belum} belum dibaca` : 'Pemberitahuan'}
        className="relative w-10 h-10 rounded-xl flex items-center justify-center text-[#4A6355] hover:bg-[#EFF5F1] hover:text-[#0D5C3B] cursor-pointer"
      >
        <Bell className="w-5 h-5" />
        {belum > 0 && (
          <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold leading-4 text-center">
            {belum}
          </span>
        )}
      </button>
      {buka && (
        <div className="fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-16 sm:top-12 sm:w-80 z-50 bg-white border border-[#D4E2DA] rounded-2xl shadow-lg overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#E2EBE6]">
            <h2 className="text-sm font-bold text-[#0F2419]">Pemberitahuan</h2>
            <button
              type="button"
              disabled={memeriksa}
              onClick={() => void periksa()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D5C3B] cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${memeriksa ? 'animate-spin' : ''}`} />
              Periksa sekarang
            </button>
          </div>
          <ul className="max-h-80 overflow-y-auto divide-y divide-[#EFF5F1]">
            {daftar.length === 0 && <li className="p-4 text-sm text-[#4A6355]">Belum ada pemberitahuan.</li>}
            {daftar.map((p) => (
              <li key={p.id} className="p-4">
                <p className="text-sm font-semibold text-[#0F2419]">{p.title}</p>
                <p className="text-xs text-[#4A6355] leading-relaxed mt-1">{p.body}</p>
                <p className="text-[11px] text-[#4A6355] mt-1.5 tabular-nums">
                  {p.date}
                  {p.url && (
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="ml-3 font-semibold text-[#0D5C3B]">
                      Buka
                    </a>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
