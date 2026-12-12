/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import PocketBase, { BaseAuthStore } from 'pocketbase';
import { getAuthToken, setAuthToken } from '../utils/authSession';

const configuredPocketBaseUrl =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_POCKETBASE_URL
    ? String(import.meta.env.VITE_POCKETBASE_URL).trim().replace(/\/+$/, '')
    : '';

function resolvePocketBaseBaseUrl(): string {
  if (configuredPocketBaseUrl) {
    return configuredPocketBaseUrl;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'http://127.0.0.1:8090';
}

// Keep PocketBase auth state strictly in memory (consistent with authSession.ts)
class MemoryPocketBaseAuthStore extends BaseAuthStore {}

export const pb = new PocketBase(resolvePocketBaseBaseUrl(), new MemoryPocketBaseAuthStore());

export function isExternalPocketBaseConfigured(): boolean {
  return configuredPocketBaseUrl.length > 0;
}

export function syncPocketBaseSession(token: string | null, record?: Record<string, any> | null) {
  if (!token) {
    pb.authStore.clear();
    return;
  }
  pb.authStore.save(token, (record as any) ?? pb.authStore.record ?? null);
}

export function clearPocketBaseSession() {
  pb.authStore.clear();
}

function extractPocketBaseErrorMessage(err: any, fallback: string): string {
  const fieldErrors = err?.response?.data;
  if (fieldErrors && typeof fieldErrors === 'object') {
    const firstKey = Object.keys(fieldErrors)[0];
    if (firstKey && fieldErrors[firstKey]?.message) {
      return `${firstKey}: ${fieldErrors[firstKey].message}`;
    }
  }
  return err?.response?.message || err?.message || fallback;
}

export interface PocketBaseSignUpPayload {
  email: string;
  username?: string;
  password: string;
  passwordConfirm: string;
  name: string;
  role?: string;
  tenantId?: string;
  phone?: string;
  whatsappPhone?: string;
  preferredCourseId?: string;
}

export async function pbCreateUser(payload: PocketBaseSignUpPayload) {
  try {
    const record = await pb.collection('users').create({
      email: payload.email.trim().toLowerCase(),
      username: payload.username?.trim().toLowerCase() || undefined,
      password: payload.password,
      passwordConfirm: payload.passwordConfirm,
      name: payload.name.trim(),
      role: payload.role || 'STUDENT',
      tenantId: payload.tenantId || 'ten-swanaya-academy',
      phone: payload.phone || '',
      whatsappPhone: payload.whatsappPhone || payload.phone || '',
      preferredCourseId: payload.preferredCourseId || '',
    });
    return { ok: true as const, record };
  } catch (err: any) {
    return {
      ok: false as const,
      error: extractPocketBaseErrorMessage(err, 'Unable to create user record.'),
    };
  }
}

export async function pbAuthWithPassword(
  identity: string,
  password: string,
  tenantId?: string
) {
  try {
    const bodyOptions = tenantId && tenantId !== 'ALL' ? { body: { identity, password, tenantId } } : undefined;
    const authData = await pb.collection('users').authWithPassword(identity, password, bodyOptions);
    if (authData?.token) {
      setAuthToken(authData.token);
      syncPocketBaseSession(authData.token, authData.record);
    }
    return { ok: true as const, token: authData.token, record: authData.record };
  } catch (err: any) {
    return {
      ok: false as const,
      error: extractPocketBaseErrorMessage(err, 'Invalid username/email or password.'),
    };
  }
}

export async function pbAuthWithGoogleOAuth2() {
  const authData = await pb.collection('users').authWithOAuth2({
    provider: 'google',
  });
  if (authData?.token) {
    setAuthToken(authData.token);
    syncPocketBaseSession(authData.token, authData.record);
  }
  return authData;
}

export async function pbRequestVerification(email: string) {
  try {
    await pb.collection('users').requestVerification(email.trim().toLowerCase());
    return { ok: true as const };
  } catch (err: any) {
    return {
      ok: false as const,
      error: extractPocketBaseErrorMessage(err, 'Could not send verification email.'),
    };
  }
}

export async function pbConfirmVerification(token: string) {
  try {
    await pb.collection('users').confirmVerification(token.trim());
    return { ok: true as const };
  } catch (err: any) {
    return {
      ok: false as const,
      error: extractPocketBaseErrorMessage(err, 'Invalid or expired verification token.'),
    };
  }
}

export async function pbRequestPasswordReset(email: string) {
  try {
    await pb.collection('users').requestPasswordReset(email.trim().toLowerCase());
    return { ok: true as const };
  } catch (err: any) {
    return {
      ok: false as const,
      error: extractPocketBaseErrorMessage(err, 'Could not send password reset email.'),
    };
  }
}

export async function pbConfirmPasswordReset(
  token: string,
  password: string,
  passwordConfirm: string
) {
  try {
    await pb.collection('users').confirmPasswordReset(token.trim(), password, passwordConfirm);
    return { ok: true as const };
  } catch (err: any) {
    return {
      ok: false as const,
      error: extractPocketBaseErrorMessage(err, 'Unable to reset password with that token.'),
    };
  }
}

export async function pbRequestEmailChange(newEmail: string) {
  try {
    const activeToken = getAuthToken();
    if (activeToken && !pb.authStore.token) {
      syncPocketBaseSession(activeToken, pb.authStore.record);
    }
    await pb.collection('users').requestEmailChange(newEmail.trim().toLowerCase());
    return { ok: true as const };
  } catch (err: any) {
    return {
      ok: false as const,
      error: extractPocketBaseErrorMessage(err, 'Unable to send email change request.'),
    };
  }
}

export async function pbConfirmEmailChange(token: string, password: string) {
  try {
    await pb.collection('users').confirmEmailChange(token.trim(), password);
    return { ok: true as const };
  } catch (err: any) {
    return {
      ok: false as const,
      error: extractPocketBaseErrorMessage(err, 'Unable to confirm email change.'),
    };
  }
}
