# Artifacts Gatekeeper

Focused software supply chain governance for `npm`, `python`, and `docker` artifacts.

## Local development

1. Copy [`.env.example`](/C:/Users/silve/Documents/GitHub/artifacts-gatekeeper/.env.example) to `.env`.
2. Start local infrastructure and services:

```bash
docker compose -f docker-compose.dev.yml up --build
```

3. Seed default users and scoring config:

```bash
npx pnpm db:seed
```

## Default accounts

- `admin@gatekeeper.local` / `admin123`
- `guest@gatekeeper.local` / `guest123`

## Useful commands

```bash
npx pnpm typecheck
npx pnpm lint
npx pnpm build
npx pnpm coverage
```

## Notes

- PostgreSQL is the source of truth, Redis is an operational cache.
- The dev compose stack includes API, web, worker, PostgreSQL, and Redis.
- Nexus and Harbor can stay external for local MVP work; the stack points to `host.docker.internal` by default.
