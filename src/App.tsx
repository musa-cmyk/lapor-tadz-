import { useEffect, useState } from 'react';
import type { CategoryItem, UnitItem } from './types';
import { SEED_CATEGORIES, SEED_UNITS } from './data/seedData';
import { fetchActiveCategories, fetchActiveUnits } from './services/firestoreService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicLayout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { ReportFormPage } from './pages/ReportFormPage';
import { StatusCheckPage } from './pages/StatusCheckPage';
import { FollowupPage } from './pages/FollowupPage';
import { TentangPage } from './pages/TentangPage';
import { AdminPortal } from './pages/AdminPortal';

function getLocationState() {
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  };
}

export default function App() {
  const [loc, setLoc] = useState(getLocationState);
  const [units, setUnits] = useState<UnitItem[]>(SEED_UNITS);
  const [categories, setCategories] = useState<CategoryItem[]>(SEED_CATEGORIES);

  useEffect(() => {
    const onPopState = () => setLoc(getLocationState());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    void Promise.all([fetchActiveUnits(), fetchActiveCategories()]).then(([u, c]) => {
      setUnits(u);
      setCategories(c);
    });
  }, []);

  function navigate(targetPath: string) {
    window.history.pushState({}, '', targetPath);
    setLoc(getLocationState());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const pathname = loc.pathname;
  const searchParams = new URLSearchParams(loc.search);
  const initialUnitParam = searchParams.get('unit') || '';

  let content = null;

  if (pathname.startsWith('/admin')) {
    content = <AdminPortal currentPath={pathname} onNavigate={navigate} />;
  } else if (pathname.startsWith('/tindak-lanjut/')) {
    const token = pathname.replace('/tindak-lanjut/', '').split('/')[0] || '';
    content = (
      <PublicLayout currentPath={pathname} onNavigate={navigate}>
        <FollowupPage token={token} onNavigate={navigate} />
      </PublicLayout>
    );
  } else if (pathname === '/lapor') {
    content = (
      <PublicLayout currentPath={pathname} onNavigate={navigate}>
        <ReportFormPage
          units={units}
          categories={categories}
          initialUnitParam={initialUnitParam}
          onNavigate={navigate}
        />
      </PublicLayout>
    );
  } else if (pathname === '/status') {
    content = (
      <PublicLayout currentPath={pathname} onNavigate={navigate}>
        <StatusCheckPage />
      </PublicLayout>
    );
  } else if (pathname === '/tentang') {
    content = (
      <PublicLayout currentPath={pathname} onNavigate={navigate}>
        <TentangPage />
      </PublicLayout>
    );
  } else {
    content = (
      <PublicLayout currentPath="/" onNavigate={navigate}>
        <HomePage units={units} onNavigate={navigate} />
      </PublicLayout>
    );
  }

  return <ErrorBoundary>{content}</ErrorBoundary>;
}
