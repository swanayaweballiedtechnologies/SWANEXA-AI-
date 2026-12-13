import { Pool } from "pg";
import { attachDatabasePool } from "@neon/functions";
import { createRemoteJWKSet, jwtVerify } from "jose";

function normalizeNeonConnectionString(raw?: string): string {
  const value = (raw || "").trim();
  if (!value) return "";
  try {
    const parsed = new URL(value);
    if (parsed.searchParams.get("sslmode") === "require") {
      parsed.searchParams.set("sslmode", "verify-full");
    }
    return parsed.toString();
  } catch {
    return value.replace(/sslmode=require/i, "sslmode=verify-full");
  }
}

const connectionString = normalizeNeonConnectionString(process.env.DATABASE_URL);
const pool = connectionString
  ? new Pool({
      connectionString,
      max: 5,
    })
  : null;

if (pool) {
  attachDatabasePool(pool);
}

let cachedJwksUrl = "";
let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks(): ReturnType<typeof createRemoteJWKSet> | null {
  const jwksUrl = (process.env.NEON_AUTH_JWKS_URL || "").trim();
  if (!jwksUrl) return null;
  if (!cachedJwks || cachedJwksUrl !== jwksUrl) {
    cachedJwksUrl = jwksUrl;
    cachedJwks = createRemoteJWKSet(new URL(jwksUrl));
  }
  return cachedJwks;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "GET" && (pathname === "/" || pathname === "/health")) {
      let postgresStatus: Record<string, unknown> = { configured: Boolean(pool) };
      if (pool) {
        try {
          const result = await pool.query(
            "SELECT current_database() AS database, current_user AS db_user, now()::text AS server_time"
          );
          postgresStatus = {
            configured: true,
            connected: true,
            ...(result.rows[0] || {}),
          };
        } catch (err: any) {
          postgresStatus = {
            configured: true,
            connected: false,
            error: err?.message || "Postgres query failed",
          };
        }
      }
      return jsonResponse({
        ok: true,
        service: "swanexa-neon-api",
        branch: process.env.NEON_BRANCH || null,
        postgres: postgresStatus,
        services: {
          authConfigured: Boolean(process.env.NEON_AUTH_BASE_URL && process.env.NEON_AUTH_JWKS_URL),
          aiGatewayConfigured: Boolean(process.env.NEON_AI_GATEWAY_BASE_URL && process.env.NEON_AI_GATEWAY_TOKEN),
          objectStorageConfigured: Boolean(process.env.AWS_ENDPOINT_URL_S3 && process.env.AWS_ACCESS_KEY_ID),
          realtimeConfigured: Boolean(process.env.NEON_REALTIME_URL && process.env.NEON_REALTIME_SECRET),
        },
      });
    }

    if (request.method === "GET" && pathname === "/me") {
      const authHeader = request.headers.get("authorization") || "";
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      if (!token) {
        return jsonResponse({ ok: false, error: "Missing Bearer token." }, 401);
      }
      const jwks = getJwks();
      const authBaseUrl = (process.env.NEON_AUTH_BASE_URL || "").trim();
      if (!jwks || !authBaseUrl) {
        return jsonResponse({ ok: false, error: "Neon Auth JWKS is not configured on this branch." }, 503);
      }
      try {
        const issuerOrigin = new URL(authBaseUrl).origin;
        const { payload } = await jwtVerify(token, jwks, {
          issuer: [issuerOrigin, authBaseUrl],
        });
        return jsonResponse({ ok: true, user: payload });
      } catch {
        return jsonResponse({ ok: false, error: "Invalid or expired Neon Auth token." }, 401);
      }
    }

    if (request.method === "GET" && pathname === "/models") {
      const baseUrl = (process.env.NEON_AI_GATEWAY_BASE_URL || "").trim().replace(/\/+$/, "");
      const token = (process.env.NEON_AI_GATEWAY_TOKEN || "").trim();
      if (!baseUrl || !token) {
        return jsonResponse({ ok: false, error: "Neon AI Gateway is not configured on this branch." }, 503);
      }
      const upstream = await fetch(`${baseUrl}/v1/models`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await upstream.json().catch(() => ({}));
      return jsonResponse({ ok: upstream.ok, status: upstream.status, data }, upstream.ok ? 200 : upstream.status);
    }

    return jsonResponse({ ok: false, error: "Route not found" }, 404);
  },
};
