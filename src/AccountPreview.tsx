import { useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

export function AccountPreview() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: String(form.get('email')).trim(),
        password: String(form.get('password')),
      });
      if (error) setMessage('Could not sign in. Check your email and password and try again.');
    } catch {
      setMessage('Could not reach Work Tracker. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (!supabase || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) setMessage('Could not sign out. Please try again.');
    } catch {
      setMessage('Could not sign out. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="lock-screen">
      <div className="brand-mark">WT</div>
      <h1>Work Tracker</h1>
      {!supabase ? <p>Account access is unavailable in this build.</p>
        : loading ? <p role="status">Checking your session…</p>
        : session ? <>
          <p>Signed in. This preview is for testing account access.</p>
          <button className="primary-btn" disabled={busy} onClick={signOut}>Sign out</button>
        </> : (
          <form onSubmit={signIn}>
            <label>Email<input type="email" name="email" autoComplete="username" required /></label>
            <label>Password<input type="password" name="password" autoComplete="current-password" required /></label>
            <button className="primary-btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
        )}
      {message && <p role="alert">{message}</p>}
      <a href={window.location.pathname}>Open the fictional demo</a>
    </main>
  );
}
