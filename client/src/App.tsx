import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { TopBar } from './components/TopBar';
import { AppProvider, useApp } from './lib/app';
import RestaurantPage from './pages/Restaurant';
import RiderPage from './pages/Rider';
import SplitPage from './pages/Split';
import StudentApp from './pages/student/StudentApp';

const OpsPage = lazy(() => import('./pages/Ops'));

function Shell() {
  const { embed, serverDown } = useApp();
  return (
    <div className="min-h-full">
      {!embed && <TopBar />}
      {serverDown && (
        <div className="mx-auto mt-4 max-w-xl rounded-2xl bg-red-50 px-4 py-3 text-center text-sm font-medium text-red-700">
          Can&apos;t reach the MessBunk API on port 3001. Start everything with <code className="font-semibold">npm run dev</code>.
        </div>
      )}
      <Routes>
        <Route path="/" element={<Navigate to="/student" replace />} />
        <Route path="/student/*" element={<StudentApp />} />
        <Route path="/restaurant" element={<RestaurantPage />} />
        <Route path="/rider" element={<RiderPage />} />
        <Route
          path="/ops"
          element={
            <Suspense fallback={<div className="mx-auto max-w-[1360px] px-4 py-10"><div className="skeleton h-40 w-full rounded-3xl" /></div>}>
              <OpsPage />
            </Suspense>
          }
        />
        <Route path="/split" element={<SplitPage />} />
        <Route path="*" element={<Navigate to="/student" replace />} />
      </Routes>
    </div>
  );
}

export default function App() {
  const [params] = useSearchParams();
  const embed = params.get('embed') === '1' || window.self !== window.top;
  return (
    <AppProvider embed={embed}>
      <Shell />
    </AppProvider>
  );
}
