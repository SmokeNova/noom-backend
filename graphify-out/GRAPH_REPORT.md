# Graph Report - noom-backend  (2026-08-04)

## Corpus Check
- 126 files · ~66,290 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 765 nodes · 1543 edges · 64 communities (32 shown, 32 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 4 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4000481a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.module.ts
- auth.module.ts
- auth.config.ts
- S3StorageProvider
- index.ts
- dependencies
- scripts
- RateLimitService
- compilerOptions
- app.e2e-spec.ts
- HealthService
- exclude
- AllExceptionsFilter
- devDependencies
- nest-cli.json
- videos.service.ts
- Database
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
- upload.controller.ts
- DatabaseModule
- CurrentUser
- SessionUser
- system.controller.ts
- AuthController

## God Nodes (most connected - your core abstractions)
1. `Database` - 49 edges
2. `SessionUser` - 38 edges
3. `StorageGovernorService` - 29 edges
4. `StorageProvider` - 25 edges
5. `compilerOptions` - 22 edges
6. `scripts` - 20 edges
7. `UploadService` - 17 edges
8. `VideosService` - 17 edges
9. `S3StorageProvider` - 16 edges
10. `CurrentUser` - 15 edges

## Surprising Connections (you probably didn't know these)
- `fakeDatabase` --references--> `Database`  [EXTRACTED]
  test/fake-db.ts → src/db/database.module.ts
- `build()` --calls--> `fakeDatabase`  [EXTRACTED]
  src/videos/videos.service.spec.ts → test/fake-db.ts
- `build()` --references--> `test`  [EXTRACTED]
  src/health/health.controller.spec.ts → package.json
- `createAuth()` --indirect_call--> `hashPassword()`  [INFERRED]
  src/auth/auth.config.ts → src/auth/password.ts
- `createAuth()` --indirect_call--> `verifyPassword()`  [INFERRED]
  src/auth/auth.config.ts → src/auth/password.ts

## Import Cycles
- None detected.

## Communities (64 total, 32 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.05
Nodes (41): AppController, Controller, Get, AuthModule, Global, Module, CommonModule, Global (+33 more)

### Community 1 - "auth.module.ts"
Cohesion: 0.15
Nodes (9): Auth, AuthService, Inject, Injectable, AuthGuard, USER, Injectable, OptionalAuthGuard (+1 more)

### Community 2 - "auth.config.ts"
Cohesion: 0.07
Nodes (40): AuthEnv, createAuth(), db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword(), PASSWORD_MAX_LENGTH (+32 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.11
Nodes (8): isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, Injectable, BucketUsage, CompletedPart, ObjectHead

### Community 4 - "index.ts"
Cohesion: 0.12
Nodes (21): APP_STATE_ID, appState, uploadReservations, account, session, authTables, user, verification (+13 more)

### Community 5 - "dependencies"
Cohesion: 0.06
Nodes (35): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, helmet, @nestjs/common, @nestjs/config, @nestjs/core (+27 more)

### Community 6 - "scripts"
Cohesion: 0.07
Nodes (29): author, description, engines, node, license, name, private, scripts (+21 more)

### Community 7 - "RateLimitService"
Cohesion: 0.11
Nodes (10): getClientIp(), header(), RateLimitOptions, RateLimitGuard, ContextInput, Injectable, RateLimitResult, RateLimitService (+2 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 9 - "app.e2e-spec.ts"
Cohesion: 0.11
Nodes (19): AppModule, Module, logger, configureApp(), createExpressApp(), installBodyParsers(), LoggingInterceptor, statusOf() (+11 more)

### Community 10 - "HealthService"
Cohesion: 0.17
Nodes (11): HealthController, LivenessReport, DEGRADED, OK, Controller, Get, HttpCode, Res (+3 more)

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

### Community 15 - "videos.service.ts"
Cohesion: 0.07
Nodes (39): COMMENT_REACTIONS, CommentReaction, QUOTAS, RECORDING, generateAnonId(), generateSlug(), generateVideoId(), randomId() (+31 more)

### Community 16 - "Database"
Cohesion: 0.05
Nodes (29): Env, Database, DRIZZLE, AdmissionOutcome, AdmissionRequest, decideAdmission(), isOverTripRatio(), isOverWarnRatio() (+21 more)

### Community 17 - "post-commit"
Cohesion: 0.40
Nodes (4): post-commit script, GRAPHIFY_CHANGED, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 18 - "setup-bucket.ts"
Cohesion: 0.52
Nodes (6): buildCorsRules(), clearNativeCorsRules(), isNativeCorsConflict(), LIFECYCLE_RULES, main(), required()

### Community 19 - "Noom API"
Cohesion: 0.07
Nodes (29): 1. Neon — Postgres (required), 2. Backblaze B2 — object storage (required), 3. Render — hosting (required to deploy; nothing to do for local development), 4. A keep-alive pinger (required in production), 5. Sentry (optional), Architecture in five points, Authentication, Codebase map (+21 more)

### Community 20 - "post-checkout"
Cohesion: 0.50
Nodes (3): post-checkout script, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 57 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): scripts/**/*.ts, compilerOptions, module, moduleResolution, extends, include, ./tsconfig.json

### Community 58 - "upload.controller.ts"
Cohesion: 0.20
Nodes (13): CompleteUploadDto, completeUploadSchema, PartUrlsDto, partUrlsSchema, Body, Controller, HttpCode, Param (+5 more)

### Community 59 - "DatabaseModule"
Cohesion: 0.33
Nodes (4): DatabaseModule, Global, Inject, Module

### Community 60 - "CurrentUser"
Cohesion: 0.14
Nodes (13): Delete, Query, CurrentUser, CreateVideoDto, ListVideosDto, Body, Controller, Get (+5 more)

### Community 61 - "SessionUser"
Cohesion: 0.33
Nodes (7): AUTH_BASE_PATH, AUTH_INSTANCE, REQUEST_USER_KEY, SessionUser, RATE_LIMIT_KEY, RateLimit(), RateLimitScope

### Community 62 - "system.controller.ts"
Cohesion: 0.12
Nodes (12): AdminGuard, Injectable, SetUploadsDto, setUploadsSchema, StorageStatusResponse, SystemController, Body, Controller (+4 more)

### Community 63 - "AuthController"
Cohesion: 0.22
Nodes (8): All, Req, AuthController, Controller, Inject, Post, Res, UseGuards

## Knowledge Gaps
- **186 isolated node(s):** `branch-name.sh script`, `$schema`, `collection`, `sourceRoot`, `deleteOutDir` (+181 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **32 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `build()` connect `scripts` to `HealthService`?**
  _High betweenness centrality (0.238) - this node is a cross-community bridge._
- **What connects `branch-name.sh script`, `$schema`, `collection` to the rest of the system?**
  _186 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `app.module.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05499735589635114 - nodes in this community are weakly interconnected._
- **Should `auth.module.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14736842105263157 - nodes in this community are weakly interconnected._
- **Should `auth.config.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06502732240437159 - nodes in this community are weakly interconnected._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.11067193675889328 - nodes in this community are weakly interconnected._
- **Should `index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12100840336134454 - nodes in this community are weakly interconnected._