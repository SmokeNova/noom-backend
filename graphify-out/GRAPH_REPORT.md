# Graph Report - noom-backend  (2026-08-05)

## Corpus Check
- 195 files · ~127,537 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1232 nodes · 3070 edges · 110 communities (66 shown, 44 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 5 edges (avg confidence: 0.74)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `18512488`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.module.ts
- access.dto.ts
- users.service.ts
- S3StorageProvider
- index.ts
- dependencies
- scripts
- video-access.guard.ts
- compilerOptions
- bootstrap.ts
- folders.service.ts
- exclude
- quotas.ts
- devDependencies
- nest-cli.json
- .partUrls
- database.module.ts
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
- transcripts.service.ts
- auth.config.ts
- transcripts.service.spec.ts
- CurrentUser
- VideosService
- auth.module.ts
- auth.service.ts
- proxy.guard.ts
- StorageProvider
- Database
- VideosController
- gemini-transcription.provider.ts
- upload.service.ts
- comments.service.ts
- VideoAccessService
- access-result.ts
- videos.service.ts
- AppController
- SessionUser
- RateLimitService
- download-filename.ts
- CommentsModule
- storage-governor.service.ts
- RateLimitModule
- VideoRow
- env.schema.ts
- system.controller.ts
- AuthController
- AllExceptionsFilter
- HealthService
- DatabaseModule
- SystemController
- fake-db.ts
- package.json
- video-access.service.spec.ts
- .claimInvite
- ai.module.ts
- comments.service.spec.ts
- views.service.spec.ts
- app.e2e-spec.ts
- .constructor
- @aws-sdk/client-s3
- helmet
- @nestjs/common
- @nestjs/platform-express
- @nestjs/schedule
- @node-rs/argon2
- pg
- reflect-metadata
- .constructor
- FoldersModule
- ViewsModule

## God Nodes (most connected - your core abstractions)
1. `SessionUser` - 101 edges
2. `Database` - 94 edges
3. `CurrentUser` - 44 edges
4. `VideosService` - 41 edges
5. `VideoAccessContext` - 38 edges
6. `RateLimit()` - 30 edges
7. `StorageGovernorService` - 29 edges
8. `VideoRow` - 29 edges
9. `StorageProvider` - 28 edges
10. `Env` - 23 edges

## Surprising Connections (you probably didn't know these)
- `access()` --calls--> `videoRow()`  [EXTRACTED]
  src/comments/comments.service.spec.ts → test/fixtures.ts
- `uploadingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/upload/upload.service.spec.ts → test/fixtures.ts
- `access()` --calls--> `videoRow()`  [EXTRACTED]
  src/views/views.service.spec.ts → test/fixtures.ts
- `build()` --calls--> `fakeDatabase`  [EXTRACTED]
  src/comments/comments.service.spec.ts → test/fake-db.ts
- `fakeDatabase` --references--> `Database`  [EXTRACTED]
  test/fake-db.ts → src/db/database.module.ts

## Import Cycles
- None detected.

## Communities (110 total, 44 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.21
Nodes (12): GovernorModule, Module, HealthModule, Module, JobsModule, Module, StorageModule, Module (+4 more)

### Community 1 - "access.dto.ts"
Cohesion: 0.18
Nodes (13): generateAnonId(), generateInviteToken(), generateSlug(), generateVideoId(), randomId(), SLUG_LENGTH, ClaimAccessDto, ClaimAccessInput (+5 more)

### Community 2 - "users.service.ts"
Cohesion: 0.10
Nodes (23): userProfile, CompleteOnboardingDto, CompleteOnboardingInput, completeOnboardingSchema, UpdatePreferencesDto, UpdatePreferencesInput, updatePreferencesSchema, MeController (+15 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.09
Nodes (13): contentDisposition(), isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, RFC-5987, RFC-6266, RFC-5987 (+5 more)

### Community 4 - "index.ts"
Cohesion: 0.15
Nodes (16): APP_STATE_ID, appState, uploadReservations, account, session, authTables, user, verification (+8 more)

### Community 5 - "dependencies"
Cohesion: 0.11
Nodes (19): @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, @nestjs/config, @nestjs/core, nestjs-zod, dependencies, @aws-sdk/s3-request-presigner (+11 more)

### Community 6 - "scripts"
Cohesion: 0.10
Nodes (21): scripts, build, db:generate, db:migrate, db:push, db:studio, format, lint (+13 more)

### Community 7 - "video-access.guard.ts"
Cohesion: 0.12
Nodes (11): AUTH_BASE_PATH, REQUEST_USER_KEY, AuthService, Inject, Injectable, USER, OptionalAuthGuard, Injectable (+3 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 9 - "bootstrap.ts"
Cohesion: 0.15
Nodes (15): AppModule, Module, logger, configureApp(), createExpressApp(), installBodyParsers(), isTranscriptAudioUpload(), LoggingInterceptor (+7 more)

### Community 10 - "folders.service.ts"
Cohesion: 0.08
Nodes (34): CreateFolderDto, CreateFolderInput, createFolderSchema, DeleteFolderDto, DeleteFolderQuery, deleteFolderSchema, folderName, UpdateFolderDto (+26 more)

### Community 11 - "exclude"
Cohesion: 0.20
Nodes (9): dist, node_modules, **/*.spec.ts, src/**/*, test, exclude, extends, include (+1 more)

### Community 12 - "quotas.ts"
Cohesion: 0.21
Nodes (8): COMMENT_REACTIONS, QUOTAS, RECORDING, CreateAccessInput, GrantState, invitePathFor(), CreateVideoInput, createVideoSchema

### Community 13 - "devDependencies"
Cohesion: 0.22
Nodes (9): eslint, eslint-plugin-prettier, globals, devDependencies, eslint, eslint-plugin-prettier, globals, typescript-eslint (+1 more)

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - ".partUrls"
Cohesion: 0.32
Nodes (8): Body, Controller, HttpCode, Param, Post, UseGuards, UploadController, UploadInitResponse

### Community 16 - "database.module.ts"
Cohesion: 0.25
Nodes (7): Env, DRIZZLE, PG_POOL, DependencyStatus, rebuildUserCountersSql, STORAGE_PROVIDER, Inject

### Community 17 - "post-commit"
Cohesion: 0.40
Nodes (4): post-commit script, GRAPHIFY_CHANGED, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 18 - "setup-bucket.ts"
Cohesion: 0.52
Nodes (6): buildCorsRules(), clearNativeCorsRules(), isNativeCorsConflict(), LIFECYCLE_RULES, main(), required()

### Community 19 - "Noom API"
Cohesion: 0.05
Nodes (37): 1. Neon — Postgres (required), 2. Backblaze B2 — object storage (required), 3. Render — hosting (required to deploy; nothing to do for local development), 4. A keep-alive pinger (required in production), 5. Google AI Studio — Gemini (optional, but transcripts need it), 6. Sentry (optional), Architecture in five points, Authentication (+29 more)

### Community 20 - "post-checkout"
Cohesion: 0.50
Nodes (3): post-checkout script, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 57 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): scripts/**/*.ts, compilerOptions, module, moduleResolution, extends, include, ./tsconfig.json

### Community 58 - "transcripts.service.ts"
Cohesion: 0.07
Nodes (30): transcripts, AiMetadataDto, AiMetadataInput, aiMetadataSchema, effectiveStatus(), minutesAgo(), NOW, toTranscriptResponse() (+22 more)

### Community 59 - "auth.config.ts"
Cohesion: 0.07
Nodes (30): AuthEnv, createAuth(), db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword(), PASSWORD_MAX_LENGTH (+22 more)

### Community 60 - "transcripts.service.spec.ts"
Cohesion: 0.18
Nodes (12): TranscriptionProvider, build(), access(), PLAYBACK_URL_TTL_SEC, AUDIO, build(), generatingRow(), RESULT (+4 more)

### Community 61 - "CurrentUser"
Cohesion: 0.11
Nodes (25): Put, CurrentUser, CommentsController, Body, Controller, Delete, Get, HttpCode (+17 more)

### Community 62 - "VideosService"
Cohesion: 0.23
Nodes (6): Inject, ListVideosQuery, VideoResponse, escapeLike(), Injectable, VideosService

### Community 63 - "auth.module.ts"
Cohesion: 0.29
Nodes (9): AuthModule, Global, Module, SharingModule, Module, TranscriptsModule, Module, Module (+1 more)

### Community 64 - "auth.service.ts"
Cohesion: 0.21
Nodes (11): Auth, AUTH_INSTANCE, AuthGuard, Injectable, RATE_LIMIT_KEY, RateLimit(), RateLimitOptions, RateLimitScope (+3 more)

### Community 65 - "proxy.guard.ts"
Cohesion: 0.18
Nodes (7): CommonModule, Global, Module, constantTimeEquals(), ProxyGuard, SECRET, Injectable

### Community 66 - "StorageProvider"
Cohesion: 0.12
Nodes (3): Inject, Inject, StorageProvider

### Community 67 - "Database"
Cohesion: 0.12
Nodes (11): Database, StorageGovernorService, toAdmissionException(), Inject, Injectable, Cron, StorageSweeperJob, Cron (+3 more)

### Community 68 - "VideosController"
Cohesion: 0.11
Nodes (15): CreateVideoDto, ListVideosDto, UpdateVideoDto, Body, Controller, Delete, Get, HttpCode (+7 more)

### Community 69 - "gemini-transcription.provider.ts"
Cohesion: 0.08
Nodes (27): TRANSCRIPTION_PROVIDER, TranscriptionError, TranscriptionErrorCode, TranscriptionRequest, TranscriptionResult, extractText(), GeminiResponse, GeminiTranscriptionProvider (+19 more)

### Community 70 - "upload.service.ts"
Cohesion: 0.16
Nodes (16): MAX_PARTS, PART_SIZE, PART_URL_TTL_SEC, partCountFor(), partSizeFor(), storageKeys, VIDEO_CONTAINERS, VideoExtension (+8 more)

### Community 71 - "comments.service.ts"
Cohesion: 0.16
Nodes (15): COMMENT_EDIT_WINDOW_MS, CommentAuthor, CommentReactionSummary, CommentResponse, toAuthor(), withinEditWindow(), CommentsService, Injectable (+7 more)

### Community 72 - "VideoAccessService"
Cohesion: 0.12
Nodes (14): CreateAccessDto, SharingController, Body, Controller, Delete, Get, HttpCode, Param (+6 more)

### Community 73 - "access-result.ts"
Cohesion: 0.13
Nodes (12): AccessLookups, AccessResult, AccessUser, ALLOW(), DENY(), DenyReason, isExpired(), resolveAccess() (+4 more)

### Community 74 - "videos.service.ts"
Cohesion: 0.27
Nodes (8): PLAYBACK_URL_TTL_RESTRICTED_SEC, listVideosSchema, VIDEO_SORTS, VideoSort, decodeCursor(), DecodedCursor, encodeCursor(), SORT_SPECS

### Community 75 - "AppController"
Cohesion: 0.40
Nodes (3): AppController, Controller, Get

### Community 76 - "SessionUser"
Cohesion: 0.10
Nodes (25): SessionUser, Get, initialsOf(), toWatchResponse(), HeartbeatDto, HeartbeatInput, heartbeatSchema, AnalyticsController (+17 more)

### Community 77 - "RateLimitService"
Cohesion: 0.21
Nodes (4): RateLimitResult, RateLimitService, Injectable, Window

### Community 78 - "download-filename.ts"
Cohesion: 0.47
Nodes (3): downloadFilename(), EXTENSION_BY_MIME, stripControlChars()

### Community 80 - "storage-governor.service.ts"
Cohesion: 0.21
Nodes (8): AdmissionOutcome, AdmissionRequest, decideAdmission(), isOverTripRatio(), isOverWarnRatio(), LedgerSnapshot, InsufficientStorageException, LedgerState

### Community 81 - "RateLimitModule"
Cohesion: 0.67
Nodes (3): RateLimitModule, Global, Module

### Community 82 - "VideoRow"
Cohesion: 0.18
Nodes (5): CompleteUploadInput, Injectable, UploadService, SortSpec, VideoRow

### Community 83 - "env.schema.ts"
Cohesion: 0.18
Nodes (11): ConfigModule, Global, Module, booleanish, envSchema, FALSY, formatIssues(), base (+3 more)

### Community 84 - "system.controller.ts"
Cohesion: 0.25
Nodes (5): AdminGuard, Injectable, SetUploadsDto, setUploadsSchema, StorageStatusResponse

### Community 85 - "AuthController"
Cohesion: 0.22
Nodes (8): All, AuthController, Controller, Inject, Post, Req, Res, UseGuards

### Community 86 - "AllExceptionsFilter"
Cohesion: 0.27
Nodes (6): Catch, AllExceptionsFilter, ErrorBody, isMachineCode(), slugify(), Injectable

### Community 87 - "HealthService"
Cohesion: 0.17
Nodes (11): HealthController, LivenessReport, DEGRADED, OK, Controller, Get, HttpCode, Res (+3 more)

### Community 88 - "DatabaseModule"
Cohesion: 0.33
Nodes (4): DatabaseModule, Global, Inject, Module

### Community 89 - "SystemController"
Cohesion: 0.20
Nodes (7): SystemController, Body, Controller, Get, HttpCode, Post, UseGuards

### Community 90 - "fake-db.ts"
Cohesion: 0.17
Nodes (9): FOLDERS, user, BUILDER_METHODS, BuilderCalls, BuilderMethod, CALLS, FakeQueryBuilder, payloadOf() (+1 more)

### Community 91 - "package.json"
Cohesion: 0.22
Nodes (8): author, description, engines, node, license, name, private, version

### Community 92 - "video-access.service.spec.ts"
Cohesion: 0.29
Nodes (6): build(), build(), OTHER_USER, build(), build(), fakeDatabase

### Community 93 - ".claimInvite"
Cohesion: 0.43
Nodes (5): Body, HttpCode, Param, Post, Res

### Community 94 - "ai.module.ts"
Cohesion: 0.40
Nodes (4): AiModule, Module, Module, UsersModule

### Community 95 - "comments.service.spec.ts"
Cohesion: 0.33
Nodes (3): access(), VIEWER, calledBuilderMethod()

### Community 96 - "views.service.spec.ts"
Cohesion: 0.33
Nodes (3): RETENTION_BUCKETS, access(), VIEWER

### Community 97 - "app.e2e-spec.ts"
Cohesion: 0.40
Nodes (4): PROFILE_ROW, SESSION_USER, E2E_PROXY_SECRET, TEST_ENV

### Community 98 - ".constructor"
Cohesion: 0.50
Nodes (3): StorageReconcileJob, Inject, Injectable

## Knowledge Gaps
- **240 isolated node(s):** `branch-name.sh script`, `$schema`, `collection`, `sourceRoot`, `deleteOutDir` (+235 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **44 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `scripts` connect `scripts` to `package.json`?**
  _High betweenness centrality (0.176) - this node is a cross-community bridge._
- **Why does `build()` connect `scripts` to `HealthService`?**
  _High betweenness centrality (0.176) - this node is a cross-community bridge._
- **What connects `branch-name.sh script`, `$schema`, `collection` to the rest of the system?**
  _240 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `users.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09957325746799431 - nodes in this community are weakly interconnected._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.08620689655172414 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._
- **Should `scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._