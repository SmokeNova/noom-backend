# Graph Report - noom-backend  (2026-08-05)

## Corpus Check
- 191 files · ~120,082 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1248 nodes · 2910 edges · 109 communities (56 shown, 53 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 4 edges (avg confidence: 0.73)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4d1fee15`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.module.ts
- watch.controller.ts
- .completeOnboarding
- S3StorageProvider
- views.service.ts
- dependencies
- scripts
- auth.service.ts
- compilerOptions
- bootstrap.ts
- folders.service.ts
- exclude
- video-access.guard.ts
- devDependencies
- nest-cli.json
- upload.service.ts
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
- views.service.spec.ts
- auth.config.ts
- videos.service.ts
- transcripts.service.ts
- VideosService
- health.service.ts
- RateLimitGuard
- users.service.spec.ts
- StorageProvider
- StorageGovernorService
- CurrentUser
- gemini-transcription.provider.ts
- fixtures.ts
- Database
- SessionUser
- access-result.ts
- package.json
- transcript.schema.ts
- ids.ts
- RateLimitService
- download-filename.ts
- UsersService
- quotas.ts
- users.service.ts
- Global
- env.schema.ts
- .constructor
- AuthController
- AllExceptionsFilter
- @aws-sdk/client-s3
- Global
- system.controller.ts
- app.e2e-spec.ts
- Res
- Module
- Injectable
- helmet
- @nestjs/common
- @nestjs/platform-express
- @nestjs/schedule
- @node-rs/argon2
- pg
- reflect-metadata
- Body
- Controller
- CurrentUser
- Get
- HttpCode
- Param
- Post
- UseGuards

## God Nodes (most connected - your core abstractions)
1. `Database` - 73 edges
2. `SessionUser` - 68 edges
3. `VideosService` - 40 edges
4. `CurrentUser` - 32 edges
5. `VideoAccessContext` - 30 edges
6. `StorageProvider` - 28 edges
7. `RateLimit()` - 28 edges
8. `StorageGovernorService` - 28 edges
9. `Env` - 23 edges
10. `videoRow()` - 22 edges

## Surprising Connections (you probably didn't know these)
- `uploadingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/upload/upload.service.spec.ts → test/fixtures.ts
- `fakeDatabase` --references--> `Database`  [EXTRACTED]
  test/fake-db.ts → src/db/database.module.ts
- `build()` --calls--> `videoRow()`  [EXTRACTED]
  src/transcripts/transcripts.service.spec.ts → test/fixtures.ts
- `generatingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/transcripts/transcripts.service.spec.ts → test/fixtures.ts
- `access()` --calls--> `videoRow()`  [EXTRACTED]
  src/comments/comments.service.spec.ts → test/fixtures.ts

## Import Cycles
- None detected.

## Communities (109 total, 53 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.05
Nodes (50): Global, Module, AiModule, Module, AppController, Controller, Get, AuthModule (+42 more)

### Community 1 - "watch.controller.ts"
Cohesion: 0.20
Nodes (11): ClaimAccessDto, ClaimAccessInput, claimAccessSchema, CreateAccessDto, CreateAccessInput, createAccessSchema, VideoPasswordDto, VideoPasswordInput (+3 more)

### Community 2 - ".completeOnboarding"
Cohesion: 0.18
Nodes (11): UpdatePreferencesDto, MeController, Body, Controller, CurrentUser, Get, HttpCode, Patch (+3 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.09
Nodes (13): contentDisposition(), isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, RFC-5987, RFC-6266, RFC-5987 (+5 more)

### Community 4 - "views.service.ts"
Cohesion: 0.05
Nodes (45): APP_STATE_ID, appState, uploadReservations, account, session, authTables, user, verification (+37 more)

### Community 5 - "dependencies"
Cohesion: 0.11
Nodes (19): @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, @nestjs/config, @nestjs/core, nestjs-zod, dependencies, @aws-sdk/s3-request-presigner (+11 more)

### Community 6 - "scripts"
Cohesion: 0.10
Nodes (21): scripts, build, db:generate, db:migrate, db:push, db:studio, format, lint (+13 more)

### Community 7 - "auth.service.ts"
Cohesion: 0.16
Nodes (10): Auth, AUTH_BASE_PATH, AUTH_INSTANCE, REQUEST_USER_KEY, AuthService, Inject, Injectable, USER (+2 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 9 - "bootstrap.ts"
Cohesion: 0.15
Nodes (14): AppModule, Module, configureApp(), createExpressApp(), installBodyParsers(), isTranscriptAudioUpload(), LoggingInterceptor, statusOf() (+6 more)

### Community 10 - "folders.service.ts"
Cohesion: 0.08
Nodes (35): Query, CreateFolderDto, CreateFolderInput, createFolderSchema, DeleteFolderDto, DeleteFolderQuery, deleteFolderSchema, folderName (+27 more)

### Community 11 - "exclude"
Cohesion: 0.20
Nodes (9): dist, node_modules, **/*.spec.ts, src/**/*, test, exclude, extends, include (+1 more)

### Community 12 - "video-access.guard.ts"
Cohesion: 0.18
Nodes (8): AuthGuard, Injectable, Get, VideoAccess, denialFor(), Injectable, VIDEO_ACCESS_KEY, VideoAccessGuard

### Community 13 - "devDependencies"
Cohesion: 0.22
Nodes (9): eslint, eslint-plugin-prettier, globals, devDependencies, eslint, eslint-plugin-prettier, globals, typescript-eslint (+1 more)

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - "upload.service.ts"
Cohesion: 0.09
Nodes (27): MAX_PARTS, PART_SIZE, PART_URL_TTL_SEC, partCountFor(), partSizeFor(), storageKeys, VIDEO_CONTAINERS, VideoExtension (+19 more)

### Community 16 - "database.module.ts"
Cohesion: 0.22
Nodes (8): Env, DRIZZLE, PG_POOL, LedgerSnapshot, InsufficientStorageException, LedgerState, rebuildUserCountersSql, STORAGE_PROVIDER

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

### Community 58 - "views.service.spec.ts"
Cohesion: 0.09
Nodes (26): access(), build(), VIEWER, FOLDERS, AccessRole, build(), build(), OTHER_USER (+18 more)

### Community 59 - "auth.config.ts"
Cohesion: 0.08
Nodes (30): AuthEnv, createAuth(), logger, db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword() (+22 more)

### Community 60 - "videos.service.ts"
Cohesion: 0.19
Nodes (14): initialsOf(), toWatchResponse(), WatchResponse, ListVideosQuery, listVideosSchema, VIDEO_SORTS, VideoSort, UpdateVideoInput (+6 more)

### Community 61 - "transcripts.service.ts"
Cohesion: 0.07
Nodes (30): Injectable, Req, AiMetadataDto, AiMetadataInput, aiMetadataSchema, effectiveStatus(), minutesAgo(), NOW (+22 more)

### Community 62 - "VideosService"
Cohesion: 0.06
Nodes (22): Body, Controller, CurrentUser, Get, HttpCode, Param, Post, RateLimit (+14 more)

### Community 63 - "health.service.ts"
Cohesion: 0.15
Nodes (12): HealthController, LivenessReport, DEGRADED, OK, Controller, Get, HttpCode, Res (+4 more)

### Community 64 - "RateLimitGuard"
Cohesion: 0.24
Nodes (4): RateLimitOptions, RateLimitGuard, ContextInput, Injectable

### Community 65 - "users.service.spec.ts"
Cohesion: 0.31
Nodes (5): ensureUserProfile(), findUserProfile(), loadUserProfile(), UserProfileRow, user

### Community 66 - "StorageProvider"
Cohesion: 0.12
Nodes (4): Inject, Inject, StorageProvider, Inject

### Community 67 - "StorageGovernorService"
Cohesion: 0.12
Nodes (11): AdmissionOutcome, AdmissionRequest, decideAdmission(), isOverTripRatio(), isOverWarnRatio(), StorageGovernorService, toAdmissionException(), Inject (+3 more)

### Community 68 - "CurrentUser"
Cohesion: 0.14
Nodes (19): CurrentUser, RATE_LIMIT_KEY, RateLimit(), RateLimitScope, CreateVideoDto, ListVideosDto, UpdateVideoDto, VideoResponse (+11 more)

### Community 69 - "gemini-transcription.provider.ts"
Cohesion: 0.13
Nodes (13): TranscriptionError, TranscriptionErrorCode, TranscriptionProvider, TranscriptionRequest, TranscriptionResult, extractText(), GeminiResponse, GeminiTranscriptionProvider (+5 more)

### Community 70 - "fixtures.ts"
Cohesion: 0.29
Nodes (4): PLAYBACK_URL_TTL_RESTRICTED_SEC, PLAYBACK_URL_TTL_SEC, profileRow(), TEST_USER

### Community 71 - "Database"
Cohesion: 0.08
Nodes (31): Put, COMMENT_EDIT_WINDOW_MS, CommentAuthor, CommentReactionSummary, CommentResponse, toAuthor(), withinEditWindow(), CommentsController (+23 more)

### Community 72 - "SessionUser"
Cohesion: 0.14
Nodes (13): SessionUser, SharingController, Body, Controller, Delete, Get, HttpCode, Param (+5 more)

### Community 73 - "access-result.ts"
Cohesion: 0.16
Nodes (11): AccessLookups, AccessResult, AccessUser, ALLOW(), DENY(), DenyReason, isExpired(), resolveAccess() (+3 more)

### Community 74 - "package.json"
Cohesion: 0.22
Nodes (8): author, description, engines, node, license, name, private, version

### Community 75 - "transcript.schema.ts"
Cohesion: 0.20
Nodes (12): chapter, clamp(), flatten(), MAX_CHAPTERS, MAX_SEGMENTS, MAX_SUMMARY_LENGTH, MAX_TITLE_LENGTH, MAX_TRANSCRIPT_TEXT_BYTES (+4 more)

### Community 76 - "ids.ts"
Cohesion: 0.46
Nodes (6): generateAnonId(), generateInviteToken(), generateSlug(), generateVideoId(), randomId(), SLUG_LENGTH

### Community 77 - "RateLimitService"
Cohesion: 0.23
Nodes (4): RateLimitResult, RateLimitService, Injectable, Window

### Community 78 - "download-filename.ts"
Cohesion: 0.60
Nodes (3): downloadFilename(), EXTENSION_BY_MIME, stripControlChars()

### Community 79 - "UsersService"
Cohesion: 0.39
Nodes (3): Inject, Injectable, UsersService

### Community 80 - "quotas.ts"
Cohesion: 0.39
Nodes (5): COMMENT_REACTIONS, QUOTAS, RECORDING, CreateVideoInput, createVideoSchema

### Community 81 - "users.service.ts"
Cohesion: 0.32
Nodes (6): TRANSCRIPTION_PROVIDER, CompleteOnboardingDto, CompleteOnboardingInput, completeOnboardingSchema, UpdatePreferencesInput, updatePreferencesSchema

### Community 83 - "env.schema.ts"
Cohesion: 0.24
Nodes (8): booleanish, envSchema, FALSY, formatIssues(), base, prodExtras, TRUTHY, validateEnv()

### Community 84 - ".constructor"
Cohesion: 0.50
Nodes (3): StorageReconcileJob, Inject, Injectable

### Community 85 - "AuthController"
Cohesion: 0.22
Nodes (8): All, AuthController, Controller, Inject, Post, Req, Res, UseGuards

### Community 86 - "AllExceptionsFilter"
Cohesion: 0.27
Nodes (6): Catch, AllExceptionsFilter, ErrorBody, isMachineCode(), slugify(), Injectable

### Community 89 - "system.controller.ts"
Cohesion: 0.12
Nodes (11): AdminGuard, Injectable, SetUploadsDto, setUploadsSchema, StorageStatusResponse, SystemController, Body, Controller (+3 more)

### Community 90 - "app.e2e-spec.ts"
Cohesion: 0.40
Nodes (4): PROFILE_ROW, SESSION_USER, E2E_PROXY_SECRET, TEST_ENV

## Knowledge Gaps
- **243 isolated node(s):** `Stack`, `Authentication`, `Recording → uploaded, route by route`, `The storage governor`, ``VideoAccessGuard` — the one place access is decided` (+238 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **53 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `scripts` connect `scripts` to `package.json`?**
  _High betweenness centrality (0.187) - this node is a cross-community bridge._
- **Why does `build()` connect `scripts` to `health.service.ts`?**
  _High betweenness centrality (0.186) - this node is a cross-community bridge._
- **What connects `Stack`, `Authentication`, `Recording → uploaded, route by route` to the rest of the system?**
  _243 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `app.module.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.051615051615051616 - nodes in this community are weakly interconnected._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.08620689655172414 - nodes in this community are weakly interconnected._
- **Should `views.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0525879917184265 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._