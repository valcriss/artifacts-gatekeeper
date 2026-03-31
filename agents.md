# AGENTS.md

## Project Overview

This project is a **Gatekeeper** for software supply chain governance in enterprise environments. It stands in front of internal registries and helps organizations evaluate, score, observe, warn, or block artifacts before teams consume them.

The MVP focuses on:
- **npm** packages served through **Nexus**
- **Python / PyPI** packages served through **Nexus**
- **Docker / OCI** images served through **Harbor**

The product has two major goals:
1. **Protect developers and CI/CD pipelines from risky artifacts**
2. **Remain simple, fast, understandable, and operationally realistic**

This is not a SIEM. It is not a generic IAM platform. It is not a registry replacement. It is a **smart policy and scoring layer** with a simple UI and a strong domain core.

---

## Product Principles

Always keep these principles in mind when generating or modifying code:

1. **Developer experience matters**
   - The product must be understandable.
   - Blocking decisions must be explicit and actionable.
   - The UI must stay simple.
   - Avoid unnecessary friction.

2. **Security must be practical**
   - Prefer progressive adoption.
   - Support an observation phase where all requests are accepted but scored.
   - Make enforcement configurable.

3. **The domain comes first**
   - Scoring, resolution, policy evaluation, override handling, and exception requests are core business logic.
   - They must not leak infrastructure concerns.

4. **Architecture must stay clean, not dogmatic**
   - Use a pragmatic hexagonal architecture.
   - Keep the domain pure.
   - Use ports only where they add clarity.
   - Avoid useless abstractions.

5. **Performance matters**
   - The product must use caching aggressively.
   - Avoid heavy synchronous analysis on hot paths.
   - Prefer cached decisions and asynchronous analysis.

6. **Explainability is mandatory**
   - Every score and every decision must expose the reasons behind it.
   - A user should understand why something is approved, warned, or blocked.

---

## Roles

There are only two roles in the MVP:

### Guest
Can:
- search artifacts
- view details and score breakdowns
- understand why something was scored a certain way
- submit approval / exception requests

Cannot:
- approve or block artifacts
- change scoring weights
- change policy thresholds
- override a decision

### Admin
Can do everything a Guest can do, plus:
- approve / block artifacts
- create overrides
- review and process requests
- change scoring weights
- change thresholds
- switch behavior between observation, warn, and enforce

Keep the authorization model intentionally simple.

---

## Core Product Modes

The Gatekeeper supports three operating modes:

### Observation
- requests are accepted
- scores are computed
- potential warnings / blocks are recorded
- no effective blocking except for optional hard technical failures

### Warn
- requests are accepted in most cases
- risky artifacts are clearly flagged
- strong warnings are shown in UI and logs

### Enforce
- policy is applied for real
- artifacts can be blocked based on hard rules and score thresholds

The product must make it easy to transition progressively from Observation to Enforce.

---

## Technical Stack

### Backend
- **Node.js**
- **TypeScript**
- **Fastify**

### Frontend
- **Vue 3**
- **TypeScript**
- **Tailwind CSS**

### Persistence
- **PostgreSQL** for durable business data
- **Redis** for cache, locks, temporary states, and fast resolution

### ORM
- **Prisma**

### Async Processing
- **BullMQ**

### Security / Artifact Analysis
- **Trivy**

### Packaging / Runtime
- **Docker Compose** for local development
- Containerized applications for deployment

### Repository Layout
Use a **pnpm monorepo**.

---

## Architecture Style

Use a **pragmatic hexagonal architecture**.

The architecture must clearly separate:
- **Domain**
- **Application**
- **Infrastructure**
- **UI / Entry points**

### Desired dependency direction
Infrastructure depends on Application and Domain.
Application depends on Domain.
Domain depends on nothing external.

Never make the domain depend on:
- Fastify
- Prisma
- Redis
- Nexus SDKs or Harbor clients
- BullMQ
- Trivy
- Vue types

---

## Monorepo Structure

Use a structure close to the following:

```text
apps/
  api/
  web/
  worker/

packages/
  domain/
  application/
  infrastructure/
  shared/

prisma/
  schema.prisma

infra/
  docker/
  compose/
```

A more detailed target structure:

```text
apps/
  api/
    src/
      routes/
      controllers/
      presenters/
      plugins/
      server.ts

  web/
    src/
      pages/
      components/
      stores/
      router/
      services/

  worker/
    src/
      jobs/
      processors/
      worker.ts

packages/
  domain/
    src/
      artifact/
      scoring/
      policy/
      resolution/
      approval/
      audit/

  application/
    src/
      ports/
      use-cases/
      dto/
      services/

  infrastructure/
    src/
      persistence/
        prisma/
        redis/
      registries/
        nexus-npm/
        nexus-pypi/
        harbor/
      analysis/
        trivy/
      queue/
        bullmq/
      auth/
        jwt/
      http/
        fastify/

  shared/
    src/
      types/
      utils/
      config/
```

