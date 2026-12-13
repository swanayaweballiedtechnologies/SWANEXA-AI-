/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { createAuthClient, type ReactBetterAuthClient } from '@neon/auth';
import { BetterAuthReactAdapter } from '@neon/auth/react/adapters';
import {
  createRealtimeClient,
  type LiveQuerySnapshot,
  type MaterializedLiveQuerySubscription,
  type RealtimeClient,
  type SealedLiveQuery,
} from '@neon/realtime/client';

export interface NeonPublicClientConfig {
  branch: string | null;
  branchId: string | null;
  authBaseUrl: string | null;
  realtimeUrl: string | null;
  services: {
    postgres: boolean;
    auth: boolean;
    aiGateway: boolean;
    objectStorage: boolean;
    functions: boolean;
    realtime: boolean;
  };
}

export type NeonReactAuthClient = ReactBetterAuthClient;

let cachedConfigPromise: Promise<NeonPublicClientConfig | null> | null = null;
let cachedAuthUrl = '';
let cachedAuthClient: NeonReactAuthClient | null = null;
let cachedRealtimeUrl = '';
let cachedRealtimeClient: RealtimeClient | null = null;

export async function fetchNeonPublicConfig(): Promise<NeonPublicClientConfig | null> {
  if (!cachedConfigPromise) {
    cachedConfigPromise = fetch('/api/neon/config', {
      headers: { Accept: 'application/json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);
  }
  return cachedConfigPromise;
}

export function getNeonAuthClient(explicitAuthUrl?: string | null): NeonReactAuthClient | null {
  const url = (
    explicitAuthUrl ||
    (import.meta as any).env?.VITE_NEON_AUTH_URL ||
    ''
  ).trim();
  if (!url) return null;
  if (!cachedAuthClient || cachedAuthUrl !== url) {
    cachedAuthUrl = url;
    cachedAuthClient = createAuthClient(url, {
      adapter: BetterAuthReactAdapter(),
    });
  }
  return cachedAuthClient;
}

export async function ensureNeonAuthClient(): Promise<NeonReactAuthClient | null> {
  const envUrl = ((import.meta as any).env?.VITE_NEON_AUTH_URL || '').trim();
  if (envUrl) return getNeonAuthClient(envUrl);
  const cfg = await fetchNeonPublicConfig();
  return getNeonAuthClient(cfg?.authBaseUrl);
}

export function getNeonRealtimeClient(explicitRealtimeUrl?: string | null): RealtimeClient | null {
  const url = (
    explicitRealtimeUrl ||
    (import.meta as any).env?.VITE_NEON_REALTIME_URL ||
    ''
  ).trim();
  if (!url) return null;
  if (!cachedRealtimeClient || cachedRealtimeUrl !== url) {
    cachedRealtimeUrl = url;
    cachedRealtimeClient = createRealtimeClient({
      url,
      logLevel: (import.meta as any).env?.DEV ? 'warn' : 'error',
    });
  }
  return cachedRealtimeClient;
}

export async function ensureNeonRealtimeClient(): Promise<RealtimeClient | null> {
  const envUrl = ((import.meta as any).env?.VITE_NEON_REALTIME_URL || '').trim();
  if (envUrl) return getNeonRealtimeClient(envUrl);
  const cfg = await fetchNeonPublicConfig();
  return getNeonRealtimeClient(cfg?.realtimeUrl);
}

export async function subscribeNeonFacilityEvents<
  Row extends Record<string, unknown> = Record<string, unknown>,
>(
  authBearerToken: string,
  onSnapshot: (snapshot: LiveQuerySnapshot<Row>) => void
): Promise<(() => void) | null> {
  const client = await ensureNeonRealtimeClient();
  if (!client || !authBearerToken) return null;

  const fetchSealed = async (): Promise<SealedLiveQuery<Row>> => {
    const res = await fetch('/api/neon/realtime/seal', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authBearerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    const json = await res.json();
    if (!res.ok || !json?.sealed) {
      throw new Error(json?.error || `Failed to seal live query (${res.status})`);
    }
    return json.sealed as SealedLiveQuery<Row>;
  };

  const sealed = await fetchSealed();
  const subscription: MaterializedLiveQuerySubscription<Row> = client.subscribe(sealed);
  const stopOnChange = subscription.onChange(onSnapshot);

  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  const scheduleRenew = (expiresAt: number) => {
    if (closed) return;
    if (timer) clearTimeout(timer);
    const delay = Math.max(1000, expiresAt - Date.now() - 10_000);
    timer = setTimeout(async () => {
      if (closed) return;
      try {
        const next = await fetchSealed();
        scheduleRenew(next.expiresAt);
        await subscription.renew(next);
      } catch {
        timer = setTimeout(() => scheduleRenew(Date.now() + 2000), 1000);
      }
    }, delay);
  };
  scheduleRenew(sealed.expiresAt);

  return () => {
    closed = true;
    if (timer) clearTimeout(timer);
    stopOnChange();
    subscription.unsubscribe();
  };
}
