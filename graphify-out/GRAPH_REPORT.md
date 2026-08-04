# Graph Report - noom-backend  (2026-08-05)

## Corpus Check
- 160 files · ~89,244 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1021 nodes · 2441 edges · 91 communities (49 shown, 42 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 4 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f3e4e067`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.module.ts
- Env
- users.service.ts
- S3StorageProvider
- views.service.ts
- dependencies
- scripts
- CurrentUser
- compilerOptions
- bootstrap.ts
- HealthService
- exclude
- .create
- devDependencies
- nest-cli.json
- UploadService
- storage-governor.service.ts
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
- auth.config.ts
- videos.service.ts
- access.dto.ts
- VideosController
- .heartbeat
- .partUrls
- SessionUser
- StorageProvider
- StorageSweeperJob
- app.e2e-spec.ts
- package.json
- auth.module.ts
- VideoAccessContext
- @aws-sdk/client-s3
- helmet
- @nestjs/common
- @nestjs/platform-express
- @nestjs/schedule
- @node-rs/argon2
- pg
- reflect-metadata
- VideosService
- storage.constants.ts
- comments.service.ts
- env.schema.ts
- database.module.ts
- AuthController
- AllExceptionsFilter
- AppController
- DatabaseModule
- AdminGuard
- RateLimitModule

## God Nodes (most connected - your core abstractions)
1. `SessionUser` - 76 edges
2. `Database` - 76 edges
3. `CurrentUser` - 33 edges
4. `VideoAccessContext` - 32 edges
5. `VideosService` - 30 edges
6. `StorageGovernorService` - 29 edges
7. `StorageProvider` - 27 edges
8. `VideoRow` - 24 edges
9. `RateLimit()` - 22 edges
10. `compilerOptions` - 22 edges

## Surprising Connections (you probably didn't know these)
- `access()` --calls--> `videoRow()`  [EXTRACTED]
  src/comments/comments.service.spec.ts → test/fixtures.ts
- `build()` --calls--> `fakeDatabase`  [EXTRACTED]
  src/comments/comments.service.spec.ts → test/fake-db.ts
- `fakeDatabase` --references--> `Database`  [EXTRACTED]
  test/fake-db.ts → src/db/database.module.ts
- `build()` --calls--> `videoRow()`  [EXTRACTED]
  src/sharing/video-access.guard.spec.ts → test/fixtures.ts
- `uploadingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/upload/upload.service.spec.ts → test/fixtures.ts

## Import Cycles
- None detected.

## Communities (91 total, 42 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.21
Nodes (12): GovernorModule, Module, HealthModule, Module, JobsModule, Module, StorageModule, Module (+4 more)

### Community 1 - "Env"
Cohesion: 0.14
Nodes (9): CommonModule, Global, Module, constantTimeEquals(), ProxyGuard, SECRET, Injectable, Env (+1 more)

### Community 2 - "users.service.ts"
Cohesion: 0.11
Nodes (20): userProfile, CompleteOnboardingDto, CompleteOnboardingInput, completeOnboardingSchema, MeController, Body, Controller, HttpCode (+12 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.14
Nodes (4): S3StorageProvider, Injectable, BucketUsage, CompletedPart

### Community 4 - "views.service.ts"
Cohesion: 0.11
Nodes (22): account, session, authTables, user, verification, commentReactions, comments, accessRole (+14 more)

### Community 5 - "dependencies"
Cohesion: 0.11
Nodes (19): @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, @nestjs/config, @nestjs/core, nestjs-zod, dependencies, @aws-sdk/s3-request-presigner (+11 more)

### Community 6 - "scripts"
Cohesion: 0.10
Nodes (21): scripts, build, db:generate, db:migrate, db:push, db:studio, format, lint (+13 more)

### Community 7 - "CurrentUser"
Cohesion: 0.05
Nodes (44): Auth, AUTH_BASE_PATH, AUTH_INSTANCE, REQUEST_USER_KEY, AuthService, Inject, Injectable, CurrentUser (+36 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 9 - "bootstrap.ts"
Cohesion: 0.16
Nodes (14): AppModule, Module, logger, configureApp(), createExpressApp(), installBodyParsers(), LoggingInterceptor, statusOf() (+6 more)

### Community 10 - "HealthService"
Cohesion: 0.17
Nodes (11): HealthController, LivenessReport, DEGRADED, OK, Controller, Get, HttpCode, Res (+3 more)

### Community 11 - "exclude"
Cohesion: 0.20
Nodes (9): dist, node_modules, **/*.spec.ts, src/**/*, test, exclude, extends, include (+1 more)

### Community 12 - ".create"
Cohesion: 0.17
Nodes (14): Put, CommentsController, Body, Controller, Delete, Get, HttpCode, Param (+6 more)

### Community 13 - "devDependencies"
Cohesion: 0.22
Nodes (9): eslint, eslint-plugin-prettier, globals, devDependencies, eslint, eslint-plugin-prettier, globals, typescript-eslint (+1 more)

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - "UploadService"
Cohesion: 0.14
Nodes (11): MAX_PARTS, partCountFor(), partSizeFor(), videoExtensionFor(), CompleteUploadInput, completeUploadSchema, PartUrlsInput, partUrlsSchema (+3 more)

### Community 16 - "storage-governor.service.ts"
Cohesion: 0.06
Nodes (32): COMMENT_REACTIONS, QUOTAS, RECORDING, APP_STATE_ID, appState, uploadReservations, AdmissionOutcome, AdmissionRequest (+24 more)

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
Cohesion: 0.06
Nodes (39): COMMENT_EDIT_WINDOW_MS, access(), build(), VIEWER, AccessLookups, AccessResult, AccessUser, ALLOW() (+31 more)

### Community 59 - "auth.config.ts"
Cohesion: 0.08
Nodes (30): AuthEnv, createAuth(), db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword(), PASSWORD_MAX_LENGTH (+22 more)

### Community 60 - "videos.service.ts"
Cohesion: 0.19
Nodes (11): generateVideoId(), videos, storageKeys, CreateVideoDto, CreateVideoInput, createVideoSchema, ListVideosQuery, listVideosSchema (+3 more)

### Community 61 - "access.dto.ts"
Cohesion: 0.08
Nodes (28): generateAnonId(), generateInviteToken(), generateSlug(), randomId(), SLUG_LENGTH, AccessRole, ClaimAccessDto, ClaimAccessInput (+20 more)

### Community 62 - "VideosController"
Cohesion: 0.14
Nodes (12): Query, ListVideosDto, Body, Controller, Delete, Get, HttpCode, Param (+4 more)

### Community 63 - ".heartbeat"
Cohesion: 0.12
Nodes (16): AnalyticsController, Body, Controller, Get, HttpCode, Param, Post, Req (+8 more)

### Community 64 - ".partUrls"
Cohesion: 0.21
Nodes (11): CompleteUploadDto, PartUrlsDto, Body, Controller, HttpCode, Param, Post, UseGuards (+3 more)

### Community 65 - "SessionUser"
Cohesion: 0.30
Nodes (3): SessionUser, Database, invitePathFor()

### Community 67 - "StorageSweeperJob"
Cohesion: 0.25
Nodes (4): StorageSweeperJob, Cron, Inject, Injectable

### Community 68 - "app.e2e-spec.ts"
Cohesion: 0.33
Nodes (5): PG_POOL, PROFILE_ROW, SESSION_USER, E2E_PROXY_SECRET, TEST_ENV

### Community 69 - "package.json"
Cohesion: 0.22
Nodes (8): author, description, engines, node, license, name, private, version

### Community 70 - "auth.module.ts"
Cohesion: 0.23
Nodes (11): AuthModule, Global, Module, CommentsModule, Module, SharingModule, Module, Module (+3 more)

### Community 71 - "VideoAccessContext"
Cohesion: 0.31
Nodes (5): CommentReactionSummary, CommentsService, Inject, Injectable, VideoAccessContext

### Community 80 - "VideosService"
Cohesion: 0.22
Nodes (6): Inject, UpdateVideoInput, VideoRow, escapeLike(), Injectable, VideosService

### Community 81 - "storage.constants.ts"
Cohesion: 0.19
Nodes (9): isNotFound(), S3StorageOptions, OPTIONS, PART_SIZE, PART_URL_TTL_SEC, PLAYBACK_URL_TTL_SEC, VIDEO_CONTAINERS, VideoExtension (+1 more)

### Community 82 - "comments.service.ts"
Cohesion: 0.23
Nodes (10): CommentAuthor, CommentResponse, toAuthor(), withinEditWindow(), CreateCommentInput, createCommentSchema, UpdateCommentInput, updateCommentSchema (+2 more)

### Community 83 - "env.schema.ts"
Cohesion: 0.18
Nodes (11): ConfigModule, Global, Module, booleanish, envSchema, FALSY, formatIssues(), base (+3 more)

### Community 84 - "database.module.ts"
Cohesion: 0.38
Nodes (4): DRIZZLE, DependencyStatus, rebuildUserCountersSql, STORAGE_PROVIDER

### Community 85 - "AuthController"
Cohesion: 0.22
Nodes (8): All, AuthController, Controller, Inject, Post, Req, Res, UseGuards

### Community 86 - "AllExceptionsFilter"
Cohesion: 0.27
Nodes (6): Catch, AllExceptionsFilter, ErrorBody, isMachineCode(), slugify(), Injectable

### Community 87 - "AppController"
Cohesion: 0.40
Nodes (3): AppController, Controller, Get

### Community 88 - "DatabaseModule"
Cohesion: 0.33
Nodes (4): DatabaseModule, Global, Inject, Module

### Community 90 - "RateLimitModule"
Cohesion: 0.67
Nodes (3): RateLimitModule, Global, Module

## Knowledge Gaps
- **206 isolated node(s):** `branch-name.sh script`, `$schema`, `collection`, `sourceRoot`, `deleteOutDir` (+201 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **42 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `scripts` connect `scripts` to `package.json`?**
  _High betweenness centrality (0.236) - this node is a cross-community bridge._
- **Why does `build()` connect `scripts` to `HealthService`?**
  _High betweenness centrality (0.231) - this node is a cross-community bridge._
- **What connects `branch-name.sh script`, `$schema`, `collection` to the rest of the system?**
  _206 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Env` be split into smaller, more focused modules?**
  _Cohesion score 0.1437908496732026 - nodes in this community are weakly interconnected._
- **Should `users.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10606060606060606 - nodes in this community are weakly interconnected._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
- **Should `views.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1066066066066066 - nodes in this community are weakly interconnected._