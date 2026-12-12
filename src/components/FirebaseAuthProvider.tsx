/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useEffect, useState } from 'react';
import { setBackendAuthUser, type BackendSessionUser } from '../firebase';
import { academyService } from '../services/academyService';
import { getAuthHeaders, getAuthToken } from '../utils/authSession';

interface AuthContextType {
  user: BackendSessionUser | null;
  profile: any | null;
  loading: boolean;
  isAdmin: boolean;
  isStudent: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  isAdmin: false,
  isStudent: false,
});

export const useAuth = () => useContext(AuthContext);

export const FirebaseAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<BackendSessionUser | null>(null);
  const [profile, setProfile] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const hydrateSession = async () => {
      const token = getAuthToken();
      if (!token) {
        if (active) {
          setUser(null);
          setProfile(null);
          setLoading(false);
        }
        return;
      }

      try {
        const res = await fetch('/api/auth/me', { headers: getAuthHeaders() });
        const data = await res.json().catch(() => null);
        if (!active) return;

        if (!res.ok || !data?.authenticated || !data?.user) {
          setUser(null);
          setProfile(null);
          setLoading(false);
          return;
        }

        const u = data.user;
        const sessionUser: BackendSessionUser = {
          uid: u.sub || u.id || u.username,
          email: u.email || null,
          displayName: u.name || u.username || null,
          role: u.role,
          tenantId: u.tenantId,
          emailVerified: true,
        };
        setUser(sessionUser);
        if (typeof window !== 'undefined') {
          // Keep auth.currentUser aligned silently
          setBackendAuthUserSilently(sessionUser);
        }

        const pyProfile = await academyService.getUserProfile(sessionUser.uid).catch(() => null);
        if (active) {
          setProfile(
            pyProfile || {
              id: sessionUser.uid,
              name: sessionUser.displayName || 'Campus User',
              email: sessionUser.email || '',
              role: u.role || 'STUDENT',
              tenantId: u.tenantId || 'ten-swanaya-academy',
              status: 'ACTIVE',
            }
          );
          setLoading(false);
        }
      } catch {
        if (active) setLoading(false);
      }
    };

    const onAuthChanged = () => {
      void hydrateSession();
    };

    void hydrateSession();
    window.addEventListener('swanexa-auth-changed', onAuthChanged);
    return () => {
      active = false;
      window.removeEventListener('swanexa-auth-changed', onAuthChanged);
    };
  }, []);

  const isAdmin =
    profile?.role === 'SUPER_ADMIN' ||
    profile?.role === 'MD' ||
    profile?.role === 'PRINCIPAL' ||
    profile?.role === 'ADMIN' ||
    profile?.role === 'ACADEMIC_ADMIN';
  const isStudent = profile?.role === 'STUDENT';

  return (
    <AuthContext.Provider value={{ user, profile, loading, isAdmin, isStudent }}>
      {children}
    </AuthContext.Provider>
  );
};

function setBackendAuthUserSilently(sessionUser: BackendSessionUser) {
  // Update auth.currentUser without re-triggering swanexa-auth-changed loop
  import('../firebase').then(({ auth }) => {
    auth.currentUser = sessionUser;
  }).catch(() => {});
}

// Keep export available if consumers clear state
export { setBackendAuthUser };
