import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  AlertCircle,
  BarChart3,
  FileText,
  Home,
  Loader2,
  LogOut,
  RefreshCw,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  type AdminUser,
  type AuditLogItem,
  type CategoryItem,
  type DepartmentItem,
  type ReportRecord,
  type UnitItem,
} from '../types';
import {
  checkAdminAuthorization,
  fetchAdminReports,
  fetchAdminsList,
  fetchAllCategoriesAdmin,
  fetchAllUnitsAdmin,
  fetchAuditLogs,
  fetchDepartmentsAdmin,
  reconcilePendingSubmissions,
  seedInitialFirestoreDataIfEmpty,
} from '../services/firestoreService';
import { AdminDashboardPage } from './AdminDashboardPage';
import { AdminRekapPage } from './AdminRekapPage';
import { AdminSettingsPage } from './AdminSettingsPage';

interface AdminPortalProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function AdminPortal({ currentPath, onNavigate }: AdminPortalProps) {
  const [authReady, setAuthReady] = useState(false);
  const [adminProfile, setAdminProfile] = useState<AdminUser | null>(null);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [loadingData, setLoadingData] = useState(false);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [units, setUnits] = useState<UnitItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [adminsList, setAdminsList] = useState<AdminUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  const syncWithServer = useCallback(async (reps: ReportRecord[]) => {
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) return null;
    const res = await fetch('/api/admin/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ reports: reps }),
    });
    if (!res.ok) return null;
    return res.json();
  }, []);

  const loadWorkspaceData = useCallback(
    async (profile: AdminUser) => {
      setLoadingData(true);
      try {
        const idToken = await auth.currentUser?.getIdToken();
        let syncInfo: {
          sampleReports?: ReportRecord[];
          pendingSubmissions?: Record<string, Array<{
            id: string;
            reportId: string;
            jenis: 'balasan_pelapor' | 'penilaian_pelapor' | 'tindak_lanjut_bagian';
            oleh: string;
            pesan: string;
            rating: number;
            lampiranCount: number;
            waktuMs: number;
          }>>;
        } | null = null;

        if (idToken) {
          const res = await fetch('/api/admin/sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ reports: [] }),
          });
          if (res.ok) syncInfo = await res.json();
        }

        if (profile.peran === 'admin_yayasan') {
          await seedInitialFirestoreDataIfEmpty(profile, syncInfo?.sampleReports || []);
        }

        const [fetchedUnits, fetchedCats, fetchedDepts, fetchedReports] = await Promise.all([
          fetchAllUnitsAdmin(),
          fetchAllCategoriesAdmin(),
          fetchDepartmentsAdmin(profile),
          fetchAdminReports(profile),
        ]);

        // Reconcile any unauthenticated submissions from pelapor or bagian tujuan
        const reconciled: ReportRecord[] = [];
        for (const r of fetchedReports) {
          const pendingForReport = syncInfo?.pendingSubmissions?.[r.id] || [];
          const updatedRep = await reconcilePendingSubmissions(r, profile, pendingForReport);
          reconciled.push(updatedRep);
          if (pendingForReport.length > 0 && idToken) {
            await fetch('/api/admin/clear-submissions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({ reportId: r.id }),
            });
          }
        }

        await syncWithServer(reconciled);

        setUnits(fetchedUnits);
        setCategories(fetchedCats);
        setDepartments(fetchedDepts);
        setReports(reconciled);

        if (profile.peran === 'admin_yayasan') {
          const [admList, logs] = await Promise.all([
            fetchAdminsList(),
            fetchAuditLogs(profile),
          ]);
          setAdminsList(admList);
          setAuditLogs(logs);
        }
      } catch (err) {
        console.error(err);
        setAuthError(err instanceof Error ? err.message : 'Gagal memuat data dasbor.');
      } finally {
        setLoadingData(false);
      }
    },
    [syncWithServer],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthError('');
      if (!user) {
        setAdminProfile(null);
        setAuthReady(true);
        return;
      }

      if (!user.email || !user.emailVerified) {
        await signOut(auth);
        setAdminProfile(null);
        setAuthError('Email akun Google belum terverifikasi.');
        setAuthReady(true);
        return;
      }

      try {
        const profile = await checkAdminAuthorization(user.email, user.displayName || 'Admin');
        if (!profile) {
          await signOut(auth);
          setAdminProfile(null);
          setAuthError(
            `Email ${user.email} tidak terdaftar atau belum aktif di daftar admin Yayasan Al Madinah.`,
          );
          setAuthReady(true);
          return;
        }
        setAdminProfile(profile);
        setAuthReady(true);
        void loadWorkspaceData(profile);
      } catch (err) {
        setAdminProfile(null);
        setAuthError(err instanceof Error ? err.message : 'Gagal memverifikasi akses admin.');
        setAuthReady(true);
      }
    });
    return unsub;
  }, [loadWorkspaceData]);

  async function handleGoogleLogin() {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login Google dibatalkan atau gagal.');
    } finally {
      setSigningIn(false);
    }
  }

  async function handleLogout() {
    await signOut(auth);
    setAdminProfile(null);
    setReports([]);
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7FAF8] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#0D5C3B] mx-auto" />
          <p className="text-sm text-[#4A6355]">Memeriksa sesi admin...</p>
        </div>
      </div>
    );
  }

  if (!adminProfile) {
    return (
      <div className="min-h-screen bg-[#F7FAF8] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-[#E2EBE6] rounded-3xl p-6 sm:p-8 shadow-xs space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[#E8F3ED] text-[#0D5C3B] flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-[#0F2419]">Panel Admin Lapor tadz!</h1>
            <p className="text-sm text-[#4A6355] mt-1">
              Masuk menggunakan akun Google yang telah terdaftar sebagai Admin Unit atau Admin Yayasan Al Madinah.
            </p>
          </div>

          {authError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleGoogleLogin()}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-2xl bg-[#0D5C3B] text-white text-sm font-semibold hover:bg-[#09442B] cursor-pointer"
          >
            {signingIn && <Loader2 className="w-4 h-4 animate-spin" />}
            Masuk dengan Google
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="w-full min-h-[42px] text-sm font-semibold text-[#4A6355] hover:text-[#0D5C3B] cursor-pointer"
          >
            Kembali ke Beranda Publik
          </button>
        </div>
      </div>
    );
  }

  const navItems = [
    { label: 'Daftar Laporan', path: '/admin', icon: FileText },
    { label: 'Rekap & Grafik', path: '/admin/rekap', icon: BarChart3 },
    ...(adminProfile.peran === 'admin_yayasan'
      ? [{ label: 'Pengaturan', path: '/admin/pengaturan', icon: Settings }]
      : []),
  ];

  const isRekap = currentPath === '/admin/rekap';
  const isSettings = currentPath === '/admin/pengaturan';

  return (
    <div className="min-h-screen bg-[#F7FAF8] text-[#0F2419] flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-[#E2EBE6] p-5 justify-between shrink-0">
        <div className="space-y-6">
          <div>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="text-xl font-extrabold text-[#0D5C3B] cursor-pointer"
            >
              Lapor tadz!
            </button>
            <p className="text-xs text-[#4A6355] mt-0.5">Yayasan Al Madinah</p>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = currentPath === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0D5C3B] text-white'
                      : 'text-[#4A6355] hover:bg-[#EFF5F1] hover:text-[#0F2419]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-[#E2EBE6] space-y-3">
          <div>
            <div className="text-sm font-bold text-[#0F2419] truncate">{adminProfile.nama}</div>
            <div className="text-xs text-[#4A6355] truncate">
              {adminProfile.peran === 'admin_yayasan'
                ? 'Admin Yayasan (Semua Unit)'
                : `Admin Unit ${adminProfile.unitId}`}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="w-full min-h-[40px] inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#D4E2DA] text-xs font-semibold text-[#0F2419] hover:bg-[#F7FAF8] cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              Halaman Publik
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full min-h-[40px] inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Admin */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2EBE6] px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-extrabold text-[#0D5C3B] whitespace-nowrap">
              Lapor tadz!
            </span>
            <span className="hidden lg:inline text-sm font-semibold text-[#4A6355]">
              Dasbor Admin ·{' '}
              <strong className="text-[#0F2419]">
                {adminProfile.peran === 'admin_yayasan'
                  ? 'Semua Unit'
                  : `Unit ${adminProfile.unitId}`}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={loadingData}
              onClick={() => void loadWorkspaceData(adminProfile)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D4E2DA] bg-white text-xs font-semibold text-[#0F2419] hover:bg-[#F7FAF8] cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              Segarkan
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="lg:hidden inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-red-200 text-xs font-semibold text-red-700 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </header>

        {/* Mobile Admin Sub-nav */}
        <div className="lg:hidden bg-white border-b border-[#E2EBE6] px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => onNavigate(item.path)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                currentPath === item.path
                  ? 'bg-[#0D5C3B] text-white'
                  : 'bg-[#F7FAF8] text-[#4A6355]'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#F7FAF8] text-[#4A6355] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Publik
          </button>
        </div>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {loadingData && reports.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-[#0D5C3B] mx-auto" />
              <p className="text-sm text-[#4A6355]">Memuat data laporan dari Firestore...</p>
            </div>
          ) : isRekap ? (
            <AdminRekapPage reports={reports} units={units} categories={categories} />
          ) : isSettings ? (
            <AdminSettingsPage
              admin={adminProfile}
              units={units}
              categories={categories}
              departments={departments}
              adminsList={adminsList}
              auditLogs={auditLogs}
              onRefreshSettings={() => loadWorkspaceData(adminProfile)}
            />
          ) : (
            <AdminDashboardPage
              admin={adminProfile}
              reports={reports}
              units={units}
              categories={categories}
              departments={departments}
              onReportsUpdated={(updated) =>
                setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
              }
              onSyncServer={async (reps) => {
                await syncWithServer(reps);
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
