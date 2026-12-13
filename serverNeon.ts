/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import crypto from 'crypto';
import { Pool } from 'pg';
import { attachDatabasePool } from '@neon/functions';
import { functionBaseUrl } from '@neon/env';
import { createRealtime, rawSql } from '@neon/realtime/server';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { requireAuth, type AuthenticatedRequest } from './serverAuth.ts';
import {
  getS3Config,
  putPrivateS3Object,
  createPresignedS3GetUrl,
  getPrivateS3ObjectBytes,
} from './serverS3Storage.ts';

function normalizeNeonPostgresUrl(raw?: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  try {
    const parsed = new URL(value);
    if (parsed.searchParams.get('sslmode') === 'require') {
      parsed.searchParams.set('sslmode', 'verify-full');
    }
    return parsed.toString();
  } catch {
    return value.replace(/sslmode=require/i, 'sslmode=verify-full');
  }
}

function extractDatabaseName(raw?: string): string {
  const value = (raw || '').trim();
  if (!value) return 'neondb';
  try {
    const parsed = new URL(value);
    const db = parsed.pathname.replace(/^\/+/, '').trim();
    return db || 'neondb';
  } catch {
    return 'neondb';
  }
}

let cachedPooledUrl = '';
let cachedPool: Pool | null = null;

export function getNeonPgPool(): Pool | null {
  const url = normalizeNeonPostgresUrl(process.env.DATABASE_URL);
  if (!url) return null;
  if (!cachedPool || cachedPooledUrl !== url) {
    cachedPooledUrl = url;
    cachedPool = new Pool({ connectionString: url, max: 10 });
    attachDatabasePool(cachedPool);
  }
  return cachedPool;
}

export function getNeonDirectPool(): Pool | null {
  const url = normalizeNeonPostgresUrl(
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
  );
  if (!url) return null;
  const directPool = new Pool({ connectionString: url, max: 3 });
  attachDatabasePool(directPool);
  return directPool;
}

let cachedJwksUrl = '';
let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getNeonAuthJwks(): ReturnType<typeof createRemoteJWKSet> | null {
  const jwksUrl = (process.env.NEON_AUTH_JWKS_URL || '').trim();
  if (!jwksUrl) return null;
  if (!cachedJwks || cachedJwksUrl !== jwksUrl) {
    cachedJwksUrl = jwksUrl;
    cachedJwks = createRemoteJWKSet(new URL(jwksUrl));
  }
  return cachedJwks;
}

function getNeonRealtimeServer() {
  const secret = (process.env.NEON_REALTIME_SECRET || '').trim();
  if (!secret) return null;
  const dbName = extractDatabaseName(process.env.DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);
  return createRealtime({
    secret,
    db: dbName,
    debugMode: process.env.NODE_ENV !== 'production',
  });
}

let schemaInitialized = false;

export async function initNeonPostgresSchema(): Promise<{
  initialized: boolean;
  reason?: string;
}> {
  if (schemaInitialized) return { initialized: true };
  const directPool = getNeonDirectPool();
  if (!directPool) {
    return { initialized: false, reason: 'DATABASE_URL / DATABASE_URL_UNPOOLED not configured.' };
  }
  try {
    // Tables queried by Neon Realtime MUST have a primary key and NO Row-Level Security.
    await directPool.query(`
      CREATE TABLE IF NOT EXISTS neon_facility_events (
        id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        title TEXT NOT NULL,
        payload JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_by TEXT NOT NULL DEFAULT 'system',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_neon_facility_events_org_created
        ON neon_facility_events (org_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS neon_object_assets (
        id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        bucket TEXT NOT NULL,
        object_key TEXT NOT NULL,
        content_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        created_by TEXT NOT NULL DEFAULT 'system',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (bucket, object_key)
      );
      CREATE INDEX IF NOT EXISTS idx_neon_object_assets_org_created
        ON neon_object_assets (org_id, created_at DESC);
    `);
    schemaInitialized = true;
    return { initialized: true };
  } catch (err: any) {
    return { initialized: false, reason: err?.message || 'Schema migration failed.' };
  } finally {
    await directPool.end().catch(() => undefined);
  }
}

export async function verifyNeonAuthJwt(token: string) {
  const jwks = getNeonAuthJwks();
  const authBaseUrl = (process.env.NEON_AUTH_BASE_URL || '').trim();
  if (!jwks || !authBaseUrl) {
    throw new Error('NEON_AUTH_BASE_URL or NEON_AUTH_JWKS_URL is not configured.');
  }
  const issuerOrigin = new URL(authBaseUrl).origin;
  const { payload } = await jwtVerify(token, jwks, {
    issuer: [issuerOrigin, authBaseUrl],
  });
  return payload;
}

