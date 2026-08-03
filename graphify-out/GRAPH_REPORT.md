# Graph Report - noom-backend  (2026-08-03)

## Corpus Check
- 125 files · ~64,012 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 762 nodes · 1462 edges · 58 communities (26 shown, 32 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 4 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0d02a099`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.module.ts
- StorageGovernorService
- auth.config.ts
- S3StorageProvider
- videos.ts
- dependencies
- scripts
- auth.module.ts
- compilerOptions
- app.e2e-spec.ts
- storage-governor.service.ts
- exclude
- AllExceptionsFilter
- devDependencies
- nest-cli.json
- upload.service.ts
- UploadController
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

## God Nodes (most connected - your core abstractions)
1. `StorageGovernorService` - 28 edges
2. `StorageProvider` - 25 edges
3. `Database` - 22 edges
4. `compilerOptions` - 22 edges
5. `scripts` - 20 edges
6. `SessionUser` - 18 edges
7. `UploadService` - 17 edges
8. `S3StorageProvider` - 16 edges
9. `VideosService` - 15 edges
10. `Env` - 14 edges

## Surprising Connections (you probably didn't know these)
- `build()` --references--> `test`  [EXTRACTED]
  src/health/health.controller.spec.ts → package.json
- `S3StorageProvider` --implements--> `StorageProvider`  [EXTRACTED]
  src/storage/s3-storage.provider.ts → src/storage/storage.port.ts
- `createAuth()` --indirect_call--> `hashPassword()`  [INFERRED]
  src/auth/auth.config.ts → src/auth/password.ts
- `createAuth()` --indirect_call--> `verifyPassword()`  [INFERRED]
  src/auth/auth.config.ts → src/auth/password.ts
- `configureApp()` --indirect_call--> `requestIdMiddleware()`  [INFERRED]
  src/bootstrap.ts → src/common/request-id.middleware.ts

## Import Cycles
- None detected.

## Communities (58 total, 32 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.05
Nodes (39): AppController, Controller, Get, AuthModule, Global, Module, CommonModule, Global (+31 more)

### Community 1 - "StorageGovernorService"
Cohesion: 0.05
Nodes (30): COMMENT_REACTIONS, CommentReaction, QUOTAS, RECORDING, AdmissionOutcome, AdmissionRequest, decideAdmission(), isOverTripRatio() (+22 more)

### Community 2 - "auth.config.ts"
Cohesion: 0.07
Nodes (40): Body, AuthEnv, createAuth(), db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword() (+32 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.11
Nodes (8): isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, Injectable, BucketUsage, CompletedPart, ObjectHead

### Community 4 - "videos.ts"
Cohesion: 0.12
Nodes (21): APP_STATE_ID, appState, uploadReservations, account, session, authTables, user, verification (+13 more)

### Community 5 - "dependencies"
Cohesion: 0.06
Nodes (35): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, helmet, @nestjs/common, @nestjs/config, @nestjs/core (+27 more)

### Community 6 - "scripts"
Cohesion: 0.07
Nodes (29): author, description, engines, node, license, name, private, scripts (+21 more)

### Community 7 - "auth.module.ts"
Cohesion: 0.06
Nodes (35): All, Req, Auth, AUTH_BASE_PATH, AUTH_INSTANCE, REQUEST_USER_KEY, AuthController, Controller (+27 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 9 - "app.e2e-spec.ts"
Cohesion: 0.11
Nodes (19): AppModule, Module, logger, configureApp(), createExpressApp(), installBodyParsers(), LoggingInterceptor, statusOf() (+11 more)

### Community 10 - "storage-governor.service.ts"
Cohesion: 0.05
Nodes (33): booleanish, Env, envSchema, FALSY, formatIssues(), base, prodExtras, TRUTHY (+25 more)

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

### Community 15 - "upload.service.ts"
Cohesion: 0.05
Nodes (49): Delete, Query, generateAnonId(), generateSlug(), generateVideoId(), randomId(), SLUG_LENGTH, MAX_PARTS (+41 more)

### Community 16 - "UploadController"
Cohesion: 0.22
Nodes (12): PartUrlsDto, Body, Controller, CurrentUser, HttpCode, Param, Post, RateLimit (+4 more)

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

## Knowledge Gaps
- **187 isolated node(s):** `Stack`, `Authentication`, `Recording → uploaded, route by route`, `The storage governor`, `Deliberate deviations from the plan` (+182 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **32 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `build()` connect `scripts` to `storage-governor.service.ts`?**
  _High betweenness centrality (0.239) - this node is a cross-community bridge._
- **What connects `Stack`, `Authentication`, `Recording → uploaded, route by route` to the rest of the system?**
  _187 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `app.module.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05182443151771549 - nodes in this community are weakly interconnected._
- **Should `StorageGovernorService` be split into smaller, more focused modules?**
  _Cohesion score 0.05310734463276836 - nodes in this community are weakly interconnected._
- **Should `auth.config.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06557377049180328 - nodes in this community are weakly interconnected._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.11067193675889328 - nodes in this community are weakly interconnected._
- **Should `videos.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12100840336134454 - nodes in this community are weakly interconnected._