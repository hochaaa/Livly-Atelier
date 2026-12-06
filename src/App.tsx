import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Spinner } from './components/ui';
import { SessionProvider, useSession } from './lib/session';
import { isConfigured } from './lib/supabase';
import { DialogProvider } from './lib/dialog';
import { ToastProvider } from './lib/toast';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RecommendPage } from './pages/RecommendPage';
import { SavedPage } from './pages/SavedPage';

export function App() {
  if (!isConfigured) return <SetupNeeded />;
  return (
    <BrowserRouter>
      <ToastProvider>
        <DialogProvider>
          <SessionProvider>
            <div className="app">
              <AppRoutes />
            </div>
          </SessionProvider>
        </DialogProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

function AppRoutes() {
  const { session, ready } = useSession();
  if (!ready)
    return (
      <div className="center-fill">
        <Spinner />
      </div>
    );
  if (!session) return <LoginPage />;
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/recommend" element={<RecommendPage />} />
      <Route path="/saved" element={<SavedPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function SetupNeeded() {
  return (
    <div className="app">
      <div className="setup">
        <h1>환경 변수 설정이 필요해요</h1>
        <p>
          프로젝트 폴더의 <code>.env.local</code>에 <code>VITE_SUPABASE_URL</code>과 <code>VITE_SUPABASE_ANON_KEY</code>를 넣고 개발 서버를
          다시 실행해 주세요. (배포 환경이라면 Vercel 프로젝트의 Environment Variables에 추가)
        </p>
      </div>
    </div>
  );
}
