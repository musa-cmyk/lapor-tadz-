import bawaan from '../../meta/info.json';
import { APLIKASI } from './config';

export interface Pengumuman {
  id: string;
  type: 'info' | 'update' | 'penting';
  title: string;
  body: string;
  url?: string;
  date: string;
  pinned?: boolean;
}

const ENAM_JAM_MS = 6 * 60 * 60 * 1000;
const KUNCI_CACHE = 'lapor-tadz:info';
const KUNCI_DIBACA = 'lapor-tadz:dibaca';

// Penyimpanan browser bisa dimatikan pengguna; aplikasi tetap harus jalan.
function baca<T>(kunci: string, cadangan: T): T {
  try {
    return (JSON.parse(localStorage.getItem(kunci) ?? 'null') as T) ?? cadangan;
  } catch {
    return cadangan;
  }
}
function simpan(kunci: string, nilai: unknown): void {
  try {
    localStorage.setItem(kunci, JSON.stringify(nilai));
  } catch {
    // Abaikan.
  }
}

function rapikan(data: unknown): Pengumuman[] {
  const daftar = (data as { announcements?: unknown })?.announcements;
  if (!Array.isArray(daftar)) return [];
  return (daftar as Pengumuman[])
    .filter((p) => p && typeof p.id === 'string' && typeof p.title === 'string' && typeof p.body === 'string')
    .map((p) => ({ ...p, url: typeof p.url === 'string' && p.url.startsWith('https://') ? p.url : undefined }))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || String(b.date).localeCompare(String(a.date)));
}

/** Paling sering sekali per 6 jam. Bila gagal, diam saja dan pakai data terakhir. */
export async function ambilPengumuman(paksa = false): Promise<Pengumuman[]> {
  const cache = baca<{ waktu: number; data: unknown } | null>(KUNCI_CACHE, null);
  if (!paksa && cache && Date.now() - cache.waktu < ENAM_JAM_MS) return rapikan(cache.data);
  try {
    const res = await fetch(APLIKASI.infoUrl, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error(String(res.status));
    const data: unknown = await res.json();
    simpan(KUNCI_CACHE, { waktu: Date.now(), data });
    return rapikan(data);
  } catch {
    return rapikan(cache?.data ?? bawaan);
  }
}

export const sudahDibaca = (): string[] => baca<string[]>(KUNCI_DIBACA, []);
export const tandaiDibaca = (id: string[]): void => simpan(KUNCI_DIBACA, id);
