import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { Link } from 'react-router';
import { requestErrorMessage, requestJson, type Session } from './api';
import { Brand } from './brand';

interface AuthScreenProps {
  mode: 'login' | 'register';
  onAuthenticate: (session: Session) => void;
}

export function AuthScreen({ mode, onAuthenticate }: AuthScreenProps) {
  const registering = mode === 'register';
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const values = new FormData(event.currentTarget);
    const credentials = {
      email: String(values.get('email') ?? '').trim(),
      password: String(values.get('password') ?? ''),
    };
    const body = registering ? { ...credentials, name: String(values.get('name') ?? '').trim() } : credentials;

    setBusy(true);
    setError('');
    try {
      onAuthenticate(await requestJson<Session>(`/api/auth/${mode}`, { method: 'POST', body }));
    } catch (requestError) {
      setError(requestErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-svh bg-white lg:grid-cols-[1fr_1.05fr] lg:gap-3 lg:p-4">
      <section className="flex min-h-svh flex-col px-6 py-6 sm:px-12 lg:min-h-[calc(100svh-2rem)] lg:px-11 lg:py-7">
        <Brand to="/" />
        <div className="flex flex-1 items-center justify-center py-7 sm:py-12">
          <div className="w-full max-w-[26rem]">
            <div aria-hidden="true" className="welcome-photo mb-7 h-[clamp(7rem,18svh,11rem)] rounded-2xl lg:hidden" />
            <h1 className="text-[clamp(2.1rem,4vw,3rem)] leading-[1.08] font-extrabold tracking-[-0.055em]">
              {registering ? 'Create an account' : 'Welcome back'}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-muted">
              {registering ? 'Join BookMyEvent to find events and book tickets.' : 'Sign in to find events and manage your tickets.'}
            </p>

            <form onSubmit={submit} aria-busy={busy} className="mt-8 grid gap-4.5">
              {registering && (
                <label className="grid gap-2 text-sm font-semibold">
                  Full name
                  <input className="field min-h-12" name="name" autoComplete="name" maxLength={100} required placeholder="Your name" />
                </label>
              )}
              <label className="grid gap-2 text-sm font-semibold">
                Email address
                <input className="field min-h-12" name="email" type="email" autoComplete="email" maxLength={254} required placeholder="you@example.com" />
              </label>
              <div className="grid gap-2">
                <label htmlFor="auth-password" className="text-sm font-semibold">Password</label>
                <div className="relative">
                  <input
                    className="field min-h-12 pr-12"
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={registering ? 'new-password' : 'current-password'}
                    minLength={registering ? 8 : undefined}
                    aria-describedby={registering ? 'password-length' : undefined}
                    required
                    placeholder="Your password"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-1 right-1 grid w-11 cursor-pointer place-items-center rounded-lg text-muted hover:bg-mist hover:text-brand"
                  >
                    {showPassword ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
                  </button>
                </div>
                {registering && <p id="password-length" className="text-xs text-muted">Use at least 8 characters.</p>}
              </div>

              {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-danger">{error}</p>}

              <button type="submit" disabled={busy} className="button-primary mt-1 min-h-13 w-full">
                {busy ? (registering ? 'Creating account…' : 'Signing in…') : (registering ? 'Create account' : 'Sign in')}
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </form>

            <p className="mt-7 text-center text-sm text-muted">
              {registering ? 'Already have an account?' : 'New to BookMyEvent?'}{' '}
              <Link className="rounded font-bold text-brand hover:underline" to={registering ? '/login' : '/register'}>
                {registering ? 'Sign in' : 'Create an account'}
              </Link>
            </p>
          </div>
        </div>
      </section>

      <aside className="welcome-photo relative hidden min-h-[38rem] overflow-hidden rounded-[2rem] bg-[#211239] text-white lg:flex lg:items-end">
        <div aria-hidden="true" className="welcome-overlay absolute inset-0" />
        <div className="relative max-w-xl p-10 xl:p-15">
          <h2 className="max-w-md font-display text-5xl leading-[1.02] font-bold tracking-[-0.055em] xl:text-6xl">Find your next live experience.</h2>
          <p className="mt-4 text-lg text-white/85">From small gigs to packed stadiums.</p>
        </div>
      </aside>
    </main>
  );
}