export function createNeonRouter(): express.Router {
  const router = express.Router();

  // Public non-secret client configuration (used by browser @neon/auth & @neon/realtime clients)
  router.get('/config', (_req, res) => {
    const authBaseUrl = (process.env.NEON_AUTH_BASE_URL || '').trim() || null;
    const realtimeUrl = (process.env.NEON_REALTIME_URL || '').trim() || null;
    const s3Cfg = getS3Config('assets');

    return res.json({
      ok: true,
      branch: process.env.NEON_BRANCH || null,
      branchId: process.env.NEON_BRANCH_ID || null,
      authBaseUrl,
      realtimeUrl,
      services: {
        postgres: Boolean(process.env.DATABASE_URL),
        auth: Boolean(authBaseUrl && process.env.NEON_AUTH_JWKS_URL),
        aiGateway: Boolean(process.env.NEON_AI_GATEWAY_BASE_URL && process.env.NEON_AI_GATEWAY_TOKEN),
        objectStorage: s3Cfg.configured && s3Cfg.provider === 'neon-object-storage',
        functions: Boolean(process.env.NEON_BRANCH_ID && process.env.NEON_FUNCTION_HOST_SUFFIX),
        realtime: Boolean(realtimeUrl && process.env.NEON_REALTIME_SECRET),
      },
    });
  });

  // Comprehensive non-secret diagnostics across all 6 Neon services
  router.get('/health', async (_req, res) => {
    const pool = getNeonPgPool();
    let postgres: Record<string, unknown> = { configured: Boolean(pool), connected: false };
    if (pool) {
      try {
        await initNeonPostgresSchema();
        const r = await pool.query(
          'SELECT current_database() AS database, current_user AS db_user, now()::text AS server_time'
        );
        postgres = {
          configured: true,
          connected: true,
          schemaInitialized,
          database: r.rows[0]?.database,
          serverTime: r.rows[0]?.server_time,
        };
      } catch (err: any) {
        postgres = { configured: true, connected: false, error: err?.message || 'Connection failed' };
      }
    }

    const s3Cfg = getS3Config('assets');
    let fnHelloUrl: string | null = null;
    let fnApiUrl: string | null = null;
    try {
      fnHelloUrl = functionBaseUrl('hello', process.env);
      fnApiUrl = functionBaseUrl('api', process.env);
    } catch {
      // NEON_BRANCH_ID / NEON_FUNCTION_HOST_SUFFIX not injected yet
    }

    return res.json({
      ok: true,
      branch: process.env.NEON_BRANCH || null,
      postgres,
      auth: {
        configured: Boolean(process.env.NEON_AUTH_BASE_URL && process.env.NEON_AUTH_JWKS_URL),
        baseUrl: process.env.NEON_AUTH_BASE_URL || null,
      },
      aiGateway: {
        configured: Boolean(process.env.NEON_AI_GATEWAY_BASE_URL && process.env.NEON_AI_GATEWAY_TOKEN),
        baseUrl: process.env.NEON_AI_GATEWAY_BASE_URL || null,
      },
      objectStorage: {
        configured: s3Cfg.configured,
        provider: s3Cfg.provider,
        endpoint: s3Cfg.endpoint || null,
        region: s3Cfg.region,
        defaultBucket: s3Cfg.bucket || 'assets',
      },
      functions: {
        configured: Boolean(fnHelloUrl && fnApiUrl),
        helloUrl: fnHelloUrl,
        apiUrl: fnApiUrl,
      },
      realtime: {
        configured: Boolean(process.env.NEON_REALTIME_URL && process.env.NEON_REALTIME_SECRET),
        url: process.env.NEON_REALTIME_URL || null,
      },
    });
  });

  // Postgres: read and write events returning transaction txid for Realtime awaitTxId()
  router.get('/postgres/events', requireAuth, async (req: AuthenticatedRequest, res) => {
    const pool = getNeonPgPool();
    if (!pool) {
      return res.status(503).json({ ok: false, error: 'Neon Postgres DATABASE_URL is not configured.' });
    }
    await initNeonPostgresSchema();
    const orgId = req.authUser?.tenantId || 'ten-swanaya-academy';
    const result = await pool.query(
      `SELECT id, org_id, event_type, title, payload, created_by, created_at
       FROM neon_facility_events
       WHERE org_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [orgId]
    );
    return res.json({ ok: true, orgId, events: result.rows });
  });

  router.post('/postgres/events', requireAuth, async (req: AuthenticatedRequest, res) => {
    const pool = getNeonPgPool();
    if (!pool) {
      return res.status(503).json({ ok: false, error: 'Neon Postgres DATABASE_URL is not configured.' });
    }
    await initNeonPostgresSchema();
    const orgId = req.authUser?.tenantId || 'ten-swanaya-academy';
    const eventType = String(req.body?.eventType || 'FACILITY_SYNC').slice(0, 64);
    const title = String(req.body?.title || '').trim().slice(0, 200);
    if (!title) {
      return res.status(400).json({ ok: false, error: 'Event title is required.' });
    }
    const payload = typeof req.body?.payload === 'object' && req.body.payload !== null ? req.body.payload : {};
    const id = `nev-${crypto.randomBytes(8).toString('hex')}`;
    const createdBy = req.authUser?.sub || 'system';

    const result = await pool.query(
      `INSERT INTO neon_facility_events (id, org_id, event_type, title, payload, created_by)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6)
       RETURNING id, org_id, event_type, title, payload, created_by, created_at, pg_current_xact_id()::text AS txid`,
      [id, orgId, eventType, title, JSON.stringify(payload), createdBy]
    );
    return res.status(201).json({
      ok: true,
      kind: 'committed',
      txid: result.rows[0]?.txid,
      event: result.rows[0],
    });
  });

  // Object Storage: S3 PutObject + GetObject + getSignedUrl (defaults to "assets" bucket)
  router.post('/storage/objects', requireAuth, async (req: AuthenticatedRequest, res) => {
    const bucket = String(req.body?.bucket || 'assets').trim();
    if (!['assets', 'uploads'].includes(bucket)) {
      return res.status(400).json({ ok: false, error: 'Bucket must be "assets" or "uploads".' });
    }
    const rawKey = String(req.body?.key || 'uploads/file.txt').trim().replace(/^\/+/, '');
    if (!rawKey || rawKey.includes('..')) {
      return res.status(400).json({ ok: false, error: 'Invalid object key.' });
    }
    const contentType = String(req.body?.contentType || 'text/plain; charset=utf-8').slice(0, 120);
    const bodyText = typeof req.body?.body === 'string' ? req.body.body : 'Hello World!';
    const payloadBuf = Buffer.from(bodyText, 'utf8');

    const putRes = await putPrivateS3Object(rawKey, payloadBuf, contentType, bucket);
    if (!putRes.ok) {
      return res.status(503).json({ ok: false, error: putRes.error });
    }

    const signedUrl = await createPresignedS3GetUrl(rawKey, 3600, bucket);
    const verifyDownload = await getPrivateS3ObjectBytes(rawKey, bucket);

    const pool = getNeonPgPool();
    if (pool) {
      await initNeonPostgresSchema();
      const orgId = req.authUser?.tenantId || 'ten-swanaya-academy';
      await pool
        .query(
          `INSERT INTO neon_object_assets (id, org_id, bucket, object_key, content_type, size_bytes, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (bucket, object_key) DO UPDATE
             SET content_type = EXCLUDED.content_type,
                 size_bytes = EXCLUDED.size_bytes,
                 created_by = EXCLUDED.created_by,
                 created_at = now()`,
          [
            `nobj-${crypto.randomBytes(8).toString('hex')}`,
            orgId,
            bucket,
            rawKey,
            contentType,
            payloadBuf.byteLength,
            req.authUser?.sub || 'system',
          ]
        )
        .catch(() => undefined);
    }

    return res.status(201).json({
      ok: true,
      bucket,
      key: rawKey,
      etag: putRes.etag || null,
      sizeBytes: payloadBuf.byteLength,
      signedUrl,
      verifiedRoundTripBytes: verifyDownload.bytes ? verifyDownload.bytes.byteLength : 0,
    });
  });

  // AI Gateway: list live catalog models & run chat completion via /v1
  router.get('/ai/models', requireAuth, async (_req, res) => {
    const baseUrl = (process.env.NEON_AI_GATEWAY_BASE_URL || '').trim().replace(/\/+$/, '');
    const token = (process.env.NEON_AI_GATEWAY_TOKEN || '').trim();
    if (!baseUrl || !token) {
      return res.status(503).json({
        ok: false,
        error: 'NEON_AI_GATEWAY_BASE_URL / NEON_AI_GATEWAY_TOKEN are not configured.',
      });
    }
    const upstream = await fetch(`${baseUrl}/v1/models`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await upstream.json().catch(() => ({}));
    return res.status(upstream.ok ? 200 : upstream.status).json({
      ok: upstream.ok,
      models: Array.isArray(data?.data) ? data.data : [],
      raw: data,
    });
  });

  router.post('/ai/chat', requireAuth, async (req, res) => {
    const baseUrl = (process.env.NEON_AI_GATEWAY_BASE_URL || '').trim().replace(/\/+$/, '');
    const token = (process.env.NEON_AI_GATEWAY_TOKEN || '').trim();
    if (!baseUrl || !token) {
      return res.status(503).json({
        ok: false,
        error: 'NEON_AI_GATEWAY_BASE_URL / NEON_AI_GATEWAY_TOKEN are not configured.',
      });
    }
    const model = String(req.body?.model || 'gemini-3-flash').trim();
    const prompt = String(req.body?.prompt || '').trim();
    if (!prompt) {
      return res.status(400).json({ ok: false, error: 'Prompt is required.' });
    }
    const upstream = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return res.status(upstream.status).json({
        ok: false,
        error: data?.error?.message || data?.unavailable_reason || 'Neon AI Gateway request failed.',
        details: data,
      });
    }
    return res.json({
      ok: true,
      model,
      reply: data?.choices?.[0]?.message?.content || '',
      usage: data?.usage || null,
    });
  });

  // Neon Managed Auth: verify a Managed Better Auth Bearer JWT via NEON_AUTH_JWKS_URL
  router.get('/auth/verify', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ ok: false, error: 'Missing Bearer token.' });
    }
    try {
      const payload = await verifyNeonAuthJwt(token);
      return res.json({ ok: true, claims: payload });
    } catch (err: any) {
      return res.status(401).json({ ok: false, error: err?.message || 'Invalid Neon Auth JWT.' });
    }
  });

  // Neon Realtime: seal an authorized live SQL query with NEON_REALTIME_SECRET
  router.post('/realtime/seal', requireAuth, async (req: AuthenticatedRequest, res) => {
    const realtime = getNeonRealtimeServer();
    if (!realtime) {
      return res.status(503).json({
        ok: false,
        error: 'NEON_REALTIME_SECRET is not configured.',
      });
    }
    await initNeonPostgresSchema();
    const orgId = req.authUser?.tenantId || 'ten-swanaya-academy';
    const query = rawSql<{
      id: string;
      org_id: string;
      event_type: string;
      title: string;
      payload: Record<string, unknown>;
      created_by: string;
      created_at: string;
    }>(
      `SELECT id, org_id, event_type, title, payload, created_by, created_at
       FROM neon_facility_events
       WHERE org_id = $1
       ORDER BY created_at DESC
       LIMIT 25`,
      [orgId]
    );
    const sealed = await realtime.seal({ query });
    return res.json({ ok: true, sealed });
  });

  // Neon Functions: invoke deployed/local branch functions via functionBaseUrl()
  router.get('/functions/invoke', requireAuth, async (req, res) => {
    const slug = String(req.query.slug || 'api').trim();
    if (slug !== 'hello' && slug !== 'api') {
      return res.status(400).json({ ok: false, error: 'Unsupported function slug. Allowed: hello, api.' });
    }
    const subpath = typeof req.query.path === 'string' && req.query.path.startsWith('/')
      ? req.query.path
      : slug === 'api'
        ? '/health'
        : '';

    let targetBaseUrl = '';
    try {
      targetBaseUrl = functionBaseUrl(slug, process.env);
    } catch (err: any) {
      return res.status(503).json({
        ok: false,
        error: err?.message || 'Neon Functions environment variables are not injected.',
      });
    }

    const upstream = await fetch(`${targetBaseUrl}${subpath}`);
    const contentType = upstream.headers.get('content-type') || '';
    const body = contentType.includes('application/json')
      ? await upstream.json().catch(() => null)
      : await upstream.text().catch(() => '');

    return res.status(upstream.ok ? 200 : upstream.status).json({
      ok: upstream.ok,
      slug,
      url: `${targetBaseUrl}${subpath}`,
      status: upstream.status,
      body,
    });
  });

  return router;
}
