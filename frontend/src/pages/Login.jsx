import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';
import GoogleButton from '../components/GoogleButton';
import { ErrorNote, Loading } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';

// Fictional test students (no Google account). The API lists them only while DEMO_MODE is on.
function DemoStudents({ onPick, disabled }) {
  const [accounts, setAccounts] = useState([]);
  useEffect(() => {
    api.get('/auth/demo-accounts').then(setAccounts).catch(() => setAccounts([]));
  }, []);
  if (!accounts.length) return null;
  return (
    <div className="mt-4 border-t border-brand-line pt-3">
      <h2 className="text-sm font-semibold text-slate-900">Demo students</h2>
      <p className="mb-3 text-xs text-slate-500">Fictional accounts for the demonstration. No password needed.</p>
      <ul className="space-y-2">
        {accounts.map((account) => (
          <li key={account.id}>
            <button type="button" className="btn-ghost w-full flex-wrap justify-between gap-x-3 gap-y-1 text-left" disabled={disabled} onClick={() => onPick(account.id)}>
              <span className="font-semibold">{account.name}</span><span className="break-all text-xs font-normal text-brand-muted">{account.email}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Login() {
  const { user, loading, notice, signIn, demoSignIn } = useAuth();
  const [error, setError] = useState(null);
  const [signingIn, setSigningIn] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const run = async (action) => {
    setError(null);
    setSigningIn(true);
    try {
      await action();
    } catch (problem) {
      setError(problem);
    } finally {
      setSigningIn(false);
    }
  };
  const onCredential = (credential) => run(() => signIn(credential));

  return (
    <main className="flex min-h-screen items-center justify-center px-3 py-6 sm:px-6">
      <section aria-labelledby="login-title" className="card w-full max-w-sm p-4 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-mint text-brand-forest">
            <GraduationCap size={22} aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold text-brand-ink">Perception LMS</p>
            <p className="text-xs text-brand-muted">ASA College</p>
          </div>
        </div>
        <h1 id="login-title" className="mt-4 font-display text-2xl font-semibold">Sign in</h1>
        <p className="mt-1 text-sm text-brand-muted">Use the Google account registered with your college.</p>
        <div className="mt-3">
          {loading || signingIn ? <Loading label="Signing you in…" /> : null}
          {/* Keep Google's button mounted during sign-in. */}
          <div className={loading || signingIn ? 'hidden' : ''}>
            <GoogleButton onCredential={onCredential} />
          </div>
        </div>
        <DemoStudents disabled={loading || signingIn} onPick={(id) => run(() => demoSignIn(id))} />
        {(error || notice) && <div className="mt-3"><ErrorNote error={error || notice} /></div>}
      </section>
    </main>
  );
}
