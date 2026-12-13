import { useCallback, useState } from 'react';
import { LogOut } from 'lucide-react';
import { Navigate, NavLink, Outlet, Route, Routes } from 'react-router';
import { AdminPage } from './admin-page';
import type { Session } from './api';
import { AuthScreen } from './auth-screen';
import { Brand } from './brand';
import { BookingsPage } from './bookings-page';
import { EventsPage } from './events-page';
import { loadSession, saveSession } from './session';

function navLinkClass({ isActive }: { isActive: boolean }): string {
  const base = 'inline-flex rounded-lg px-3 py-2 text-sm font-bold';
  return `${base} ${isActive ? 'bg-mist text-brand' : 'text-muted hover:bg-mist hover:text-brand'}`;
}

function AppShell({ session, onSignOut }: { session: Session; onSignOut: () => void }) {
  return (
    <>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex min-h-19 max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Brand to="/events" />
          <nav aria-label="Main navigation" className="order-3 flex w-full flex-wrap gap-1 sm:order-none sm:w-auto">
            <NavLink to="/events" className={navLinkClass}>Explore</NavLink>
            <NavLink to="/bookings" className={navLinkClass}>My bookings</NavLink>
            {session.user.role === 'admin' && <NavLink to="/admin" className={navLinkClass}>Admin</NavLink>}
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
        <Route path="/bookings" element={session && <BookingsPage token={session.token} onSessionExpired={signOut} />} />
        <Route path="/admin" element={session?.user.role === 'admin'
          ? <AdminPage token={session.token} onSessionExpired={signOut} />
          : <Navigate replace to="/events" />} />
      </Route>
      <Route path="*" element={<Navigate replace to={session ? '/events' : '/login'} />} />
    </Routes>
  );
}
