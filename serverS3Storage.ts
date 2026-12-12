/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';

export interface S3RuntimeConfig {
  configured: boolean;
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
  defaultTtlSeconds: number;
}

export function getS3Config(): S3RuntimeConfig {
  const endpoint = (process.env.S3_ENDPOINT || '').trim().replace(/\/+$/, '');
  const region = (process.env.S3_REGION || 'us-east-1').trim();
  const bucket = (process.env.S3_BUCKET || '').trim();
  const accessKeyId = (process.env.S3_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.S3_SECRET_ACCESS_KEY || '').trim();
  const forcePathStyle = (process.env.S3_FORCE_PATH_STYLE || 'true').toLowerCase() !== 'false';
  const defaultTtlSeconds = Math.min(3600, Math.max(60, Number(process.env.S3_SIGNED_URL_TTL_SECONDS || 300)));

  const configured = Boolean(bucket && accessKeyId && secretAccessKey);
  return {
    configured,
    endpoint: endpoint || (bucket ? `https://s3.${region}.amazonaws.com` : ''),
    region,
    bucket,
    accessKeyId,
    secretAccessKey,
    forcePathStyle,
    defaultTtlSeconds,
  };
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function encodeS3Key(key: string): string {
  return key
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function buildS3Target(cfg: S3RuntimeConfig, objectKey: string): { url: URL; host: string; canonicalUri: string } {
  const base = new URL(cfg.endpoint);
  const encodedKey = encodeS3Key(objectKey.replace(/^\/+/, ''));
  if (cfg.forcePathStyle) {
    const path = `/${encodeURIComponent(cfg.bucket)}/${encodedKey}`;
    return {
      url: new URL(path, base),
      host: base.host,
      canonicalUri: path,
    };
  }
  const vhostUrl = new URL(`${base.protocol}//${cfg.bucket}.${base.host}/${encodedKey}`);
  return {
    url: vhostUrl,
    host: vhostUrl.host,
    canonicalUri: `/${encodedKey}`,
  };
}

function getSigningKey(secretKey: string, dateStamp: string, region: string, service = 's3'): Buffer {
  const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  return hmacSha256(kService, 'aws4_request');
}

export async function putPrivateS3Object(
  objectKey: string,
  buffer: Buffer,
  contentType: string
): Promise<{ ok: boolean; error?: string }> {
  const cfg = getS3Config();
  if (!cfg.configured) {
    return { ok: false, error: 'S3 storage credentials are not configured.' };
  }

  const target = buildS3Target(cfg, objectKey);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(buffer);

  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${target.host}\n` +
    `x-amz-acl:private\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-acl;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'PUT',
    target.canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const scope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = getSigningKey(cfg.secretAccessKey, dateStamp, cfg.region);
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(target.url.toString(), {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
      'x-amz-acl': 'private',
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    body: new Uint8Array(buffer),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    return { ok: false, error: `S3 upload failed (${res.status}): ${errBody.slice(0, 200)}` };
  }
  return { ok: true };
}

export async function deletePrivateS3Object(objectKey: string): Promise<void> {
  const cfg = getS3Config();
  if (!cfg.configured) return;
  const target = buildS3Target(cfg, objectKey);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex('');

  const canonicalHeaders =
    `host:${target.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = ['DELETE', target.canonicalUri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const signingKey = getSigningKey(cfg.secretAccessKey, dateStamp, cfg.region);
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  await fetch(target.url.toString(), {
    method: 'DELETE',
    headers: {
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
  }).catch(() => undefined);
}

export function createPresignedS3GetUrl(objectKey: string, ttlSeconds?: number): string {
  const cfg = getS3Config();
  const expires = Math.min(3600, Math.max(60, ttlSeconds || cfg.defaultTtlSeconds));
  const target = buildS3Target(cfg, objectKey);

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${cfg.region}/s3/aws4_request`;

  const queryParams: [string, string][] = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${cfg.accessKeyId}/${scope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expires)],
    ['X-Amz-SignedHeaders', 'host'],
  ];
  queryParams.sort((a, b) => a[0].localeCompare(b[0]));
  const canonicalQuery = queryParams
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

  const canonicalRequest = [
    'GET',
    target.canonicalUri,
    canonicalQuery,
    `host:${target.host}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const signingKey = getSigningKey(cfg.secretAccessKey, dateStamp, cfg.region);
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');

  return `${target.url.origin}${target.canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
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