Keep folder naming explicit and boring. Prefer clarity over cleverness.

---

## Domain Model Expectations

The domain should express business concepts, not transport or database details.

Likely domain concepts include:
- `Artifact`
- `ArtifactType`
- `ArtifactIdentifier`
- `ArtifactVersion`
- `ArtifactFile`
- `ArtifactDecision`
- `DecisionStatus`
- `Score`
- `ScoreBreakdown`
- `ScoringPolicy`
- `ApprovalRequest`
- `OverrideDecision`
- `ResolvedArtifact`
- `RiskReason`
- `GatekeeperMode`

### Artifact types
Support at least:
- `npm`
- `python`
- `docker`

The domain must understand that resolution differs per ecosystem:
- npm: package + version
- python: project + version + potentially file
- docker: repository + tag + digest, with the digest as the immutable truth

---

## Application Layer Expectations

Application use cases orchestrate the workflow. They should be easy to read and test.

Examples of expected use cases:
- `AnalyzeArtifactUseCase`
- `ResolveNpmArtifactUseCase`
- `ResolvePythonArtifactUseCase`
- `ResolveDockerArtifactUseCase`
- `GetArtifactDetailsUseCase`
- `SearchArtifactsUseCase`
- `CreateApprovalRequestUseCase`
- `ReviewApprovalRequestUseCase`
- `ApproveArtifactUseCase`
- `BlockArtifactUseCase`
- `OverrideArtifactDecisionUseCase`
- `UpdateScoringConfigUseCase`
- `GetDashboardMetricsUseCase`
- `RefreshArtifactMetadataUseCase`

Use cases may depend on ports such as:
- repositories
- registry ports
- cache ports
- analysis ports
- job scheduling ports
- current user provider

Do not put business decisions in controllers or adapters.

---

## Ports

Define interfaces in the Application layer.

### Repository ports
Examples:
- `ArtifactRepository`
- `DecisionRepository`
- `ApprovalRequestRepository`
- `ScoringConfigRepository`
- `AuditLogRepository`

### Cache ports
Examples:
- `MetadataCachePort`
- `DecisionCachePort`
- `ResolutionCachePort`
- `LockPort`

### Registry ports
Examples:
- `NpmRegistryPort`
- `PythonRegistryPort`
- `DockerRegistryPort`

### Analysis ports
Examples:
- `ArtifactAnalysisPort`

### Auth ports
Examples:
- `CurrentUserProvider`

### Scheduling ports
Examples:
- `JobSchedulerPort`

Do not create a separate interface for trivial one-off implementation details. Keep ports meaningful.

---

## Infrastructure Expectations

Infrastructure implements ports and connects to external systems.

### Persistence
Use:
- Prisma for PostgreSQL repositories
- Redis for cache, locks, pending states, and fast lookup

### Registry integration
Use adapters for:
- Nexus npm proxy
- Nexus PyPI proxy
- Harbor Docker registry

### Analysis
Use:
- Trivy wrapper adapters
- asynchronous job scheduling when scans are expensive

### HTTP / API
Use:
- Fastify routes
- thin controllers
- request validation
- output presenters

### Worker
Use BullMQ for:
- async artifact analysis
- metadata refresh
- prewarming
- rescans
- score recomputation after policy changes if needed

---

## Persistence Rules

### PostgreSQL is the source of truth
Store durable business data in PostgreSQL:
- users
- approval requests
- scoring configuration
- policy versions
- artifacts
- artifact versions / files if modeled explicitly
- analysis results history
- persisted decisions
- overrides
- audit logs

### Redis is a fast operational cache
Store temporary or fast-path data in Redis:
- metadata cache
- decision cache
- resolution cache
- lock keys
- pending analysis states
- job deduplication helpers

Never make Redis the only source of durable truth.

---

## Suggested Redis Key Strategy

Keep keys simple and debuggable.

Examples:

```text
gk:decision:npm:lodash:4.17.21
gk:decision:pypi:requests:2.32.3:requests-2.32.3-py3-none-any.whl
gk:decision:docker:library/nginx:sha256:abcd

gk:meta:npm:lodash
gk:meta:pypi:requests
gk:meta:docker:library/nginx:latest

gk:resolve:npm:lodash:latest
gk:resolve:pypi:requests:py311-linux-x86_64
gk:resolve:docker:library/nginx:latest

gk:lock:npm:lodash:4.17.21
gk:job:scan:docker:sha256:abcd
```

