#!/usr/bin/env bash
# Encrypted PostgreSQL backup. Requires: pg_dump, gpg. Env: DIRECT_URL, BACKUP_GPG_RECIPIENT (public key id) , optional BACKUP_DIR.
set -euo pipefail
: "${DIRECT_URL:?DIRECT_URL is required}"
: "${BACKUP_GPG_RECIPIENT:?BACKUP_GPG_RECIPIENT is required (backups are always encrypted)}"
DIR="${BACKUP_DIR:-./backups}"; mkdir -p "$DIR"
OUT="$DIR/uie-$(date -u +%Y%m%dT%H%M%SZ).dump.gpg"
pg_dump --format=custom --no-owner --dbname="${DIRECT_URL%%\?*}" | gpg --batch --yes --encrypt --recipient "$BACKUP_GPG_RECIPIENT" --output "$OUT"
sha256sum "$OUT" > "$OUT.sha256"
echo "backup written: $OUT"
# Retention: keep 30 days locally; copy off-site (S3/R2 with object lock) from your scheduler.
find "$DIR" -name 'uie-*.gpg*' -mtime +30 -delete
