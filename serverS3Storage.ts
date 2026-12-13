/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface S3RuntimeConfig {
  configured: boolean;
  provider: 'neon-object-storage' | 'custom-s3' | 'unconfigured';
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
  defaultTtlSeconds: number;
}

export function getS3Config(bucketOverride?: string): S3RuntimeConfig {
  const endpoint = (
    process.env.AWS_ENDPOINT_URL_S3 ||
    process.env.S3_ENDPOINT ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const region = (process.env.AWS_REGION || process.env.S3_REGION || 'us-east-2').trim();
  const hasAwsNeonEnv = Boolean(
    process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY &&
      process.env.AWS_ENDPOINT_URL_S3
  );
  const bucket = (
    bucketOverride ||
    process.env.NEON_OBJECT_STORAGE_BUCKET ||
    process.env.S3_BUCKET ||
    (hasAwsNeonEnv ? 'assets' : '')
  ).trim();
  const accessKeyId = (
    process.env.AWS_ACCESS_KEY_ID ||
    process.env.S3_ACCESS_KEY_ID ||
    ''
  ).trim();
  const secretAccessKey = (
    process.env.AWS_SECRET_ACCESS_KEY ||
    process.env.S3_SECRET_ACCESS_KEY ||
    ''
  ).trim();
  const forcePathStyle = (process.env.S3_FORCE_PATH_STYLE || 'true').toLowerCase() !== 'false';
  const defaultTtlSeconds = Math.min(3600, Math.max(60, Number(process.env.S3_SIGNED_URL_TTL_SECONDS || 3600)));

  const configured = Boolean(bucket && accessKeyId && secretAccessKey && (endpoint || !hasAwsNeonEnv));
  const provider: S3RuntimeConfig['provider'] = !configured
    ? 'unconfigured'
    : hasAwsNeonEnv
      ? 'neon-object-storage'
      : 'custom-s3';

  return {
    configured,
    provider,
    endpoint: endpoint || (bucket ? `https://s3.${region}.amazonaws.com` : ''),
    region,
    bucket,
    accessKeyId,
    secretAccessKey,
    forcePathStyle,
    defaultTtlSeconds,
  };
}

function buildAwsS3Client(cfg: S3RuntimeConfig): S3Client {
  return new S3Client({
    region: cfg.region,
    endpoint: cfg.endpoint || undefined,
    forcePathStyle: true, // Required by Neon Object Storage (path-style + SigV4)
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
}

export async function putPrivateS3Object(
  objectKey: string,
  buffer: Buffer | string,
  contentType: string,
  bucketOverride?: string
): Promise<{ ok: boolean; bucket: string; key: string; etag?: string; error?: string }> {
  const cfg = getS3Config(bucketOverride);
  const cleanKey = objectKey.replace(/^\/+/, '');
  if (!cfg.configured) {
    return {
      ok: false,
      bucket: cfg.bucket,
      key: cleanKey,
      error: 'S3 / Neon Object Storage credentials are not configured.',
    };
  }

  try {
    const s3 = buildAwsS3Client(cfg);
    const out = await s3.send(
      new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: cleanKey,
        Body: buffer,
        ContentType: contentType,
      })
    );
    return {
      ok: true,
      bucket: cfg.bucket,
      key: cleanKey,
      etag: out.ETag,
    };
  } catch (err: any) {
    return {
      ok: false,
      bucket: cfg.bucket,
      key: cleanKey,
      error: `Object Storage upload failed: ${err?.message || String(err)}`,
    };
  }
}

export async function getPrivateS3ObjectBytes(
  objectKey: string,
  bucketOverride?: string
): Promise<{ ok: boolean; bytes?: Uint8Array; contentType?: string; error?: string }> {
  const cfg = getS3Config(bucketOverride);
  const cleanKey = objectKey.replace(/^\/+/, '');
  if (!cfg.configured) {
    return { ok: false, error: 'S3 / Neon Object Storage credentials are not configured.' };
  }
  try {
    const s3 = buildAwsS3Client(cfg);
    const out = await s3.send(
      new GetObjectCommand({
        Bucket: cfg.bucket,
        Key: cleanKey,
      })
    );
    const bytes = await out.Body?.transformToByteArray();
    return {
      ok: true,
      bytes,
      contentType: out.ContentType,
    };
  } catch (err: any) {
    return { ok: false, error: `Object Storage download failed: ${err?.message || String(err)}` };
  }
}

export async function deletePrivateS3Object(objectKey: string, bucketOverride?: string): Promise<void> {
  const cfg = getS3Config(bucketOverride);
  if (!cfg.configured) return;
  const cleanKey = objectKey.replace(/^\/+/, '');
  try {
    const s3 = buildAwsS3Client(cfg);
    await s3.send(
      new DeleteObjectCommand({
        Bucket: cfg.bucket,
        Key: cleanKey,
      })
    );
  } catch {
    // Ignore cleanup errors
  }
}

export async function createPresignedS3GetUrl(
  objectKey: string,
  ttlSeconds?: number,
  bucketOverride?: string
): Promise<string> {
  const cfg = getS3Config(bucketOverride);
  const expiresIn = Math.min(3600, Math.max(60, ttlSeconds || cfg.defaultTtlSeconds));
  const cleanKey = objectKey.replace(/^\/+/, '');
  const s3 = buildAwsS3Client(cfg);
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: cfg.bucket,
      Key: cleanKey,
    }),
    { expiresIn }
  );
}

