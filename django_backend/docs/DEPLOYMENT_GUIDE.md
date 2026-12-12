# SWANNEXA AI — Production Deployment Guide (Django + PostgreSQL + Celery + S3)

## 1. Prerequisites
- Docker Engine 24+ & Docker Compose v2
- PostgreSQL 16 managed instance or container
- Redis 7 for caching, rate limiting, and Celery broker/results
- S3-compatible bucket (AWS S3 / Cloudflare R2 / MinIO) for private tenant media & encrypted database backups

## 2. Environment Setup
1. Copy `django_backend/.env.example` to `django_backend/.env`.
2. Populate strong random values for `DJANGO_SECRET_KEY` and `POSTGRES_PASSWORD`.
3. Configure `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, and `DJANGO_CSRF_TRUSTED_ORIGINS` with your HTTPS production domains.

## 3. Provisioning & Non-Destructive Data Migration
```bash
cd django_backend
docker compose up -d postgres redis
docker compose run --rm django_api python manage.py migrate
docker compose run --rm django_api python manage.py migrate_from_legacy --dry-run
docker compose run --rm django_api python manage.py migrate_from_legacy
docker compose up -d
```

## 4. API Documentation & Health Endpoints
- Healthcheck: `GET /health/`
- OpenAPI Schema: `GET /api/schema/`
- Swagger UI: `GET /api/docs/`
- ReDoc UI: `GET /api/redoc/`

## 5. Automated Backups & Recovery
- Celery Beat schedules nightly manifest checks at 02:00 IST.
- Execute physical `pg_dump` archival via cron/systemd:
  ```bash
  ./django_backend/scripts/backup_postgres.sh
  ```
- Point the React frontend to Django via `.env`:
  ```env
  VITE_API_BACKEND_MODE="django"
  VITE_DJANGO_API_URL="https://api.swanexa.ai"
  ```
