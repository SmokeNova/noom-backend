# Graph Report - noom-backend  (2026-08-02)

## Corpus Check
- 100 files · ~44,947 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 576 nodes · 914 edges · 61 communities (28 shown, 33 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 2 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `fa0f90b2`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.module.ts
- AuthController
- auth.config.ts
- StorageProvider
- videos.ts
- dependencies
- scripts
- auth.module.ts
- compilerOptions
- bootstrap.ts
- HealthService
- exclude
- AllExceptionsFilter
- devDependencies
- nest-cli.json
- ids.ts
- DatabaseModule
- post-commit
- setup-bucket.ts
- Noom API
- post-checkout
- @commitlint/config-conventional
- dotenv
- drizzle-kit
- drizzle-zod
- CLAUDE.md
- eslint-config-prettier
- @eslint/eslintrc
- @eslint/js
- husky
- branch-name.sh
- pre-commit
- lint-staged
- @nestjs/cli
- @nestjs/schematics
- @nestjs/testing
- prettier
- source-map-support
- supertest
- @swc/core
- @testcontainers/postgresql
- ts-loader
- ts-node
- tsconfig-paths
- @types/express
- @types/node
- @types/pg
- @types/supertest
- typescript
- unplugin-swc
- vitest
- @vitest/coverage-v8
- @commitlint/cli
- tsconfig.scripts.json
- Res
- UsersService
- storage.constants.ts

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 22 edges
2. `scripts` - 20 edges
3. `StorageProvider` - 17 edges
4. `S3StorageProvider` - 16 edges
5. `RateLimitService` - 13 edges
6. `Noom API` - 11 edges
7. `UsersService` - 11 edges
8. `Database` - 11 edges
9. `AuthService` - 10 edges
10. `HealthService` - 10 edges

## Surprising Connections (you probably didn't know these)
- `build()` --references--> `test`  [EXTRACTED]
  src/health/health.controller.spec.ts → package.json
- `configureApp()` --indirect_call--> `requestIdMiddleware()`  [INFERRED]
  src/bootstrap.ts → src/common/request-id.middleware.ts
- `bootstrap()` --calls--> `createExpressApp()`  [EXTRACTED]
  src/main.ts → src/bootstrap.ts
- `run()` --calls--> `requestIdMiddleware()`  [EXTRACTED]
  src/common/request-id.middleware.spec.ts → src/common/request-id.middleware.ts
- `ContextInput` --references--> `RateLimitOptions`  [EXTRACTED]
  src/ratelimit/ratelimit.guard.spec.ts → src/ratelimit/ratelimit.decorator.ts

## Import Cycles
- None detected.

## Communities (61 total, 33 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.06
Nodes (32): AppController, Controller, Get, AuthModule, Global, Module, CommonModule, Global (+24 more)

### Community 1 - "AuthController"
Cohesion: 0.15
Nodes (11): All, Req, Res, Auth, AuthController, Controller, Inject, Post (+3 more)

### Community 2 - "auth.config.ts"
Cohesion: 0.10
Nodes (31): AuthEnv, createAuth(), logger, db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword() (+23 more)

### Community 3 - "StorageProvider"
Cohesion: 0.07
Nodes (11): isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, Injectable, PART_URL_TTL_SEC, PLAYBACK_URL_TTL_SEC, BucketUsage (+3 more)

### Community 4 - "videos.ts"
Cohesion: 0.12
Nodes (21): appState, uploadReservations, account, session, authTables, user, verification, commentReactions (+13 more)

### Community 5 - "dependencies"
Cohesion: 0.06
Nodes (33): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, helmet, @nestjs/common, @nestjs/config, @nestjs/core (+25 more)

### Community 6 - "scripts"
Cohesion: 0.07
Nodes (29): author, description, engines, node, license, name, private, scripts (+21 more)

### Community 7 - "auth.module.ts"
Cohesion: 0.07
Nodes (24): AUTH_INSTANCE, REQUEST_USER_KEY, AuthService, SessionUser, Injectable, CurrentUser, AuthGuard, USER (+16 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 9 - "bootstrap.ts"
Cohesion: 0.15
Nodes (14): AppModule, Module, AUTH_BASE_PATH, configureApp(), createExpressApp(), installBodyParsers(), LoggingInterceptor, statusOf() (+6 more)

### Community 10 - "HealthService"
Cohesion: 0.15
Nodes (12): HttpCode, HealthController, LivenessReport, DEGRADED, OK, Controller, Get, Res (+4 more)

### Community 11 - "exclude"
Cohesion: 0.20
Nodes (9): dist, node_modules, **/*.spec.ts, src/**/*, test, exclude, extends, include (+1 more)

### Community 12 - "AllExceptionsFilter"
Cohesion: 0.27
Nodes (6): Catch, AllExceptionsFilter, ErrorBody, isMachineCode(), slugify(), Injectable

### Community 13 - "devDependencies"
Cohesion: 0.22
Nodes (9): eslint, eslint-plugin-prettier, globals, devDependencies, eslint, eslint-plugin-prettier, globals, typescript-eslint (+1 more)

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - "ids.ts"
Cohesion: 0.67
Nodes (4): generateAnonId(), generateSlug(), randomId(), SLUG_LENGTH

### Community 16 - "DatabaseModule"
Cohesion: 0.33
Nodes (4): DatabaseModule, Global, Inject, Module

### Community 17 - "post-commit"
Cohesion: 0.40
Nodes (4): post-commit script, GRAPHIFY_CHANGED, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 18 - "setup-bucket.ts"
Cohesion: 0.60
Nodes (4): buildCorsRules(), LIFECYCLE_RULES, main(), required()

### Community 19 - "Noom API"
Cohesion: 0.07
Nodes (26): 1. Neon — Postgres (required), 2. Backblaze B2 — object storage (required), 3. Render — hosting (required to deploy; nothing to do for local development), 4. A keep-alive pinger (required in production), 5. Sentry (optional), Architecture in five points, Authentication, Codebase map (+18 more)

### Community 20 - "post-checkout"
Cohesion: 0.50
Nodes (3): post-checkout script, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 57 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): scripts/**/*.ts, compilerOptions, module, moduleResolution, extends, include, ./tsconfig.json

### Community 59 - "UsersService"
Cohesion: 0.10
Nodes (16): Body, CurrentUser, Get, Injectable, CompleteOnboardingDto, CompleteOnboardingInput, completeOnboardingSchema, MeController (+8 more)

### Community 60 - "storage.constants.ts"
Cohesion: 0.23
Nodes (10): COMMENT_REACTIONS, CommentReaction, QUOTAS, RECORDING, MAX_PARTS, PART_SIZE, partCountFor(), PLAYBACK_URL_TTL_RESTRICTED_SEC (+2 more)

## Knowledge Gaps
- **172 isolated node(s):** `Stack`, `Authentication`, `Deliberate deviations from the plan`, `Codebase map`, `Scripts` (+167 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **33 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `build()` connect `scripts` to `HealthService`?**
  _High betweenness centrality (0.267) - this node is a cross-community bridge._
- **What connects `Stack`, `Authentication`, `Deliberate deviations from the plan` to the rest of the system?**
  _172 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `app.module.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06205673758865248 - nodes in this community are weakly interconnected._
- **Should `auth.config.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09574468085106383 - nodes in this community are weakly interconnected._
- **Should `StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.07057057057057058 - nodes in this community are weakly interconnected._
- **Should `videos.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12100840336134454 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.06060606060606061 - nodes in this community are weakly interconnected._