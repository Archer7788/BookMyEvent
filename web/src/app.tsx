import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, Compass, LayoutDashboard, LogOut, Tickets } from 'lucide-react';
import { Navigate, NavLink, Outlet, Route, Routes } from 'react-router';
import { AdminPage } from './admin-page';
import type { Session } from './api';
import { AuthScreen } from './auth-screen';
import { Brand } from './brand';
import { BookingsPage } from './bookings-page';
import { EventsPage } from './events-page';
import { loadSession, saveSession } from './session';

function AccountMenu({ user, onSignOut }: { user: Session['user']; onSignOut: () => void }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();

  useEffect(() => {
    function closeOutside(event: Event) {
      if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false;
    }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, []);

  return (
    <details ref={menu} className="group relative z-20" onKeyDown={event => {
      if (event.key === 'Escape') {
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
      }
    }}>
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full text-sm font-semibold hover:text-brand"
        aria-label={'Account menu for ' + user.name}>
        <span className="grid size-9 place-items-center rounded-full bg-mist text-sm font-bold text-brand-dark">{initials}</span>
        <span className="hidden max-w-32 truncate lg:block">{user.name}</span>
        <ChevronDown size={16} className="text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="absolute top-full right-0 mt-3 w-60 rounded-2xl border border-line bg-white p-2 text-sm shadow-xl">
        <p className="truncate px-3 pt-2 font-bold">{user.name}</p>
        <p className="mb-2 truncate border-b border-line px-3 pb-3 text-muted">{user.email}</p>
        <button type="button" onClick={onSignOut} className="flex w-full items-center gap-2 rounded-lg p-3 font-semibold hover:bg-mist">
          <LogOut size={16} /> Sign out
        </button>
      </div>
    </details>
  );
}

function AppShell({ session, onSignOut }: { session: Session; onSignOut: () => void }) {
  return (
    <>
      <a href="#main-content" onClick={event => {
        const main = document.getElementById('main-content');
        if (!main) return;
        event.preventDefault();
        main.tabIndex = -1;
        main.focus();
      }} className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <header className="border-b border-line bg-white">
        <div className="page-width flex min-h-16 flex-wrap items-center justify-between gap-x-3 pt-3 sm:min-h-18 sm:pt-0">
          <Brand to="/events" />
          <nav aria-label="Main navigation" className="site-nav">
            <NavLink to="/events"><Compass size={18} />Explore</NavLink>
            <NavLink to="/bookings"><Tickets size={18} />My bookings</NavLink>
            {session.user.role === 'admin' && <NavLink to="/admin"><LayoutDashboard size={18} />Admin</NavLink>}
          </nav>
          <AccountMenu user={session.user} onSignOut={onSignOut} />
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
