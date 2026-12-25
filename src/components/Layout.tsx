import type { ReactNode } from 'react';
import { Lonceng } from '../standar/Lonceng';
import { APLIKASI } from '../standar/config';
import { FilePlus2, Home, SearchCheck, Shield } from 'lucide-react';

interface PublicLayoutProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  children: ReactNode;
}

export function PublicLayout({ currentPath, onNavigate, children }: PublicLayoutProps) {
  const navItems = [
    { label: 'Beranda', path: '/', icon: Home },
    { label: 'Buat Laporan', path: '/lapor', icon: FilePlus2 },
    { label: 'Cek Status', path: '/status', icon: SearchCheck },
    { label: 'Panel Admin', path: '/admin', icon: Shield },
  ];

  const isActive = (path: string) => {
    if (path === '/') return currentPath === '/';
    return currentPath.startsWith(path);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAF8] text-[#0F2419]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2EBE6]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="text-lg sm:text-xl font-extrabold tracking-tight text-[#0D5C3B] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0D5C3B] rounded-lg"
          >
            Lapor tadz!
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4A6355]">
            {navItems.map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => onNavigate(item.path)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  isActive(item.path)
                    ? 'border-[#0D5C3B] text-[#0D5C3B] font-semibold'
                    : 'border-transparent hover:text-[#0F2419]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Lonceng />
            <button
              type="button"
              onClick={() => onNavigate('/lapor')}
              className="px-4 py-2 min-h-[40px] rounded-xl bg-[#0D5C3B] text-white text-xs sm:text-sm font-semibold hover:bg-[#09442B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Buat Laporan
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 pb-8 md:pb-12">{children}</main>

      <button
        type="button"
        onClick={() => onNavigate('/tentang')}
        className="md:hidden pb-20 text-center text-xs text-[#4A6355] cursor-pointer"
      >
        {APLIKASI.atribusi}
      </button>

      <footer className="hidden md:block border-t border-[#E2EBE6] bg-white">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#4A6355]">
          <p>Yayasan Al Madinah · Layanan Pengaduan &amp; Aspirasi Unit KB, TK, SD, SMP, dan MA</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onNavigate('/lapor')}
              className="hover:text-[#0D5C3B] cursor-pointer"
            >
              Formulir Laporan
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/status')}
              className="hover:text-[#0D5C3B] cursor-pointer"
            >
              Lacak Tiket
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="hover:text-[#0D5C3B] cursor-pointer"
            >
              Masuk Admin
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/tentang')}
              className="hover:text-[#0D5C3B] cursor-pointer"
            >
              {APLIKASI.atribusi}
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (within 15% sticky height cap) */}
      <nav
        aria-label="Navigasi seluler"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E2EBE6]"
      >
        <div className="grid grid-cols-4 h-14">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => onNavigate(item.path)}
                className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-[#0D5C3B] font-semibold' : 'text-[#4A6355]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-[76px]">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
