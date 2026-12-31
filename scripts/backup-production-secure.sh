#!/usr/bin/env bash
# ==============================================================================
# SECURE PRODUCTION BACKUP SCRIPT (OUTSIDE GIT REPOSITORY)
# ==============================================================================

set -euo pipefail
umask 077

PG_DUMP_BIN="${PG_DUMP_BIN:-$(command -v pg_dump || true)}"
if [ -z "${PG_DUMP_BIN}" ]; then
  echo "ERROR: pg_dump binary not found in PATH (set PG_DUMP_BIN if needed)." >&2
  exit 1
fi

if [ -z "${DB_URL:-}" ] && [ "${ALLOW_LOCAL_BACKUP:-false}" != "true" ]; then
  echo "ERROR: DB_URL is required for production backup. Set ALLOW_LOCAL_BACKUP=true only for local testing." >&2
  exit 1
fi

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_ROOT="${HOME}/.itams_backups"
TEMP_DIR="${BACKUP_ROOT}/.tmp_itams_prod_backup_${TIMESTAMP}_$$"
BACKUP_DIR="${BACKUP_ROOT}/itams_prod_backup_${TIMESTAMP}"

cleanup() {
  if [ -d "${TEMP_DIR}" ]; then
    rm -rf "${TEMP_DIR}"
  fi
}
trap cleanup EXIT

mkdir -p "${BACKUP_ROOT}" "${TEMP_DIR}"
chmod 700 "${BACKUP_ROOT}" "${TEMP_DIR}"

echo "================================================================="
echo "   ITAMS SECURE PRODUCTION BACKUP PROCEDURE"
echo "   Timestamp: ${TIMESTAMP}"
echo "   Destination: ${BACKUP_DIR}"
echo "================================================================="

if [ -n "${DB_URL:-}" ]; then
  export PGCONNINFO="${DB_URL}"
  "${PG_DUMP_BIN}" --dbname="${DB_URL}" --schema=public --schema=auth --schema=storage --schema-only -F p -f "${TEMP_DIR}/itams_schema_${TIMESTAMP}.sql"
  "${PG_DUMP_BIN}" --dbname="${DB_URL}" --schema=public --schema=auth --schema=storage --data-only -F p -f "${TEMP_DIR}/itams_data_${TIMESTAMP}.sql"
else
  LOCAL_DB="${LOCAL_DB_NAME:-itams_test}"
  "${PG_DUMP_BIN}" -h /tmp -d "${LOCAL_DB}" --schema=public --schema-only -F p -f "${TEMP_DIR}/itams_schema_${TIMESTAMP}.sql"
  "${PG_DUMP_BIN}" -h /tmp -d "${LOCAL_DB}" --schema=public --data-only -F p -f "${TEMP_DIR}/itams_data_${TIMESTAMP}.sql"
fi

if [ ! -s "${TEMP_DIR}/itams_schema_${TIMESTAMP}.sql" ]; then
  echo "ERROR: Schema dump is empty." >&2
  exit 1
fi

chmod 600 "${TEMP_DIR}"/*.sql

cat <<EOF > "${TEMP_DIR}/BACKUP_METADATA.json"
{
  "timestamp": "${TIMESTAMP}",
  "destination_dir": "${BACKUP_DIR}",
  "storage_bucket": "asset-photos",
  "created_by": "$(whoami)",
  "system": "$(uname -srm)"
}
EOF
chmod 600 "${TEMP_DIR}/BACKUP_METADATA.json"

mv "${TEMP_DIR}" "${BACKUP_DIR}"

echo "BACKUP PROCEDURE COMPLETE: ${BACKUP_DIR}"
