import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, ApiError, getToken, SESSION_EXPIRED_EVENT, setToken } from './api';

const AuthContext = createContext(null);

export const useAuth = () => useContext(AuthContext);

// A test student (a fictional demo account with no Google sign-in) uses the app exactly as a
// student does, so the rest of the app only ever sees role "student". accountRole keeps the real one.
const asAppUser = (user) =>
  user && { ...user, accountRole: user.role, role: user.role === 'test-student' ? 'student' : user.role };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!getToken()) return undefined;
    let cancelled = false;
    api
      .get('/me')
      .then((me) => {
        if (!cancelled) setUser(asAppUser(me));
      })
      .catch((error) => {
        if (cancelled) return;
        // A 401 has its own message, from the event below.
        if (!(error instanceof ApiError && error.status === 401)) setNotice(error.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setNotice('Your session has ended. Please sign in again.');
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  // credential is the ID token from Google's "Sign in with Google" button.
  const signIn = useCallback(async (credential) => {
    setNotice('');
    const { access_token: token, user: signedIn } = await api.post('/auth/google', { credential });
    setToken(token);
    setUser(asAppUser(signedIn));
  }, []);

  // Demo sign-in for test students; the API only allows it while DEMO_MODE is on.
  const demoSignIn = useCallback(async (userId) => {
    setNotice('');
    const { access_token: token, user: signedIn } = await api.post('/auth/demo', { user_id: userId });
    setToken(token);
    setUser(asAppUser(signedIn));
  }, []);

  const signOut = useCallback(() => {
    setToken(null);
    setUser(null);
    setNotice('');
    window.google?.accounts?.id?.disableAutoSelect();
  }, []);

  const saveProfile = async (profile) => {
    const updated = await api.patch('/me', profile);
    setUser((current) => current?.id === updated.id ? asAppUser(updated) : current);
  };

  return (
    <AuthContext.Provider value={{ user, loading, notice, signIn, demoSignIn, signOut, saveProfile }}>
      {children}
    </AuthContext.Provider>
  );
}
