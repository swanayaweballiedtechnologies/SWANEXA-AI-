#!/usr/bin/env bash
set -euo pipefail

# SWANNEXA AI — Automated PostgreSQL 16 Backup & Retention Script
# Reads connection details strictly from environment variables (never hardcoded secrets).

BACKUP_DIR="${BACKUP_DIR:-/var/backups/swanexa}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/swanexa_${POSTGRES_DB:-swanexa_erp}_${STAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

echo "[SWANNEXA Backup] Exporting PostgreSQL database '${POSTGRES_DB:-swanexa_erp}'..."
PGPASSWORD="${POSTGRES_PASSWORD:?POSTGRES_PASSWORD must be set}" \
  pg_dump \
    --host="${POSTGRES_HOST:-localhost}" \
    --port="${POSTGRES_PORT:-5432}" \
    --username="${POSTGRES_USER:-swanexa_app}" \
    --format=plain \
    --no-owner \
    --no-acl \
    "${POSTGRES_DB:-swanexa_erp}" | gzip -9 > "${OUT_FILE}"

sha256sum "${OUT_FILE}" > "${OUT_FILE}.sha256"

if [[ -n "${AWS_STORAGE_BUCKET_NAME:-}" ]] && command -v aws >/dev/null 2>&1; then
  aws s3 cp "${OUT_FILE}" "s3://${AWS_STORAGE_BUCKET_NAME}/backups/$(basename "${OUT_FILE}")"
  aws s3 cp "${OUT_FILE}.sha256" "s3://${AWS_STORAGE_BUCKET_NAME}/backups/$(basename "${OUT_FILE}.sha256")"
fi

find "${BACKUP_DIR}" -type f -name "swanexa_*.sql.gz*" -mtime +"${RETENTION_DAYS}" -delete
echo "[SWANNEXA Backup] Completed: ${OUT_FILE}"
