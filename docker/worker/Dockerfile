FROM node:20-alpine

RUN apk add --no-cache postgresql-client tar trivy
RUN corepack enable

WORKDIR /app

COPY . .

RUN pnpm install --frozen-lockfile
RUN pnpm prisma:generate

RUN chmod +x /app/docker/api/entrypoint.sh

ENTRYPOINT ["/app/docker/api/entrypoint.sh"]
CMD ["pnpm", "--filter", "@gatekeeper/worker", "start"]
