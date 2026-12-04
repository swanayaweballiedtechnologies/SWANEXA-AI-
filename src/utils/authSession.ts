/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Strictly in-memory session token holders (never stored in localStorage/sessionStorage)
let activeUserToken: string | null = null;
let activeSuperAdminToken: string | null = null;

export function setAuthToken(token: string | null) {
  activeUserToken = token;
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
