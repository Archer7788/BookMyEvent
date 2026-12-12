import { useCallback, useState } from 'react';
import { LogOut } from 'lucide-react';
import { Navigate, NavLink, Outlet, Route, Routes } from 'react-router';
import type { Session } from './api';
import { AuthScreen } from './auth-screen';
import { Brand } from './brand';
import { EventsPage } from './events-page';
import { loadSession, saveSession } from './session';

function AppShell({ session, onSignOut }: { session: Session; onSignOut: () => void }) {
  return (
    <>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex min-h-19 max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Brand to="/events" />
          <nav aria-label="Main navigation" className="order-3 w-full sm:order-none sm:w-auto">
            <NavLink to="/events" className="inline-flex rounded-lg bg-mist px-4 py-2 text-sm font-bold text-brand">
              Explore
            </NavLink>
          </nav>
          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden max-w-40 truncate text-sm font-semibold text-muted lg:block">{session.user.name}</span>
            <button type="button" onClick={onSignOut} className="button-secondary text-sm">
              <LogOut size={16} aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>
      <Outlet />
    </>
  );
}

export function App() {
  const [session, setSession] = useState(loadSession);

  function authenticate(nextSession: Session) {
    saveSession(nextSession);
    setSession(nextSession);
  }

  const signOut = useCallback(() => {
    saveSession(null);
    setSession(null);
  }, []);

  return (
    <Routes>
      <Route path="/login" element={session ? <Navigate replace to="/events" /> : <AuthScreen key="login" mode="login" onAuthenticate={authenticate} />} />
      <Route path="/register" element={session ? <Navigate replace to="/events" /> : <AuthScreen key="register" mode="register" onAuthenticate={authenticate} />} />
      <Route element={session ? <AppShell session={session} onSignOut={signOut} /> : <Navigate replace to="/login" />}>
        <Route path="/events" element={session && <EventsPage token={session.token} onSessionExpired={signOut} />} />
      </Route>
      <Route path="*" element={<Navigate replace to={session ? '/events' : '/login'} />} />
    </Routes>
  );
}
