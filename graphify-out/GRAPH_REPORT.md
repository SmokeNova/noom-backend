# Graph Report - noom-backend  (2026-08-05)

## Corpus Check
- 188 files · ~117,525 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1221 nodes · 2896 edges · 94 communities (57 shown, 37 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 4 edges (avg confidence: 0.73)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `dc8b4d6e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.module.ts
- video-access.guard.ts
- .completeOnboarding
- S3StorageProvider
- index.ts
- dependencies
- scripts
- auth.constants.ts
- compilerOptions
- bootstrap.ts
- folders.service.ts
- exclude
- .create
- devDependencies
- nest-cli.json
- upload.service.ts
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
- comments.service.spec.ts
- auth.config.ts
- videos.service.ts
- transcripts.service.ts
- VideosService
- .heartbeat
- .partUrls
- VideoRow
- database.module.ts
- StorageGovernorService
- auth.service.ts
- gemini-transcription.provider.ts
- views.service.spec.ts
- VideoAccessContext
- .create
- access-result.ts
- ai.module.ts
- transcript.schema.ts
- comment.response.ts
- RateLimitService
- Database
- UsersService
- quotas.ts
- users.service.ts
- Global
- env.schema.ts
- views.service.ts
- AuthController
- AllExceptionsFilter
- SessionUser
- Global
- system.controller.ts
- app.e2e-spec.ts
- Res
- Module
- Injectable

## God Nodes (most connected - your core abstractions)
1. `Database` - 75 edges
2. `SessionUser` - 68 edges
3. `VideosService` - 39 edges
4. `CurrentUser` - 32 edges
5. `VideoAccessContext` - 31 edges
6. `RateLimit()` - 30 edges
7. `StorageGovernorService` - 28 edges
8. `VideoRow` - 27 edges
9. `StorageProvider` - 26 edges
10. `Env` - 23 edges

## Surprising Connections (you probably didn't know these)
- `access()` --calls--> `videoRow()`  [EXTRACTED]
  src/comments/comments.service.spec.ts → test/fixtures.ts
- `fakeDatabase` --references--> `Database`  [EXTRACTED]
  test/fake-db.ts → src/db/database.module.ts
- `build()` --calls--> `videoRow()`  [EXTRACTED]
  src/transcripts/transcripts.service.spec.ts → test/fixtures.ts
- `generatingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/transcripts/transcripts.service.spec.ts → test/fixtures.ts
- `build()` --calls--> `videoRow()`  [EXTRACTED]
  src/sharing/video-access.guard.spec.ts → test/fixtures.ts

## Import Cycles
- None detected.

## Communities (94 total, 37 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.06
Nodes (46): Global, Module, AppController, Controller, Get, AuthModule, Global, Module (+38 more)

### Community 1 - "video-access.guard.ts"
Cohesion: 0.14
Nodes (15): ClaimAccessDto, ClaimAccessInput, claimAccessSchema, CreateAccessInput, createAccessSchema, VideoPasswordDto, VideoPasswordInput, videoPasswordSchema (+7 more)

### Community 2 - ".completeOnboarding"
Cohesion: 0.17
Nodes (12): CompleteOnboardingDto, UpdatePreferencesDto, MeController, Body, Controller, CurrentUser, Get, HttpCode (+4 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.11
Nodes (9): isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, Injectable, PLAYBACK_URL_TTL_SEC, BucketUsage, CompletedPart (+1 more)

### Community 4 - "index.ts"
Cohesion: 0.15
Nodes (17): account, session, authTables, user, verification, commentReactions, comments, accessRole (+9 more)

### Community 5 - "dependencies"
Cohesion: 0.05
Nodes (43): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, helmet, @nestjs/common, @nestjs/config, @nestjs/core (+35 more)

### Community 6 - "scripts"
Cohesion: 0.06
Nodes (33): scripts, build, db:generate, db:migrate, db:push, db:studio, format, lint (+25 more)

### Community 7 - "auth.constants.ts"
Cohesion: 0.15
Nodes (8): AUTH_BASE_PATH, AUTH_INSTANCE, REQUEST_USER_KEY, AuthService, Injectable, USER, OptionalAuthGuard, Injectable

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

### Community 12 - ".create"
Cohesion: 0.17
Nodes (14): Put, CommentsController, Body, Controller, Delete, Get, HttpCode, Param (+6 more)

### Community 13 - "devDependencies"
Cohesion: 0.22
Nodes (9): eslint, eslint-plugin-prettier, globals, devDependencies, eslint, eslint-plugin-prettier, globals, typescript-eslint (+1 more)

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - "upload.service.ts"
Cohesion: 0.22
Nodes (13): MAX_PARTS, PART_SIZE, PART_URL_TTL_SEC, partCountFor(), partSizeFor(), storageKeys, VIDEO_CONTAINERS, VideoExtension (+5 more)

### Community 16 - "storage-governor.service.ts"
Cohesion: 0.14
Nodes (11): APP_STATE_ID, appState, uploadReservations, AdmissionOutcome, AdmissionRequest, decideAdmission(), isOverTripRatio(), isOverWarnRatio() (+3 more)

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

### Community 58 - "comments.service.spec.ts"
Cohesion: 0.11
Nodes (19): COMMENT_EDIT_WINDOW_MS, access(), build(), VIEWER, FOLDERS, ensureUserProfile(), findUserProfile(), loadUserProfile() (+11 more)

### Community 59 - "auth.config.ts"
Cohesion: 0.07
Nodes (36): AuthEnv, createAuth(), logger, db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword() (+28 more)

### Community 60 - "videos.service.ts"
Cohesion: 0.19
Nodes (11): CreateVideoDto, CreateVideoInput, createVideoSchema, listVideosSchema, VIDEO_SORTS, VideoSort, decodeCursor(), DecodedCursor (+3 more)

### Community 61 - "transcripts.service.ts"
Cohesion: 0.05
Nodes (41): Injectable, Req, Res, Body, Controller, CurrentUser, Get, HttpCode (+33 more)

### Community 62 - "VideosService"
Cohesion: 0.08
Nodes (23): Inject, Inject, ListVideosDto, ListVideosQuery, UpdateVideoDto, UpdateVideoInput, toVideoResponse(), VideoResponse (+15 more)

### Community 63 - ".heartbeat"
Cohesion: 0.14
Nodes (14): AnalyticsController, Body, Controller, Get, HttpCode, Param, Post, Req (+6 more)

### Community 64 - ".partUrls"
Cohesion: 0.21
Nodes (9): Body, Controller, HttpCode, Param, Post, UseGuards, UploadController, PartUrl (+1 more)

### Community 65 - "VideoRow"
Cohesion: 0.18
Nodes (5): CompleteUploadInput, PartUrlsInput, Injectable, UploadService, VideoRow

### Community 66 - "database.module.ts"
Cohesion: 0.16
Nodes (5): DRIZZLE, DependencyStatus, rebuildUserCountersSql, STORAGE_PROVIDER, StorageProvider

### Community 67 - "StorageGovernorService"
Cohesion: 0.10
Nodes (13): StorageGovernorService, toAdmissionException(), Injectable, Cron, Inject, SystemController, Body, Controller (+5 more)

### Community 68 - "auth.service.ts"
Cohesion: 0.37
Nodes (8): CurrentUser, AuthGuard, Injectable, RATE_LIMIT_KEY, RateLimit(), RateLimitScope, RateLimitGuard, Injectable

### Community 69 - "gemini-transcription.provider.ts"
Cohesion: 0.12
Nodes (14): TRANSCRIPTION_PROVIDER, TranscriptionError, TranscriptionErrorCode, TranscriptionProvider, TranscriptionRequest, TranscriptionResult, extractText(), GeminiResponse (+6 more)

### Community 70 - "views.service.spec.ts"
Cohesion: 0.13
Nodes (15): build(), PLAYBACK_URL_TTL_RESTRICTED_SEC, AUDIO, build(), generatingRow(), RESULT, uploadingRow(), RETENTION_BUCKETS (+7 more)

### Community 71 - "VideoAccessContext"
Cohesion: 0.21
Nodes (12): CommentReactionSummary, CommentResponse, toAuthor(), withinEditWindow(), CommentsService, Injectable, CreateCommentInput, createCommentSchema (+4 more)

### Community 72 - ".create"
Cohesion: 0.17
Nodes (11): CreateAccessDto, SharingController, Body, Controller, Delete, Get, HttpCode, Param (+3 more)

### Community 73 - "access-result.ts"
Cohesion: 0.16
Nodes (11): AccessLookups, AccessResult, AccessUser, ALLOW(), DENY(), DenyReason, isExpired(), resolveAccess() (+3 more)

### Community 74 - "ai.module.ts"
Cohesion: 0.40
Nodes (4): AiModule, Module, Module, UsersModule

### Community 75 - "transcript.schema.ts"
Cohesion: 0.20
Nodes (12): chapter, clamp(), flatten(), MAX_CHAPTERS, MAX_SEGMENTS, MAX_SUMMARY_LENGTH, MAX_TITLE_LENGTH, MAX_TRANSCRIPT_TEXT_BYTES (+4 more)

### Community 76 - "comment.response.ts"
Cohesion: 0.18
Nodes (8): CommentAuthor, AccessRole, initialsOf(), toWatchResponse(), WatchResponse, Inject, Injectable, WatchService

### Community 77 - "RateLimitService"
Cohesion: 0.14
Nodes (6): RateLimitOptions, ContextInput, RateLimitResult, RateLimitService, Injectable, Window

### Community 78 - "Database"
Cohesion: 0.23
Nodes (6): Inject, Database, StorageSweeperJob, Cron, Injectable, Inject

### Community 79 - "UsersService"
Cohesion: 0.39
Nodes (3): Inject, Injectable, UsersService

### Community 80 - "quotas.ts"
Cohesion: 0.22
Nodes (8): COMMENT_REACTIONS, QUOTAS, RECORDING, build(), OTHER_USER, HeartbeatDto, HeartbeatInput, heartbeatSchema

### Community 81 - "users.service.ts"
Cohesion: 0.47
Nodes (4): CompleteOnboardingInput, completeOnboardingSchema, UpdatePreferencesInput, updatePreferencesSchema

### Community 83 - "env.schema.ts"
Cohesion: 0.24
Nodes (8): booleanish, envSchema, FALSY, formatIssues(), base, prodExtras, TRUTHY, validateEnv()

### Community 84 - "views.service.ts"
Cohesion: 0.17
Nodes (9): Env, userProfile, videoViews, Inject, StorageReconcileJob, Inject, Injectable, NamedViewer (+1 more)

### Community 85 - "AuthController"
Cohesion: 0.16
Nodes (10): All, Auth, AuthController, Controller, Inject, Post, Req, Res (+2 more)

### Community 86 - "AllExceptionsFilter"
Cohesion: 0.27
Nodes (6): Catch, AllExceptionsFilter, ErrorBody, isMachineCode(), slugify(), Injectable

### Community 87 - "SessionUser"
Cohesion: 0.26
Nodes (4): SessionUser, invitePathFor(), Injectable, ViewsService

### Community 89 - "system.controller.ts"
Cohesion: 0.25
Nodes (5): AdminGuard, Injectable, SetUploadsDto, setUploadsSchema, StorageStatusResponse

### Community 90 - "app.e2e-spec.ts"
Cohesion: 0.33
Nodes (5): PG_POOL, PROFILE_ROW, SESSION_USER, E2E_PROXY_SECRET, TEST_ENV

## Knowledge Gaps
- **238 isolated node(s):** `Stack`, `Authentication`, `Recording → uploaded, route by route`, `The storage governor`, ``VideoAccessGuard` — the one place access is decided` (+233 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **37 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `scripts` connect `scripts` to `dependencies`?**
  _High betweenness centrality (0.195) - this node is a cross-community bridge._
- **What connects `Stack`, `Authentication`, `Recording → uploaded, route by route` to the rest of the system?**
  _238 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `app.module.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05517503805175038 - nodes in this community are weakly interconnected._
- **Should `video-access.guard.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13666666666666666 - nodes in this community are weakly interconnected._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.10507246376811594 - nodes in this community are weakly interconnected._
- **Should `index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14942528735632185 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.045454545454545456 - nodes in this community are weakly interconnected._