Use TTLs. Make invalidation explicit when scoring rules or upstream metadata change.

---

## Artifact Resolution Rules

The Gatekeeper is not only a scorer. It is also a **secure resolver**.

### npm
When a user requests `npm install package` without a version:
- inspect the package metadata
- identify the version behind `latest`
- serve it if approved
- otherwise fall back to the best approved compatible version if policy allows
- otherwise deny clearly

When a semver constraint is provided:
- only serve versions compatible with the constraint

When a lockfile-pinned version is requested:
- do not silently substitute with another version
- either allow the pinned version or deny clearly

### Python
Treat Python more strictly at the artifact-file level when relevant.
Resolution must take into account:
- version
- file type (`wheel` vs `sdist`)
- platform compatibility
- `Requires-Python`
- yanked state

Prefer safe compatible wheels over source distributions when policy favors them.

### Docker
Treat the digest as the final immutable identity.
For `docker pull repo:tag`:
- resolve tag to digest
- use cached decision per digest
- avoid long blocking scans on the hot path
- prefer pre-analysis and async analysis

Do not design the product so that a standard `docker pull` hangs for minutes.

---

## Scoring Philosophy

Scoring must be explainable and configurable.

Use a two-layer decision model:
1. **hard blocking rules**
2. **weighted score**

### Hard blocking rules
Examples:
- critical known vulnerability
- explicitly malicious or quarantined artifact
- yanked Python release if policy forbids it
- no approved compatible version available
- forbidden source type based on policy

### Weighted score
The weighted score evaluates confidence and risk.

Scoring must support configurable weights. During the observation phase, the system computes scores even when requests are accepted.

### Important scoring dimensions
At minimum support scoring dimensions covering:
- security vulnerabilities
- supply chain risk
- provenance / publication trust
- temporal maturity
- maintenance / activity
- reputation / internal usage
- hygiene / metadata quality

### Temporal maturity
This must include two distinct signals:
- **freshness of the requested version**
- **maintenance staleness of the package/project**

Do not confuse “very new” with “very old”.
- very new artifacts can be suspicious
- very old / stale artifacts can indicate maintenance risk

### Observation tuning
The UI must allow admins to tune weights and thresholds during the observation phase.
Provide:
- editable weights
- editable thresholds
- score simulations
- visibility on which criteria impact real artifacts most

Keep the UI simple.

---

## Scoring UI Expectations

The scoring configuration screen must remain simple and understandable.

Include:
- a list of major criteria with weights
- threshold settings for approved / warn / review / blocked
- a simulation panel or preview section
- visibility into the most common score penalties
- configuration versioning and audit trail

Avoid exposing a giant matrix of dozens of tiny low-level knobs in the MVP.

---

## UI Expectations

The UI must stay intentionally simple.

### Required pages for MVP
- `Dashboard`
- `Artifacts Explorer`
- `Artifact Details`
- `Requests`
- `Scoring Configuration`

### Dashboard
Show a quick overview:
- total analyzed artifacts
- approved / warned / blocked counts
- recent risky artifacts
- request activity
- optionally what would be blocked in enforce mode

### Artifacts Explorer
Provide search and filters by:
- type
- name
- version / tag / digest
- status
- score range
- date

### Artifact Details
Show:
- artifact identity
- score
- status
- score breakdown
- reasons
- metadata summary
- analysis summary
- approval / override history

### Requests
Show pending / approved / rejected requests.
Allow admins to process them.

### Scoring Configuration
Allow tuning of weights and thresholds.

Do not build a complex multi-tenant admin suite.

---

## API Design Expectations

Use clear REST endpoints.

Examples:
- `GET /api/artifacts`
- `GET /api/artifacts/:id`
- `POST /api/requests`
- `GET /api/requests`
- `POST /api/admin/artifacts/:id/approve`
- `POST /api/admin/artifacts/:id/block`
- `POST /api/admin/artifacts/:id/override`
- `GET /api/admin/scoring`
- `PUT /api/admin/scoring`
- `GET /api/dashboard`

Keep controllers thin.
Validate input.
Map use case outputs to DTOs.

---

## Auth Expectations

Start simple.

Use:
- local auth for MVP if needed
- JWT for API sessions
- role stored as `guest` or `admin`

Keep the design ready for future OIDC integration, but do not overbuild this now.

---

## Configuration Expectations

The application must be configurable through environment variables.

