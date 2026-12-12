/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Zero-Firebase Auth Helper (delegates to server session & PocketBase OAuth2 when configured)
import { auth, setBackendAuthUser, signOutBackendAuth, type BackendSessionUser } from '../firebase';

let cachedAccessToken: string | null = null;
let cachedUser: BackendSessionUser | null = null;

export const initAuth = (
  onAuthSuccess?: (user: BackendSessionUser, token: string) => void,
  onAuthFailure?: () => void
) => {
  const sync = () => {
    if (auth.currentUser && cachedAccessToken) {
      cachedUser = auth.currentUser;
      onAuthSuccess?.(auth.currentUser, cachedAccessToken);
    } else if (!auth.currentUser) {
      cachedAccessToken = null;
      cachedUser = null;
      onAuthFailure?.();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('swanexa-auth-changed', sync);
  }
  sync();
  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('swanexa-auth-changed', sync);
    }
  };
};

export const setGoogleSession = (user: BackendSessionUser | null, token: string | null) => {
  cachedUser = user;
  cachedAccessToken = token;
  setBackendAuthUser(user);
};

export const getAccessToken = (): string | null => cachedAccessToken;
export const getGoogleUser = (): BackendSessionUser | null => cachedUser || auth.currentUser;

export const logoutGoogle = async () => {
  cachedAccessToken = null;
  cachedUser = null;
  await signOutBackendAuth();
};
