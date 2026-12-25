import {
  OWNER_ADMIN_EMAIL,
  type AdminUser,
  type CategoryItem,
  type UnitItem,
} from '../types.ts';

export const SEED_UNITS: UnitItem[] = [
  { id: 'KB', kode: 'KB', nama: 'Kelompok Bermain (KB) Al Madinah', aktif: true, urutan: 1 },
  { id: 'TK', kode: 'TK', nama: 'Taman Kanak-Kanak (TK) Al Madinah', aktif: true, urutan: 2 },
  { id: 'SD', kode: 'SD', nama: 'Sekolah Dasar Islam Terpadu (SD) Al Madinah', aktif: true, urutan: 3 },
  { id: 'SMP', kode: 'SMP', nama: 'SMP Islam Terpadu Al Madinah', aktif: true, urutan: 4 },
  { id: 'MA', kode: 'MA', nama: 'Madrasah Aliyah (MA) Al Madinah', aktif: true, urutan: 5 },
];

export const SEED_CATEGORIES: CategoryItem[] = [
  {
    id: 'cat_pembelajaran',
    nama: 'Pembelajaran & guru',
    deskripsi: 'Kegiatan belajar mengajar, metode pengajaran, tugas, dan pendampingan guru.',
    aktif: true,
    urutan: 1,
  },
  {
    id: 'cat_perilaku',
    nama: 'Perilaku/perundungan siswa',
    deskripsi: 'Kedisiplinan, interaksi sosial siswa, perundungan, dan pembinaan karakter.',
    aktif: true,
    urutan: 2,
  },
  {
    id: 'cat_sarpras',
    nama: 'Sarana prasarana & kebersihan',
    deskripsi: 'Kondisi ruang kelas, toilet, lapangan, AC, pencahayaan, dan kebersihan lingkungan.',
    aktif: true,
    urutan: 3,
  },
  {
    id: 'cat_keuangan',
    nama: 'Keuangan & administrasi',
    deskripsi: 'SPP, daftar ulang, seragam, surat keterangan, dan layanan tata usaha.',
    aktif: true,
    urutan: 4,
  },
  {
    id: 'cat_keamanan',
    nama: 'Antar-jemput & keamanan',
    deskripsi: 'Alur penjemputan, parkir, gerbang sekolah, serta keamanan lingkungan unit.',
    aktif: true,
    urutan: 5,
  },
  {
    id: 'cat_kantin',
    nama: 'Kantin & katering',
    deskripsi: 'Kebersihan makanan, menu katering harian, alergi, dan layanan kantin.',
    aktif: true,
    urutan: 6,
  },
  {
    id: 'cat_keagamaan',
    nama: 'Keagamaan & tahfidz',
    deskripsi: 'Program tahfidz Al-Quran, pembiasaan ibadah harian, dan kegiatan keislaman.',
    aktif: true,
    urutan: 7,
  },
  {
    id: 'cat_kebijakan',
    nama: 'Kebijakan sekolah/yayasan',
    deskripsi: 'Peraturan akademik, kalender pendidikan, dan kebijakan umum Yayasan Al Madinah.',
    aktif: true,
    urutan: 8,
  },
  {
    id: 'cat_apresiasi',
    nama: 'Saran & apresiasi',
    deskripsi: 'Masukan konstruktif serta ucapan terima kasih untuk guru, staf, atau layanan unit.',
    aktif: true,
    urutan: 9,
  },
];

export const SEED_ADMINS: AdminUser[] = [
  {
    id: OWNER_ADMIN_EMAIL,
    email: OWNER_ADMIN_EMAIL,
    nama: 'Admin Yayasan Al Madinah',
    peran: 'admin_yayasan',
    unitId: '',
    aktif: true,
  },
];
