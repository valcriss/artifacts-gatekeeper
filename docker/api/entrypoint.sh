#!/bin/sh
set -eu

DATABASE_HOST="${DATABASE_HOST:-postgres}"
DATABASE_PORT="${DATABASE_PORT:-5432}"

wait_for_db() {
  until pg_isready -h "$DATABASE_HOST" -p "$DATABASE_PORT" >/dev/null 2>&1; do
    echo "waiting for postgres..."
    sleep 2
  done
}

run_migrations() {
  pnpm prisma:generate
  pnpm prisma:migrate
}

wait_for_db
run_migrations
exec "$@"

