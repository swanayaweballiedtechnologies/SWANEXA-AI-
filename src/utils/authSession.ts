/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Strictly in-memory session token holders (never stored in localStorage/sessionStorage)
let activeUserToken: string | null = null;
let activeSuperAdminToken: string | null = null;

export function setAuthToken(token: string | null) {
  activeUserToken = token;
  if (typeof window !== 'undefined') {
    if (!token) {
      import('../firebase').then(({ auth }) => {
        auth.currentUser = null;
      }).catch(() => {});
    }
    window.dispatchEvent(new CustomEvent('swanexa-auth-changed'));
  }
}

export function getAuthToken(): string | null {
  return activeUserToken;
}

export function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(extra || {}),
  };
  if (activeUserToken) {
    headers['Authorization'] = `Bearer ${activeUserToken}`;
  }
  return headers;
}

export function setSuperAdminToken(token: string | null) {
  activeSuperAdminToken = token;
}

export function getSuperAdminToken(): string | null {
  return activeSuperAdminToken;
}

export function getSuperAdminAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (activeSuperAdminToken) {
    headers['Authorization'] = `Bearer ${activeSuperAdminToken}`;
  }
  return headers;
}

export async function ensureDemoAuthToken(role: string, tenantId: string): Promise<string | null> {
  try {
    const res = await fetch('/api/auth/demo-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: role || 'PRINCIPAL', tenantId: tenantId || 'ten-demo-sandbox' }),
    });
    const data = await res.json();
    if (res.ok && data?.ok && data?.token) {
      activeUserToken = data.token;
      return data.token;
    }
  } catch {
    // Ignore transient network errors; caller handles response
  }
  return null;
}

export async function demoAuthorizedFetch(
  input: string,
  init: RequestInit = {},
  demoContext?: { isDemo: boolean; role: string; tenantId: string }
): Promise<Response> {
  if (demoContext?.isDemo && !activeUserToken) {
    await ensureDemoAuthToken(demoContext.role, demoContext.tenantId);
  }
  const makeHeaders = () => ({
    ...getAuthHeaders(),
    ...(init.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)
      ? (init.headers as Record<string, string>)
      : {}),
  });
  let res = await fetch(input, { ...init, headers: makeHeaders() });
  if (res.status === 401 && demoContext?.isDemo) {
    const refreshed = await ensureDemoAuthToken(demoContext.role, demoContext.tenantId);
    if (refreshed) {
      res = await fetch(input, { ...init, headers: makeHeaders() });
    }
  }
  return res;
}