// Expiring HMAC signed URLs for the private server-side vault fallback (when S3 env vars are unset)
const FALLBACK_SIGNING_SECRET =
  process.env.AUTH_TOKEN_SECRET || crypto.randomBytes(32).toString('hex');

export function signVaultAttachmentDownload(
  attachmentId: string,
  organizationId: string,
  ttlSeconds = 300
): { expiresAt: number; signature: string } {
  const expiresAt = Math.floor(Date.now() / 1000) + Math.min(3600, Math.max(60, ttlSeconds));
  const payload = `${attachmentId}:${organizationId}:${expiresAt}`;
  const signature = crypto.createHmac('sha256', FALLBACK_SIGNING_SECRET).update(payload).digest('hex');
  return { expiresAt, signature };
}

export function verifyVaultAttachmentSignature(
  attachmentId: string,
  organizationId: string,
  expiresAtStr: string,
  sig: string
): boolean {
  const expiresAt = Number(expiresAtStr);
  if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const payload = `${attachmentId}:${organizationId}:${expiresAt}`;
  const expected = crypto.createHmac('sha256', FALLBACK_SIGNING_SECRET).update(payload).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(sig || '', 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function inspectFacilityFileMagicBytes(buffer: Buffer, originalName: string): {
  valid: boolean;
  mimeType: string;
  extension: string;
  error?: string;
} {
  if (!buffer || buffer.length === 0) {
    return { valid: false, mimeType: '', extension: '', error: 'Uploaded file is empty.' };
  }
  if (buffer.length > 10 * 1024 * 1024) {
    return { valid: false, mimeType: '', extension: '', error: 'File exceeds the 10 MB maximum upload limit.' };
  }
  const lower = (originalName || '').toLowerCase();
  // %PDF-
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-' && lower.endsWith('.pdf')) {
    return { valid: true, mimeType: 'application/pdf', extension: 'pdf' };
  }
  // PNG
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
    (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg'))
  ) {
    return { valid: true, mimeType: 'image/png', extension: 'png' };
  }
  // JPEG
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff &&
    (lower.endsWith('.jpg') || lower.endsWith('.jpeg'))
  ) {
    return { valid: true, mimeType: 'image/jpeg', extension: 'jpg' };
  }
  // WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP' &&
    lower.endsWith('.webp')
  ) {
    return { valid: true, mimeType: 'image/webp', extension: 'webp' };
  }
  return {
    valid: false,
    mimeType: '',
    extension: '',
    error: 'Invalid file signature or extension. Only verified PDF, PNG, JPEG, and WebP files are allowed.',
  };
}
