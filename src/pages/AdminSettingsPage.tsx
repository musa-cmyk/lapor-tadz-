import { useState, type FormEvent } from 'react';
import { Loader2, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import {
  OWNER_ADMIN_EMAIL,
  formatWaktuId,
  type AdminRole,
  type AdminUser,
  type AuditLogItem,
  type CategoryItem,
  type DepartmentItem,
  type ReportRecord,
  type UnitItem,
} from '../types';
import {
  bagianContoh,
  deleteAdminUser,
  deleteCategoryAdmin,
  deleteDepartmentAdmin,
  deleteUnitAdmin,
  hapusDataVersiAwal,
  laporanVersiAwal,
  saveAdminUser,
  saveCategoryAdmin,
  saveDepartmentAdmin,
  saveUnitAdmin,
} from '../services/firestoreService';

interface AdminSettingsPageProps {
  admin: AdminUser;
  reports: ReportRecord[];
  units: UnitItem[];
  categories: CategoryItem[];
  departments: DepartmentItem[];
  adminsList: AdminUser[];
  auditLogs: AuditLogItem[];
  onRefreshSettings: () => Promise<void>;
}

export function AdminSettingsPage({
  admin,
  reports,
  units,
  categories,
  departments,
  adminsList,
  auditLogs,
  onRefreshSettings,
}: AdminSettingsPageProps) {
  const [tab, setTab] = useState<'units' | 'categories' | 'departments' | 'admins' | 'logs'>('units');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [yakinHapus, setYakinHapus] = useState(false);
  const jumlahLama = reports.filter(laporanVersiAwal).length;
  const jumlahBagianContoh = departments.filter(bagianContoh).length;

  // Form states
  const [unitCode, setUnitCode] = useState('');
  const [unitName, setUnitName] = useState('');

  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  const [deptUnit, setDeptUnit] = useState(units[0]?.kode || 'SD');
  const [deptName, setDeptName] = useState('');
  const [deptWa, setDeptWa] = useState('');

  const [admEmail, setAdmEmail] = useState('');
  const [admName, setAdmName] = useState('');
  const [admRole, setAdmRole] = useState<AdminRole>('admin_unit');
  const [admUnit, setAdmUnit] = useState(units[0]?.kode || 'SD');

  if (admin.peran !== 'admin_yayasan') {
    return (
      <div className="bg-white border border-red-200 rounded-3xl p-8 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 text-red-600 mx-auto" />
        <h1 className="text-lg font-bold text-[#0F2419]">Khusus Admin Yayasan</h1>
        <p className="text-sm text-[#4A6355]">
          Hanya akun dengan peran Admin Yayasan yang dapat mengelola unit, kategori, bagian tujuan, dan akun admin.
        </p>
      </div>
    );
  }

  async function handleHapusVersiAwal() {
    setSaving(true);
    setStatusMsg('');
    try {
      await hapusDataVersiAwal(reports, departments, admin);
      setStatusMsg('Data versi awal sudah dihapus.');
      await onRefreshSettings();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Gagal menghapus data versi awal.');
    } finally {
      setYakinHapus(false);
      setSaving(false);
    }
  }

  async function handleAddUnit(e: FormEvent) {
    e.preventDefault();
    const kode = unitCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!kode || unitName.trim().length < 2) return;
    setSaving(true);
    setStatusMsg('');
    try {
      await saveUnitAdmin(
        {
          id: kode,
          kode,
          nama: unitName.trim(),
          aktif: true,
          urutan: units.length + 1,
        },
        admin,
      );
      setUnitCode('');
      setUnitName('');
      await onRefreshSettings();
      setStatusMsg(`Unit ${kode} berhasil disimpan.`);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    if (catName.trim().length < 2) return;
    setSaving(true);
    setStatusMsg('');
    try {
      const id = `cat_${Date.now()}`;
      await saveCategoryAdmin(
        {
          id,
          nama: catName.trim(),
          deskripsi: catDesc.trim(),
          aktif: true,
          urutan: categories.length + 1,
        },
        admin,
      );
      setCatName('');
      setCatDesc('');
      await onRefreshSettings();
      setStatusMsg('Kategori baru berhasil ditambahkan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddDepartment(e: FormEvent) {
    e.preventDefault();
    if (deptName.trim().length < 2 || deptWa.trim().length < 8) return;
    setSaving(true);
    setStatusMsg('');
    try {
      const id = `dept_${Date.now()}`;
      await saveDepartmentAdmin(
        {
          id,
          unitId: deptUnit,
          nama: deptName.trim(),
          noWa: deptWa.trim(),
          aktif: true,
        },
        admin,
      );
      setDeptName('');
      setDeptWa('');
      await onRefreshSettings();
      setStatusMsg('Bagian tujuan berhasil disimpan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddAdmin(e: FormEvent) {
    e.preventDefault();
    const email = admEmail.trim().toLowerCase();
    if (!email.includes('@') || admName.trim().length < 2) return;
    setSaving(true);
    setStatusMsg('');
    try {
      await saveAdminUser(
        {
          id: email,
          email,
          nama: admName.trim(),
          peran: admRole,
          unitId: admRole === 'admin_yayasan' ? '' : admUnit,
          aktif: true,
        },
        admin,
      );
      setAdmEmail('');
      setAdmName('');
      await onRefreshSettings();
      setStatusMsg(`Admin ${email} berhasil disimpan.`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2419]">Pengaturan Yayasan</h1>
        <p className="text-sm text-[#4A6355]">
          Kelola unit sekolah, kategori laporan, bagian tujuan tindak lanjut, akun admin, dan log audit.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'units', label: `Unit (${units.length})` },
          { key: 'categories', label: `Kategori (${categories.length})` },
          { key: 'departments', label: `Bagian Tujuan (${departments.length})` },
          { key: 'admins', label: `Akun Admin (${adminsList.length})` },
          { key: 'logs', label: `Log Audit (${auditLogs.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setStatusMsg('');
              setTab(t.key as typeof tab);
            }}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.key
                ? 'bg-[#0D5C3B] text-white border-[#0D5C3B]'
                : 'bg-white text-[#4A6355] border-[#E2EBE6] hover:border-[#0D5C3B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-2xl bg-[#E8F3ED] border border-[#B7DBC7] text-sm text-[#0D5C3B] font-medium">
          {statusMsg}
        </div>
      )}

      {jumlahLama + jumlahBagianContoh > 0 && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900 space-y-3">
          <p>
            Ada <strong>{jumlahLama} laporan</strong> dan <strong>{jumlahBagianContoh} bagian tujuan contoh</strong>{' '}
            dari versi awal aplikasi. Laporan itu hanya bisa dibaca, dan nomor WhatsApp bagian contohnya karangan.
            Sebaiknya dihapus sebelum aplikasi dipakai.
          </p>
          <div className="flex flex-wrap gap-2">
            {yakinHapus && (
              <button
                type="button"
                onClick={() => setYakinHapus(false)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-amber-300 bg-white font-semibold cursor-pointer"
              >
                Batal
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => (yakinHapus ? void handleHapusVersiAwal() : setYakinHapus(true))}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-700 text-white font-semibold disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Menghapus...' : yakinHapus ? 'Ya, hapus permanen' : 'Hapus data versi awal'}
            </button>
          </div>
        </div>
      )}

      {/* Tab Units */}
      {tab === 'units' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) => void handleAddUnit(e)}
            className="bg-white border border-[#E2EBE6] rounded-3xl p-5 space-y-4 h-fit"
          >
            <h2 className="text-base font-bold text-[#0F2419]">Tambah Unit Pendidikan</h2>
            <div>
              <label className="block text-xs font-semibold text-[#4A6355] mb-1">Kode Unit</label>
              <input
                type="text"
                required
                maxLength={10}
                value={unitCode}
                onChange={(e) => setUnitCode(e.target.value.toUpperCase())}
                placeholder="Misal: SD / PONDOK"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#D4E2DA] text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A6355] mb-1">Nama Unit</label>
              <input
                type="text"
                required
                maxLength={100}
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
                placeholder="Misal: SD Islam Terpadu Al Madinah"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#D4E2DA] text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Simpan Unit
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-[#E2EBE6] rounded-3xl divide-y divide-[#EFF5F1]">
            {units.map((u) => (
              <div key={u.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-sm text-[#0F2419]">
                    <span className="font-mono text-[#0D5C3B] mr-2">{u.kode}</span>
                    {u.nama}
                  </div>
                  <div className="text-xs text-[#4A6355]">
                    Status: {u.aktif ? 'Aktif' : 'Nonaktif'} · Urutan {u.urutan}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await saveUnitAdmin({ ...u, aktif: !u.aktif }, admin);
                      await onRefreshSettings();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#D4E2DA] text-xs font-semibold text-[#0F2419] cursor-pointer"
                  >
                    {u.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteUnitAdmin(u.id, admin);
                      await onRefreshSettings();
                    }}
                    aria-label={`Hapus unit ${u.kode}`}
                    className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab Categories */}
      {tab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) => void handleAddCategory(e)}
            className="bg-white border border-[#E2EBE6] rounded-3xl p-5 space-y-4 h-fit"
          >
            <h2 className="text-base font-bold text-[#0F2419]">Tambah Kategori</h2>
            <div>
              <label className="block text-xs font-semibold text-[#4A6355] mb-1">Nama Kategori</label>
              <input
                type="text"
                required
                maxLength={100}
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Misal: Ekstrakurikuler & lomba"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#D4E2DA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A6355] mb-1">Deskripsi</label>
              <textarea
                rows={3}
                maxLength={250}
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D4E2DA] text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Simpan Kategori
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-[#E2EBE6] rounded-3xl divide-y divide-[#EFF5F1]">
            {categories.map((c) => (
              <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-sm text-[#0F2419]">{c.nama}</div>
                  <div className="text-xs text-[#4A6355]">
                    {c.deskripsi || 'Tanpa deskripsi'} · {c.aktif ? 'Aktif' : 'Nonaktif'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await saveCategoryAdmin({ ...c, aktif: !c.aktif }, admin);
                      await onRefreshSettings();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#D4E2DA] text-xs font-semibold cursor-pointer"
                  >
                    {c.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteCategoryAdmin(c.id, admin);
                      await onRefreshSettings();
                    }}
                    aria-label={`Hapus kategori ${c.nama}`}
                    className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab Departments */}
      {tab === 'departments' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) => void handleAddDepartment(e)}
            className="bg-white border border-[#E2EBE6] rounded-3xl p-5 space-y-4 h-fit"
          >
            <h2 className="text-base font-bold text-[#0F2419]">Tambah Bagian Tujuan</h2>
            <div>
              <label className="block text-xs font-semibold text-[#4A6355] mb-1">Unit</label>
              <select
                value={deptUnit}
                onChange={(e) => setDeptUnit(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#D4E2DA] text-sm"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.kode}>
                    {u.kode} — {u.nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A6355] mb-1">Nama Bagian</label>
              <input
                type="text"
                required
                maxLength={100}
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="Misal: Tata Usaha SD"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#D4E2DA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A6355] mb-1">No. WhatsApp Bagian</label>
              <input
                type="tel"
                required
                maxLength={25}
                value={deptWa}
                onChange={(e) => setDeptWa(e.target.value)}
                placeholder="6281234567890"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#D4E2DA] font-mono text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Simpan Bagian
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-[#E2EBE6] rounded-3xl divide-y divide-[#EFF5F1]">
            {departments.map((d) => (
              <div key={d.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-sm text-[#0F2419]">
                    <span className="font-mono text-[#0D5C3B] mr-2">[{d.unitId}]</span>
                    {d.nama}
                  </div>
                  <div className="text-xs font-mono text-[#4A6355]">
                    WA: {d.noWa} · {d.aktif ? 'Aktif' : 'Nonaktif'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await saveDepartmentAdmin({ ...d, aktif: !d.aktif }, admin);
                      await onRefreshSettings();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#D4E2DA] text-xs font-semibold cursor-pointer"
                  >
                    {d.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDepartmentAdmin(d, admin);
                      await onRefreshSettings();
                    }}
                    aria-label={`Hapus bagian ${d.nama}`}
                    className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab Admins */}
      {tab === 'admins' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) => void handleAddAdmin(e)}
            className="bg-white border border-[#E2EBE6] rounded-3xl p-5 space-y-4 h-fit"
          >
            <h2 className="text-base font-bold text-[#0F2419]">Tambah / Perbarui Admin</h2>
            <div>
              <label className="block text-xs font-semibold text-[#4A6355] mb-1">Email Google</label>
              <input
                type="email"
                required
                maxLength={150}
                value={admEmail}
                onChange={(e) => setAdmEmail(e.target.value)}
                placeholder="admin.sd@gmail.com"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#D4E2DA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A6355] mb-1">Nama Admin</label>
              <input
                type="text"
                required
                maxLength={120}
                value={admName}
                onChange={(e) => setAdmName(e.target.value)}
                placeholder="Nama lengkap petugas"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#D4E2DA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A6355] mb-1">Peran</label>
              <select
                value={admRole}
                onChange={(e) => setAdmRole(e.target.value as AdminRole)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#D4E2DA] text-sm"
              >
                <option value="admin_unit">Admin Unit (terbatas 1 unit)</option>
                <option value="admin_yayasan">Admin Yayasan (semua unit &amp; pengaturan)</option>
              </select>
            </div>
            {admRole === 'admin_unit' && (
              <div>
                <label className="block text-xs font-semibold text-[#4A6355] mb-1">Unit</label>
                <select
                  value={admUnit}
                  onChange={(e) => setAdmUnit(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#D4E2DA] text-sm"
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.kode}>
                      {u.kode} — {u.nama}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D5C3B] text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Simpan Akun Admin
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-[#E2EBE6] rounded-3xl divide-y divide-[#EFF5F1]">
            {adminsList.map((a) => {
              const isOwner = a.email.toLowerCase() === OWNER_ADMIN_EMAIL;
              return (
                <div key={a.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-bold text-sm text-[#0F2419]">{a.nama}</div>
                    <div className="text-xs text-[#4A6355]">
                      {a.email} ·{' '}
                      <strong className="text-[#0D5C3B]">
                        {a.peran === 'admin_yayasan' ? 'Admin Yayasan' : `Admin Unit ${a.unitId}`}
                      </strong>{' '}
                      · {a.aktif ? 'Aktif' : 'Nonaktif'}
                    </div>
                  </div>
                  {!isOwner && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await saveAdminUser({ ...a, aktif: !a.aktif }, admin);
                          await onRefreshSettings();
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#D4E2DA] text-xs font-semibold cursor-pointer"
                      >
                        {a.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteAdminUser(a.id, admin);
                          await onRefreshSettings();
                        }}
                        aria-label={`Hapus admin ${a.email}`}
                        className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab Audit Logs */}
      {tab === 'logs' && (
        <div className="bg-white border border-[#E2EBE6] rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2EBE6]">
            <h2 className="text-base font-bold text-[#0F2419]">Riwayat Log Audit</h2>
          </div>
          {auditLogs.length === 0 ? (
            <p className="p-6 text-sm text-[#4A6355]">Belum ada catatan audit.</p>
          ) : (
            <div className="divide-y divide-[#EFF5F1]">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-4 text-xs sm:text-sm space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#0F2419]">
                      {log.aksi} {log.unitId ? `· Unit ${log.unitId}` : ''}
                    </span>
                    <span className="font-mono text-xs text-[#4A6355] tabular-nums">
                      {log.createdAtMs ? formatWaktuId(log.createdAtMs) : '-'}
                    </span>
                  </div>
                  <p className="text-[#4A6355]">{log.detail}</p>
                  <p className="text-xs text-[#4A6355]">
                    Oleh: {log.aktorNama} ({log.aktorEmail})
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
