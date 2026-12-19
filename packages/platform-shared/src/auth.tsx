import type { LoginResult, Membership, PortalRole } from './types';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { getAccessToken, post, setAccessToken } from './api';
import { appPath } from './paths';

interface AuthState {
  isReady: boolean;
  login: (phone: string, code?: string) => Promise<LoginResult>;
  logout: () => void;
  membership: Membership | null;
  setPhoneRole: (role: PortalRole) => void;
  user: LoginResult['user'] | null;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({
  children,
  portal,
}: {
  children: React.ReactNode;
  portal: 'student' | 'teacher';
}) {
  const [user, setUser] = useState<LoginResult['user'] | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const handoffToken = hash.get('auth');
    if (handoffToken) {
      setAccessToken(handoffToken);
      hash.delete('auth');
      const nextHash = hash.toString();
      window.history.replaceState(
        window.history.state,
        '',
        `${window.location.pathname}${window.location.search}${
          nextHash ? `#${nextHash}` : ''
        }`,
      );
    }
    const token = getAccessToken();
    if (!token) {
      setIsReady(true);
      return;
    }
    fetch('/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('session expired');
        const body = await response.json();
        const nextUser = body.data as LoginResult['user'];
        setUser(nextUser);
        const preferred = nextUser.memberships.find((item) =>
          portal === 'teacher'
            ? ['ORG_ADMIN', 'ORG_OWNER', 'TEACHER'].includes(item.role)
            : item.role === 'STUDENT',
        );
        setMembership(preferred ?? nextUser.memberships[0] ?? null);
      })
      .catch(() => setAccessToken(null))
      .finally(() => setIsReady(true));
  }, [portal]);

  const login = useCallback(
    async (phone: string, code?: string) => {
      const result = await post<LoginResult>('/auth/sms/login', { code, phone });
      setAccessToken(result.accessToken);
      setUser(result.user);
      const preferred = result.user.memberships.find((item) =>
        portal === 'teacher'
          ? ['ORG_ADMIN', 'ORG_OWNER', 'TEACHER'].includes(item.role)
          : item.role === 'STUDENT',
      );
      setMembership(preferred ?? result.user.memberships[0] ?? null);
      return result;
    },
    [portal],
  );

  const logout = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setMembership(null);
    location.assign(appPath('/login'));
  }, []);

  const setPhoneRole = useCallback(
    (role: PortalRole) => {
      const next = user?.memberships.find((item) => item.role === role);
      if (next) setMembership(next);
    },
    [user],
  );

  const value = useMemo(
    () => ({
      isReady,
      login,
      logout,
      membership,
      setPhoneRole,
      user,
    }),
    [isReady, login, logout, membership, setPhoneRole, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
