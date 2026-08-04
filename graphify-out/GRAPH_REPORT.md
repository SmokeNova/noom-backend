# Graph Report - noom-backend  (2026-08-04)

## Corpus Check
- 160 files · ~89,244 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1031 nodes · 2343 edges · 80 communities (39 shown, 41 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 4 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b536004e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.module.ts
- auth.config.ts
- users.service.ts
- S3StorageProvider
- storage-governor.service.ts
- dependencies
- scripts
- SessionUser
- compilerOptions
- bootstrap.ts
- health.service.ts
- exclude
- VideoAccessContext
- devDependencies
- nest-cli.json
- videos.service.ts
- StorageGovernorService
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
- views.service.spec.ts
- viewer-identity.ts
- Delete
- watch.service.ts
- system.controller.ts
- views.service.ts
- access-result.ts
- .create
- StorageProvider
- Database
- database.module.ts
- package.json
- admission.ts
- .constructor
- @aws-sdk/client-s3
- helmet
- @nestjs/common
- @nestjs/platform-express
- @nestjs/schedule
- @node-rs/argon2
- pg
- reflect-metadata

## God Nodes (most connected - your core abstractions)
1. `Database` - 47 edges
2. `SessionUser` - 38 edges
3. `VideoAccessContext` - 31 edges
4. `VideosService` - 30 edges
5. `StorageGovernorService` - 28 edges
6. `StorageProvider` - 25 edges
7. `VideoRow` - 24 edges
8. `compilerOptions` - 22 edges
9. `scripts` - 20 edges
10. `CommentsService` - 18 edges

## Surprising Connections (you probably didn't know these)
- `access()` --calls--> `videoRow()`  [EXTRACTED]
  src/comments/comments.service.spec.ts → test/fixtures.ts
- `build()` --calls--> `fakeDatabase`  [EXTRACTED]
  src/comments/comments.service.spec.ts → test/fake-db.ts
- `build()` --calls--> `videoRow()`  [EXTRACTED]
  src/sharing/video-access.guard.spec.ts → test/fixtures.ts
- `uploadingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/upload/upload.service.spec.ts → test/fixtures.ts
- `build()` --calls--> `fakeDatabase`  [EXTRACTED]
  src/videos/videos.service.spec.ts → test/fake-db.ts

## Import Cycles
- None detected.

## Communities (80 total, 41 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.07
Nodes (39): Catch, AppController, Controller, Get, AuthModule, Global, Module, CommentsModule (+31 more)

### Community 1 - "auth.config.ts"
Cohesion: 0.06
Nodes (35): AuthEnv, createAuth(), db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword(), PASSWORD_MAX_LENGTH (+27 more)

### Community 2 - "users.service.ts"
Cohesion: 0.11
Nodes (20): userProfile, CompleteOnboardingDto, CompleteOnboardingInput, completeOnboardingSchema, MeController, Body, Controller, HttpCode (+12 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.11
Nodes (9): isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, Injectable, PLAYBACK_URL_TTL_SEC, BucketUsage, CompletedPart (+1 more)

### Community 4 - "storage-governor.service.ts"
Cohesion: 0.10
Nodes (24): APP_STATE_ID, appState, uploadReservations, account, session, authTables, user, verification (+16 more)

### Community 5 - "dependencies"
Cohesion: 0.11
Nodes (19): @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, @nestjs/config, @nestjs/core, nestjs-zod, dependencies, @aws-sdk/s3-request-presigner (+11 more)

### Community 6 - "scripts"
Cohesion: 0.10
Nodes (21): scripts, build, db:generate, db:migrate, db:push, db:studio, format, lint (+13 more)

### Community 7 - "SessionUser"
Cohesion: 0.06
Nodes (45): Auth, AUTH_BASE_PATH, AUTH_INSTANCE, REQUEST_USER_KEY, AuthService, SessionUser, Inject, Injectable (+37 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 9 - "bootstrap.ts"
Cohesion: 0.16
Nodes (14): AppModule, Module, logger, configureApp(), createExpressApp(), installBodyParsers(), LoggingInterceptor, statusOf() (+6 more)

### Community 10 - "health.service.ts"
Cohesion: 0.15
Nodes (12): HealthController, LivenessReport, DEGRADED, OK, Controller, Get, HttpCode, Res (+4 more)

### Community 11 - "exclude"
Cohesion: 0.20
Nodes (9): dist, node_modules, **/*.spec.ts, src/**/*, test, exclude, extends, include (+1 more)

### Community 12 - "VideoAccessContext"
Cohesion: 0.10
Nodes (29): Put, CommentAuthor, CommentReactionSummary, CommentResponse, toAuthor(), withinEditWindow(), CommentsController, Body (+21 more)

### Community 13 - "devDependencies"
Cohesion: 0.22
Nodes (9): eslint, eslint-plugin-prettier, globals, devDependencies, eslint, eslint-plugin-prettier, globals, typescript-eslint (+1 more)

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - "videos.service.ts"
Cohesion: 0.05
Nodes (47): Query, generateVideoId(), Inject, MAX_PARTS, PART_SIZE, PART_URL_TTL_SEC, partCountFor(), partSizeFor() (+39 more)

### Community 16 - "StorageGovernorService"
Cohesion: 0.15
Nodes (8): isOverTripRatio(), StorageGovernorService, toAdmissionException(), Injectable, Body, Get, HttpCode, Post

### Community 17 - "post-commit"
Cohesion: 0.40
Nodes (4): post-commit script, GRAPHIFY_CHANGED, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 18 - "setup-bucket.ts"
Cohesion: 0.52
Nodes (6): buildCorsRules(), clearNativeCorsRules(), isNativeCorsConflict(), LIFECYCLE_RULES, main(), required()

### Community 19 - "Noom API"
Cohesion: 0.06
Nodes (33): 1. Neon — Postgres (required), 2. Backblaze B2 — object storage (required), 3. Render — hosting (required to deploy; nothing to do for local development), 4. A keep-alive pinger (required in production), 5. Sentry (optional), Architecture in five points, Authentication, Codebase map (+25 more)

### Community 20 - "post-checkout"
Cohesion: 0.50
Nodes (3): post-checkout script, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 57 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): scripts/**/*.ts, compilerOptions, module, moduleResolution, extends, include, ./tsconfig.json

### Community 58 - "views.service.spec.ts"
Cohesion: 0.09
Nodes (31): COMMENT_EDIT_WINDOW_MS, access(), build(), VIEWER, COMMENT_REACTIONS, CommentReaction, QUOTAS, RECORDING (+23 more)

### Community 59 - "viewer-identity.ts"
Cohesion: 0.10
Nodes (22): getClientIp(), header(), ANON_ID_COOKIE, cookieOptions(), parseCookies(), readCookie(), setCookie(), VIDEO_PASSWORD_COOKIE_PREFIX (+14 more)

### Community 61 - "watch.service.ts"
Cohesion: 0.08
Nodes (25): AccessRole, ClaimAccessDto, ClaimAccessInput, claimAccessSchema, createAccessSchema, VideoPasswordDto, VideoPasswordInput, videoPasswordSchema (+17 more)

### Community 62 - "system.controller.ts"
Cohesion: 0.25
Nodes (6): SetUploadsDto, setUploadsSchema, StorageStatusResponse, SystemController, Controller, UseGuards

### Community 63 - "views.service.ts"
Cohesion: 0.06
Nodes (31): All, Req, AuthController, Controller, Inject, Post, Res, UseGuards (+23 more)

### Community 64 - "access-result.ts"
Cohesion: 0.16
Nodes (11): AccessLookups, AccessResult, AccessUser, ALLOW(), DENY(), DenyReason, isExpired(), resolveAccess() (+3 more)

### Community 65 - ".create"
Cohesion: 0.15
Nodes (12): CreateAccessDto, SharingController, Body, Controller, CurrentUser, Delete, Get, HttpCode (+4 more)

### Community 66 - "StorageProvider"
Cohesion: 0.13
Nodes (3): Inject, StorageProvider, Inject

### Community 67 - "Database"
Cohesion: 0.24
Nodes (6): Database, Inject, StorageSweeperJob, Cron, Inject, Injectable

### Community 68 - "database.module.ts"
Cohesion: 0.27
Nodes (8): DRIZZLE, PG_POOL, rebuildUserCountersSql, STORAGE_PROVIDER, PROFILE_ROW, SESSION_USER, E2E_PROXY_SECRET, TEST_ENV

### Community 69 - "package.json"
Cohesion: 0.22
Nodes (8): author, description, engines, node, license, name, private, version

### Community 70 - "admission.ts"
Cohesion: 0.38
Nodes (4): AdmissionOutcome, AdmissionRequest, decideAdmission(), isOverWarnRatio()

### Community 71 - ".constructor"
Cohesion: 0.29
Nodes (4): StorageReconcileJob, Cron, Inject, Injectable

## Knowledge Gaps
- **210 isolated node(s):** `Stack`, `Authentication`, `Recording → uploaded, route by route`, `The storage governor`, ``VideoAccessGuard` — the one place access is decided` (+205 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **41 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `scripts` connect `scripts` to `package.json`?**
  _High betweenness centrality (0.160) - this node is a cross-community bridge._
- **Why does `build()` connect `scripts` to `health.service.ts`?**
  _High betweenness centrality (0.160) - this node is a cross-community bridge._
- **What connects `Stack`, `Authentication`, `Recording → uploaded, route by route` to the rest of the system?**
  _210 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `app.module.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06502732240437159 - nodes in this community are weakly interconnected._
- **Should `auth.config.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06103896103896104 - nodes in this community are weakly interconnected._
- **Should `users.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10606060606060606 - nodes in this community are weakly interconnected._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.11 - nodes in this community are weakly interconnected._