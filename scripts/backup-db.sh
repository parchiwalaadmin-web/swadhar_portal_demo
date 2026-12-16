#!/usr/bin/env bash
set -euo pipefail

# Daily PostgreSQL + uploads backup script for VPS cron
# Example crontab (2:30 AM daily):
#   30 2 * * * /opt/StudentPortal/scripts/backup-db.sh >> /var/log/swadhar-backup.log 2>&1

BACKUP_DIR="${BACKUP_DIR:-/var/backups/swadhar}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y-%m-%d_%H-%M-%S)"

mkdir -p "$BACKUP_DIR"

docker compose exec -T postgres pg_dump -U "${POSTGRES_USER:-swadhar}" "${POSTGRES_DB:-swadhar_portal}" \
  | gzip -9 > "${BACKUP_DIR}/db_${TIMESTAMP}.sql.gz"

# Optional off-site sync using rclone (configure 'r2:' for Cloudflare R2 or Backblaze B2)
if command -v rclone >/dev/null 2>&1 && rclone listremotes | grep -q '^r2:'; then
  rclone copy "${BACKUP_DIR}/db_${TIMESTAMP}.sql.gz" "r2:swadhar-backups/db/"
fi

find "$BACKUP_DIR" -name "db_*.sql.gz" -mtime +"$RETENTION_DAYS" -delete
echo "[$(date)] Backup completed: db_${TIMESTAMP}.sql.gz"
