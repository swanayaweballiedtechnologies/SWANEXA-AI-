/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Zero-Firebase Python Backend Session Bridge
// Replaces legacy firebase-applet-config.json initialization completely.

export interface BackendSessionUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  role?: string;
  tenantId?: string;
  emailVerified?: boolean;
}

class BackendAuthAdapter {
  public currentUser: BackendSessionUser | null = null;
}

export const auth = new BackendAuthAdapter();
export const db: null = null;
export const storage: null = null;

export function setBackendAuthUser(user: BackendSessionUser | null) {
  auth.currentUser = user;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('swanexa-auth-changed', { detail: user }));
  }
}

export async function signOutBackendAuth() {
  auth.currentUser = null;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('swanexa-auth-changed', { detail: null }));
  }
}
