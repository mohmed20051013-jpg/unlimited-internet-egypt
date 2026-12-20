#!/usr/bin/env bash
# Restore into an EMPTY database. Usage: restore.sh backups/uie-XXXX.dump.gpg   (needs your private GPG key)
set -euo pipefail
FILE="${1:?backup file required}"; : "${DIRECT_URL:?DIRECT_URL is required}"
sha256sum -c "$FILE.sha256"
gpg --batch --decrypt "$FILE" | pg_restore --no-owner --clean --if-exists --dbname="${DIRECT_URL%%\?*}"
echo "restored. Now run: npm run db:constraints   (re-applies triggers/indexes idempotently) and verify with GET /api/health"
