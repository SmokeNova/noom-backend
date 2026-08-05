# Graph Report - noom-backend  (2026-08-05)

## Corpus Check
- 186 files · ~111,435 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1215 nodes · 2901 edges · 92 communities (56 shown, 36 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 4 edges (avg confidence: 0.73)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f0d84ec0`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- storage.module.ts
- proxy.guard.ts
- .completeOnboarding
- S3StorageProvider
- index.ts
- dependencies
- scripts
- auth.service.ts
- compilerOptions
- bootstrap.ts
- folders.service.ts
- exclude
- CurrentUser
- devDependencies
- nest-cli.json
- videos.service.ts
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
- list-cursor.ts
- transcripts.service.ts
- VideosController
- views.controller.ts
- SessionUser
- .requireOwned
- StorageProvider
- Database
- watch.controller.ts
- gemini-transcription.provider.ts
- auth.module.ts
- comments.service.ts
- VideoAccessService
- access-result.ts
- app.module.ts
- transcript.schema.ts
- VideoRow
- RateLimitService
- SystemController
- UsersService
- VideosService
- users.service.ts
- Global
- env.schema.ts
- views.service.ts
- .handleWrite
- AllExceptionsFilter
- AppController
- DatabaseModule
- AdminGuard
- RateLimitModule
- Res

## God Nodes (most connected - your core abstractions)
1. `SessionUser` - 68 edges
2. `Database` - 68 edges
3. `VideosService` - 40 edges
4. `CurrentUser` - 32 edges
5. `VideoAccessContext` - 31 edges
6. `RateLimit()` - 30 edges
7. `VideoRow` - 28 edges
8. `StorageGovernorService` - 28 edges
9. `StorageProvider` - 26 edges
10. `Env` - 23 edges

## Surprising Connections (you probably didn't know these)
- `build()` --calls--> `videoRow()`  [EXTRACTED]
  src/sharing/video-access.guard.spec.ts → test/fixtures.ts
- `build()` --calls--> `videoRow()`  [EXTRACTED]
  src/transcripts/transcripts.service.spec.ts → test/fixtures.ts
- `generatingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/transcripts/transcripts.service.spec.ts → test/fixtures.ts
- `access()` --calls--> `videoRow()`  [EXTRACTED]
  src/comments/comments.service.spec.ts → test/fixtures.ts
- `uploadingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/upload/upload.service.spec.ts → test/fixtures.ts

## Import Cycles
- None detected.

## Communities (92 total, 36 thin omitted)

### Community 0 - "storage.module.ts"
Cohesion: 0.16
Nodes (12): GovernorModule, Module, HealthModule, Module, JobsModule, Module, StorageModule, Module (+4 more)

### Community 1 - "proxy.guard.ts"
Cohesion: 0.18
Nodes (7): CommonModule, Global, Module, constantTimeEquals(), ProxyGuard, SECRET, Injectable

### Community 2 - ".completeOnboarding"
Cohesion: 0.18
Nodes (11): UpdatePreferencesDto, MeController, Body, Controller, CurrentUser, Get, HttpCode, Patch (+3 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.12
Nodes (8): isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, Injectable, BucketUsage, CompletedPart, ObjectHead

### Community 4 - "index.ts"
Cohesion: 0.14
Nodes (18): APP_STATE_ID, appState, uploadReservations, account, session, authTables, user, verification (+10 more)

### Community 5 - "dependencies"
Cohesion: 0.05
Nodes (43): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, helmet, @nestjs/common, @nestjs/config, @nestjs/core (+35 more)

### Community 6 - "scripts"
Cohesion: 0.06
Nodes (32): scripts, build, db:generate, db:migrate, db:push, db:studio, format, lint (+24 more)

### Community 7 - "auth.service.ts"
Cohesion: 0.12
Nodes (13): Auth, AUTH_BASE_PATH, AUTH_INSTANCE, REQUEST_USER_KEY, AuthController, Controller, Inject, AuthService (+5 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 9 - "bootstrap.ts"
Cohesion: 0.15
Nodes (14): AppModule, Module, configureApp(), createExpressApp(), installBodyParsers(), isTranscriptAudioUpload(), LoggingInterceptor, statusOf() (+6 more)

### Community 10 - "folders.service.ts"
Cohesion: 0.08
Nodes (35): CreateFolderDto, CreateFolderInput, createFolderSchema, DeleteFolderDto, DeleteFolderQuery, deleteFolderSchema, folderName, UpdateFolderDto (+27 more)

### Community 11 - "exclude"
Cohesion: 0.20
Nodes (9): dist, node_modules, **/*.spec.ts, src/**/*, test, exclude, extends, include (+1 more)

### Community 12 - "CurrentUser"
Cohesion: 0.14
Nodes (21): Put, CurrentUser, CommentsController, Body, Controller, Delete, Get, HttpCode (+13 more)

### Community 13 - "devDependencies"
Cohesion: 0.22
Nodes (9): eslint, eslint-plugin-prettier, globals, devDependencies, eslint, eslint-plugin-prettier, globals, typescript-eslint (+1 more)

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - "videos.service.ts"
Cohesion: 0.16
Nodes (19): userProfile, DependencyStatus, MAX_PARTS, PART_SIZE, PART_URL_TTL_SEC, partCountFor(), partSizeFor(), PLAYBACK_URL_TTL_RESTRICTED_SEC (+11 more)

### Community 16 - "storage-governor.service.ts"
Cohesion: 0.14
Nodes (15): COMMENT_REACTIONS, QUOTAS, RECORDING, AdmissionOutcome, AdmissionRequest, decideAdmission(), isOverWarnRatio(), LedgerSnapshot (+7 more)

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
Cohesion: 0.07
Nodes (39): COMMENT_EDIT_WINDOW_MS, access(), build(), VIEWER, PG_POOL, FOLDERS, build(), OTHER_USER (+31 more)

### Community 59 - "auth.config.ts"
Cohesion: 0.05
Nodes (45): AuthEnv, createAuth(), logger, db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword() (+37 more)

### Community 60 - "list-cursor.ts"
Cohesion: 0.17
Nodes (10): ListVideosQuery, listVideosSchema, VIDEO_SORTS, VideoSort, decodeCursor(), DecodedCursor, encodeCursor(), SORT_SPECS (+2 more)

### Community 61 - "transcripts.service.ts"
Cohesion: 0.06
Nodes (39): Req, Res, Body, Controller, CurrentUser, Get, HttpCode, Param (+31 more)

### Community 62 - "VideosController"
Cohesion: 0.13
Nodes (13): Query, ListVideosDto, UpdateVideoDto, Body, Controller, Delete, Get, HttpCode (+5 more)

### Community 63 - "views.controller.ts"
Cohesion: 0.11
Nodes (19): HeartbeatDto, HeartbeatInput, heartbeatSchema, AnalyticsController, Body, Controller, Get, HttpCode (+11 more)

### Community 64 - "SessionUser"
Cohesion: 0.17
Nodes (14): SessionUser, CompleteUploadDto, PartUrlsDto, Body, Controller, HttpCode, Param, Post (+6 more)

### Community 65 - ".requireOwned"
Cohesion: 0.25
Nodes (3): CompleteUploadInput, Injectable, UploadService

### Community 67 - "Database"
Cohesion: 0.11
Nodes (12): Database, isOverTripRatio(), StorageGovernorService, toAdmissionException(), Inject, Injectable, Cron, StorageSweeperJob (+4 more)

### Community 68 - "watch.controller.ts"
Cohesion: 0.21
Nodes (9): AuthGuard, Injectable, RATE_LIMIT_KEY, RateLimit(), RateLimitOptions, RateLimitScope, RateLimitGuard, ContextInput (+1 more)

### Community 69 - "gemini-transcription.provider.ts"
Cohesion: 0.11
Nodes (14): TranscriptionError, TranscriptionErrorCode, TranscriptionProvider, TranscriptionRequest, TranscriptionResult, extractText(), GeminiResponse, GeminiTranscriptionProvider (+6 more)

### Community 70 - "auth.module.ts"
Cohesion: 0.35
Nodes (7): AuthModule, Global, Module, SharingModule, Module, Module, VideosModule

### Community 71 - "comments.service.ts"
Cohesion: 0.12
Nodes (18): CommentAuthor, CommentReactionSummary, CommentResponse, toAuthor(), withinEditWindow(), CommentsService, Inject, Injectable (+10 more)

### Community 72 - "VideoAccessService"
Cohesion: 0.11
Nodes (14): CreateAccessDto, SharingController, Body, Controller, Delete, Get, HttpCode, Param (+6 more)

### Community 73 - "access-result.ts"
Cohesion: 0.16
Nodes (11): AccessLookups, AccessResult, AccessUser, ALLOW(), DENY(), DenyReason, isExpired(), resolveAccess() (+3 more)

### Community 74 - "app.module.ts"
Cohesion: 0.17
Nodes (12): AiModule, Module, CommentsModule, Module, FoldersModule, Module, TranscriptsModule, Module (+4 more)

### Community 75 - "transcript.schema.ts"
Cohesion: 0.20
Nodes (12): chapter, clamp(), flatten(), MAX_CHAPTERS, MAX_SEGMENTS, MAX_SUMMARY_LENGTH, MAX_TITLE_LENGTH, MAX_TRANSCRIPT_TEXT_BYTES (+4 more)

### Community 76 - "VideoRow"
Cohesion: 0.23
Nodes (4): Inject, Injectable, WatchService, VideoRow

### Community 77 - "RateLimitService"
Cohesion: 0.23
Nodes (4): RateLimitResult, RateLimitService, Injectable, Window

### Community 78 - "SystemController"
Cohesion: 0.22
Nodes (7): SystemController, Body, Controller, Get, HttpCode, Post, UseGuards

### Community 79 - "UsersService"
Cohesion: 0.39
Nodes (3): Inject, Injectable, UsersService

### Community 80 - "VideosService"
Cohesion: 0.27
Nodes (5): Inject, VideoResponse, Inject, Injectable, VideosService

### Community 81 - "users.service.ts"
Cohesion: 0.32
Nodes (6): TRANSCRIPTION_PROVIDER, CompleteOnboardingDto, CompleteOnboardingInput, completeOnboardingSchema, UpdatePreferencesInput, updatePreferencesSchema

### Community 83 - "env.schema.ts"
Cohesion: 0.18
Nodes (11): Global, ConfigModule, Module, booleanish, envSchema, FALSY, formatIssues(), base (+3 more)

### Community 84 - "views.service.ts"
Cohesion: 0.15
Nodes (12): Env, DRIZZLE, videoViews, StorageReconcileJob, Inject, Injectable, rebuildUserCountersSql, GrantState (+4 more)

### Community 85 - ".handleWrite"
Cohesion: 0.33
Nodes (5): All, Post, Req, Res, UseGuards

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
- **234 isolated node(s):** `TranscriptionErrorCode`, `REQUEST`, `MODEL_JSON`, `RESPONSE_SCHEMA`, `SYSTEM_INSTRUCTION` (+229 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **36 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `scripts` connect `scripts` to `dependencies`?**
  _High betweenness centrality (0.187) - this node is a cross-community bridge._
- **What connects `TranscriptionErrorCode`, `REQUEST`, `MODEL_JSON` to the rest of the system?**
  _234 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.11594202898550725 - nodes in this community are weakly interconnected._
- **Should `index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13911290322580644 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.045454545454545456 - nodes in this community are weakly interconnected._
- **Should `scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.06342780026990553 - nodes in this community are weakly interconnected._
- **Should `auth.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11822660098522167 - nodes in this community are weakly interconnected._