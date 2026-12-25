// Kode yang dipegang pelapor dan bagian tujuan. Database hanya menyimpan sidiknya (SHA-256).

// Tanpa 0/O, 1/I/L, supaya tidak salah baca saat disalin dari kertas atau layar.
const HURUF = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function acak(panjang: number): string {
  let hasil = '';
  while (hasil.length < panjang) {
    for (const b of crypto.getRandomValues(new Uint8Array(panjang * 2))) {
      // Buang nilai di luar kelipatan supaya setiap huruf berpeluang sama.
      if (b < 256 - (256 % HURUF.length) && hasil.length < panjang) hasil += HURUF[b % HURUF.length];
    }
  }
  return hasil;
}

export async function sidik(teks: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(teks));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function buatKodeTiket(unitId: string, waktuMs: number): string {
  const unit = unitId.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'UMUM';
  const d = new Date(waktuMs);
  const bulan = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, '0')}`;
  return `LT-${unit}-${bulan}-${acak(5)}`;
}

/** 8 huruf/angka acak, ditulis XXXX-XXXX. */
export function buatKodeRahasia(): string {
  return `${acak(4)}-${acak(4)}`;
}

export function rapikanKodeRahasia(teks: string): string {
  const bersih = teks.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return bersih.length > 4 ? `${bersih.slice(0, 4)}-${bersih.slice(4)}` : bersih;
}

export function kodeRahasiaLengkap(teks: string): boolean {
  return /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(teks);
}

export function hitungKunciStatus(kodeTiket: string, kodeRahasia: string): Promise<string> {
  return sidik(`${kodeTiket.trim().toUpperCase()}|${rapikanKodeRahasia(kodeRahasia)}`);
}

export function buatToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function buatId(awalan: string): string {
  return `${awalan}_${buatToken().slice(0, 20)}`;
}

/** Jam server, supaya batas tanggapan tidak ikut salah bila jam di HP pelapor salah. */
export async function ambilWaktu(): Promise<number> {
  try {
    const res = await fetch('/api/waktu', { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    const { nowMs } = (await res.json()) as { nowMs: unknown };
    if (typeof nowMs === 'number') return nowMs;
  } catch {
    // Pakai jam perangkat.
  }
  return Date.now();
}