At minimum support:
- PostgreSQL connection
- Redis connection
- Nexus URL and repository names
- Harbor URL / project if Docker support is enabled
- JWT secret / auth mode
- Gatekeeper mode (`observation`, `warn`, `enforce`)
- feature flags for npm, python, docker
- cache TTLs
- Trivy options

Use a typed configuration layer, validated at startup.
Prefer `zod` or equivalent.

Do not scatter environment variable parsing throughout the codebase.

---

## Example Environment Variables

```env
NODE_ENV=development
PORT=3000

DATABASE_URL=postgresql://gatekeeper:secret@postgres:5432/gatekeeper
REDIS_URL=redis://redis:6379

JWT_SECRET=change-me
AUTH_MODE=local

NEXUS_URL=https://nexus.internal.local
NEXUS_NPM_REPO=npm-proxy
NEXUS_PYPI_REPO=pypi-proxy
NEXUS_USERNAME=nexus-user
NEXUS_PASSWORD=nexus-password

HARBOR_URL=https://harbor.internal.local
HARBOR_PROJECT=library
HARBOR_USERNAME=harbor-user
HARBOR_PASSWORD=harbor-password

GATEKEEPER_MODE=observation

FEATURE_NPM_ENABLED=true
FEATURE_PYTHON_ENABLED=true
FEATURE_DOCKER_ENABLED=true

CACHE_TTL_METADATA=600
CACHE_TTL_DECISION=86400
CACHE_TTL_RESOLUTION=1800

TRIVY_ENABLED=true
TRIVY_TIMEOUT_SECONDS=30
```

---

## Testing Expectations

Testing matters. This product contains business logic that must remain stable and explainable.

### Unit tests
Prioritize unit tests for:
- score calculation
- policy evaluation
- resolution logic
- fallback selection
- hard blocking rules
- approval request logic

### Integration tests
Prioritize integration tests for:
- repository implementations
- Redis cache adapters
- registry adapters against realistic mocked responses
- API endpoints
- worker job processing

### End-to-end tests
Add a minimal e2e layer for key user flows:
- view artifacts
- submit request
- admin approves request
- update scoring config

Prefer meaningful tests over shallow coverage inflation.

---

## Logging and Observability

Use structured logging.

Log at least:
- analysis start / end
- decision generation
- resolution fallback events
- blocked requests
- overrides
- scoring config changes
- failed external calls

Keep logs useful for operations. Avoid noisy logs without context.

Audit important admin actions in durable storage.

---

## Coding Guidelines

1. Use **strict TypeScript**.
2. Favor small, explicit classes / functions over large service blobs.
3. Keep use cases readable and linear.
4. Avoid framework leakage into the domain.
5. Prefer explicit names over clever names.
6. Do not build premature abstraction layers.
7. Do not use inheritance where composition is simpler.
8. Prefer deterministic pure functions for scoring and policy evaluation.
9. Keep DTOs separate from domain objects when appropriate.
10. Keep adapters thin and replaceable.

---

## What to Avoid

Do not generate code that:
- turns the MVP into a complex enterprise platform
- introduces unnecessary role complexity
- mixes Prisma models directly into domain logic
- hides business rules in controllers
- hardcodes scoring weights in random services
- makes Docker pulls block for minutes by design
- assumes one generic resolution flow fits npm, Python, and Docker equally
- overuses factories and interfaces with no value
- creates a giant UI with many unused pages

---

## Delivery Priorities

When implementing the MVP, prefer this order:

### Phase 1
- project scaffolding
- monorepo setup
- hexagonal architecture base
- PostgreSQL + Redis setup
- auth with guest/admin
- npm support
- observation mode
- artifacts explorer and details pages
- scoring engine v1

### Phase 2
- requests workflow
- scoring config UI
- Python support
- async analysis jobs
- audit logs

### Phase 3
- Docker support
- Harbor integration
- digest-aware resolution
- advanced prewarming / rescans

---

## Definition of Done

A feature is not done unless:
- the domain behavior is clear
- the code respects hexagonal boundaries
- tests cover the core behavior
- logs and errors are understandable
- the UI presents the outcome simply
- the change does not make the product harder to reason about

---

## Final Guidance for Codex

When making implementation decisions, always favor:
- simplicity
- explainability
- clean boundaries
- predictable runtime behavior
- strong domain modeling

This product should feel like a **focused, trustworthy, developer-friendly governance tool**, not like a generic internal platform.

When in doubt, ask:
- does this keep the core domain clean?
- does this help developers understand decisions?
- does this keep the MVP realistic?
- does this avoid unnecessary complexity?

If the answer is no, simplify the design.

