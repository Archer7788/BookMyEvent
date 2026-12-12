import type { Session } from './api';

const sessionKey = 'bookmyevent.session';

export function loadSession(): Session | null {
  try {
    const stored = sessionStorage.getItem(sessionKey);
    if (!stored) return null;

    const value = JSON.parse(stored) as Partial<Session> | null;
    const user = value?.user;
    if (typeof value?.token !== 'string' || !value.token || !user) return null;
    if (typeof user.id !== 'string' || typeof user.name !== 'string' || typeof user.email !== 'string') return null;
    if (user.role !== 'user' && user.role !== 'admin') return null;
    return { token: value.token, user };
  } catch {
    return null;
  }
}

export function saveSession(session: Session | null): void {
  try {
    if (session) sessionStorage.setItem(sessionKey, JSON.stringify(session));
    else sessionStorage.removeItem(sessionKey);
  } catch {
    // React keeps the current session available when tab storage is disabled.
  }
}
