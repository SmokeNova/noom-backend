# Graph Report - noom-backend  (2026-08-03)

## Corpus Check
- 100 files · ~45,185 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 580 nodes · 912 edges · 62 communities (27 shown, 35 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 2 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `358b2fdb`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.module.ts
- .handleWrite
- auth.config.ts
- S3StorageProvider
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
- Inject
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
- StorageProvider
- DatabaseModule

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 22 edges
2. `scripts` - 20 edges
3. `StorageProvider` - 17 edges
4. `S3StorageProvider` - 16 edges
5. `RateLimitService` - 13 edges
6. `UsersService` - 11 edges
7. `Noom API` - 11 edges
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

## Communities (62 total, 35 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.06
Nodes (33): AppController, Controller, Get, AuthModule, Global, Module, CommonModule, Global (+25 more)

### Community 1 - ".handleWrite"
Cohesion: 0.29
Nodes (6): All, Req, Res, Post, RateLimit, UseGuards

### Community 2 - "auth.config.ts"
Cohesion: 0.09
Nodes (32): AuthEnv, createAuth(), logger, db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword() (+24 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.08
Nodes (19): COMMENT_REACTIONS, CommentReaction, QUOTAS, RECORDING, isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS (+11 more)

### Community 4 - "videos.ts"
Cohesion: 0.12
Nodes (22): APP_STATE_ID, appState, uploadReservations, account, session, authTables, user, verification (+14 more)

### Community 5 - "dependencies"
Cohesion: 0.06
Nodes (33): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, helmet, @nestjs/common, @nestjs/config, @nestjs/core (+25 more)

### Community 6 - "scripts"
Cohesion: 0.07
Nodes (29): author, description, engines, node, license, name, private, scripts (+21 more)

### Community 7 - "auth.module.ts"
Cohesion: 0.06
Nodes (30): Auth, AUTH_BASE_PATH, AUTH_INSTANCE, REQUEST_USER_KEY, AuthController, Controller, Inject, AuthService (+22 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 9 - "bootstrap.ts"
Cohesion: 0.16
Nodes (13): AppModule, Module, configureApp(), createExpressApp(), installBodyParsers(), LoggingInterceptor, statusOf(), Injectable (+5 more)

### Community 10 - "HealthService"
Cohesion: 0.17
Nodes (11): HttpCode, HealthController, LivenessReport, DEGRADED, OK, Controller, Get, Res (+3 more)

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
Nodes (17): Body, CurrentUser, Get, Inject, Injectable, CompleteOnboardingDto, CompleteOnboardingInput, completeOnboardingSchema (+9 more)

### Community 61 - "DatabaseModule"
Cohesion: 0.33
Nodes (4): DatabaseModule, Global, Inject, Module

## Knowledge Gaps
- **175 isolated node(s):** `BUILDER_METHODS`, `BuilderMethod`, `BuilderCalls`, `FakeQueryBuilder`, `CALLS` (+170 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **35 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `build()` connect `scripts` to `HealthService`?**
  _High betweenness centrality (0.265) - this node is a cross-community bridge._
- **What connects `BUILDER_METHODS`, `BuilderMethod`, `BuilderCalls` to the rest of the system?**
  _175 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `app.module.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06037414965986394 - nodes in this community are weakly interconnected._
- **Should `auth.config.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08979591836734693 - nodes in this community are weakly interconnected._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.07539118065433854 - nodes in this community are weakly interconnected._
- **Should `videos.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11587301587301588 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.06060606060606061 - nodes in this community are weakly interconnected._