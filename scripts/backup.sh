#!/bin/sh
# PostgreSQL backup loop.
#
# Creates a compressed custom-format dump with `pg_dump -Fc`, verifies it,
# writes it to /backups with a timestamped name, then prunes backups older
# than the configured retention window. The newly-created backup is never
# deleted (its mtime is "now", so retention never matches it).
#
# Configuration (environment):
#   BACKUP_INTERVAL        interval between runs, e.g. "6h" (default 6h)
#   BACKUP_RETENTION_DAYS  delete dumps older than this many days (default 14)
#   PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE  standard libpq settings

set -u

BACKUP_INTERVAL="${BACKUP_INTERVAL:-6h}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
BACKUP_DIR="/backups"

log() {
  echo "[backup] $(date '+%Y-%m-%d %H:%M:%S') $*"
}

# Convert a duration like "6h", "30m", "90s", "2d" to seconds.
duration_to_seconds() {
  input="$1"
  unit="$(printf '%s' "$input" | grep -o '[smhd]$' || true)"
  num="$(printf '%s' "$input" | sed 's/[smhd]$//')"
  case "$unit" in
    s) mult=1 ;;
    m) mult=60 ;;
    h) mult=3600 ;;
    d) mult=86400 ;;
    *) mult=3600; num="${input:-6}" ;;
  esac
  echo $(( num * mult ))
}

run_backup() {
  timestamp="$(date '+%Y-%m-%d-%H-%M')"
  dest="${BACKUP_DIR}/kanban-${timestamp}.dump"
  tmp="${BACKUP_DIR}/kanban-${timestamp}.dump.tmp"

  log "creating backup ${dest}"

  if ! pg_dump -Fc -f "$tmp" "$PGDATABASE"; then
    log "ERROR: pg_dump failed for ${dest}"
    rm -f "$tmp"
    return 1
  fi

  if [ ! -s "$tmp" ]; then
    log "ERROR: dump ${dest} is empty; refusing to keep it"
    rm -f "$tmp"
    return 1
  fi

  mv "$tmp" "$dest"
  log "backup created: ${dest} ($(du -h "$dest" | cut -f1))"

  # Prune dumps older than retention. `find -mtime +N` matches files whose
  # modification time is more than N days ago, so the just-created dump is
  # never selected.
  if [ -n "$BACKUP_RETENTION_DAYS" ]; then
    log "pruning dumps older than ${BACKUP_RETENTION_DAYS} days"
    find "$BACKUP_DIR" -name 'kanban-*.dump' -mtime "+${BACKUP_RETENTION_DAYS}" -print -delete
  fi
}

interval_seconds="$(duration_to_seconds "$BACKUP_INTERVAL")"
log "starting backup loop (interval=${BACKUP_INTERVAL}=${interval_seconds}s, retention=${BACKUP_RETENTION_DAYS}d, dir=${BACKUP_DIR})"

# Run once immediately, then loop forever.
run_backup
while true; do
  sleep "$interval_seconds"
  run_backup
done
