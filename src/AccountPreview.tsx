import { useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

export function AccountPreview() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submitAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('');
    setNotice('');
    try {
      const credentials = {
        email: String(form.get('email')).trim(),
        password: String(form.get('password')),
      };
      if (creating) {
        const redirect = new URL(window.location.pathname, window.location.origin);
        const { data, error } = await supabase.auth.signUp({
          ...credentials,
          options: { emailRedirectTo: redirect.href },
        });
        if (error?.code === 'email_address_not_authorized') {
          setMessage('This test project can only email Supabase team members. Use your project team email.');
        } else if (error?.status === 429) {
          setMessage('Email send limit reached. Wait an hour, then use Resend confirmation email on the sign-in screen.');
        } else if (error) {
          setMessage(error.message);
        } else if (!data.session) {
          setCreating(false);
          setNotice('Signup request accepted. Confirm your email before signing in. Check your inbox and spam folder for the confirmation link.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword(credentials);
        if (error) setMessage(error.code === 'email_not_confirmed'
          ? 'Confirm your email before signing in.'
          : 'Could not sign in. Check your email and password and try again.');
      }
    } catch {
      setMessage('Could not reach Work Tracker. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation(email: string) {
    if (!supabase || busy) return;
    setBusy(true);
    setMessage('');
    setNotice('');
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: new URL(window.location.pathname, window.location.origin).href },
      });
      if (error?.status === 429) {
        setMessage('Supabase has paused confirmation emails because the send limit was reached. Try again in an hour.');
      } else if (error) {
        setMessage(error.message);
      } else {
        setNotice('Confirmation requested. Check your inbox and spam folder.');
      }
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
          <p>You’re signed in. Your work records will be available here once cloud storage is connected.</p>
          <button className="primary-btn" disabled={busy} onClick={signOut}>Sign out</button>
        </> : (
          <form key={String(creating)} onSubmit={submitAccount}>
            <h2>{creating ? 'Create an account' : 'Sign in'}</h2>
            <label>Email<input type="email" name="email" autoComplete="username" required /></label>
            <label>Password<input type="password" name="password" autoComplete={creating ? 'new-password' : 'current-password'} minLength={creating ? 8 : undefined} required /></label>
            <button className="primary-btn" disabled={busy}>{busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}</button>
            {!creating && <button type="button" className="outline-btn" disabled={busy} onClick={event => {
              const form = event.currentTarget.form;
              const email = form?.elements.namedItem('email');
              if (email instanceof HTMLInputElement && email.reportValidity()) {
                void resendConfirmation(email.value.trim());
              }
            }}>Resend confirmation email</button>}
            <button type="button" className="outline-btn" disabled={busy} onClick={() => {
              setCreating(!creating);
              setMessage('');
              setNotice('');
            }}>{creating ? 'Back to sign in' : 'Create an account'}</button>
          </form>
        )}
      {notice && !session && <div role="status" className="auth-info">
        <p>{notice}</p>
      </div>}
      {message && <p role="alert">{message}</p>}
    </main>
  );
}
