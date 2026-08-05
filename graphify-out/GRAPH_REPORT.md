# Graph Report - noom-backend  (2026-08-06)

## Corpus Check
- 199 files · ~137,478 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1277 nodes · 3122 edges · 110 communities (66 shown, 44 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 5 edges (avg confidence: 0.74)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ca229b25`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.module.ts
- SessionUser
- users.service.ts
- S3StorageProvider
- index.ts
- dependencies
- scripts
- VideoAccessContext
- compilerOptions
- bootstrap.ts
- folders.service.ts
- exclude
- system.controller.ts
- devDependencies
- nest-cli.json
- CurrentUser
- database.module.ts
- post-commit
- setup-bucket.ts
- Architecture in five points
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
- TranscriptsService
- auth.config.ts
- views.service.spec.ts
- access.dto.ts
- views.service.ts
- auth.module.ts
- auth.service.ts
- proxy.guard.ts
- UsersService
- StorageGovernorService
- VideoResponse
- gemini-transcription.provider.ts
- upload.service.ts
- Database
- .create
- access-result.ts
- videos.service.ts
- AppController
- StorageProvider
- RateLimitGuard
- video-access.guard.ts
- CommentsModule
- .heartbeat
- RateLimitModule
- UploadService
- env.schema.ts
- .remove
- AuthController
- AllExceptionsFilter
- transcripts.service.ts
- DatabaseModule
- watch.service.ts
- WatchService
- StorageSweeperJob
- SystemController
- Cron
- Body
- Controller
- Get
- HttpCode
- Patch
- Post
- UseGuards
- package.json
- health.controller.spec.ts
- HealthController
- .constructor
- complete-onboarding.dto.ts
- HealthService
- UploadModule
- FoldersModule
- ViewsModule

## God Nodes (most connected - your core abstractions)
1. `SessionUser` - 94 edges
2. `Database` - 73 edges
3. `CurrentUser` - 41 edges
4. `VideosService` - 40 edges
5. `VideoAccessContext` - 35 edges
6. `StorageGovernorService` - 34 edges
7. `StorageProvider` - 33 edges
8. `RateLimit()` - 28 edges
9. `VideoRow` - 28 edges
10. `videoRow()` - 23 edges

## Surprising Connections (you probably didn't know these)
- `access()` --calls--> `videoRow()`  [EXTRACTED]
  src/comments/comments.service.spec.ts → test/fixtures.ts
- `build()` --calls--> `fakeDatabase`  [EXTRACTED]
  src/comments/comments.service.spec.ts → test/fake-db.ts
- `fakeDatabase` --references--> `Database`  [EXTRACTED]
  test/fake-db.ts → src/db/database.module.ts
- `build()` --calls--> `videoRow()`  [EXTRACTED]
  src/sharing/video-access.guard.spec.ts → test/fixtures.ts
- `access()` --calls--> `videoRow()`  [EXTRACTED]
  src/sharing/watch.service.spec.ts → test/fixtures.ts

## Import Cycles
- None detected.

## Communities (110 total, 44 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.18
Nodes (14): AiModule, Module, GovernorModule, Module, HealthModule, Module, JobsModule, Module (+6 more)

### Community 1 - "SessionUser"
Cohesion: 0.24
Nodes (4): SessionUser, invitePathFor(), Injectable, VideoAccessService

### Community 2 - "users.service.ts"
Cohesion: 0.20
Nodes (10): AVATAR, COMMENT_REACTIONS, QUOTAS, RECORDING, ensureUserProfile(), findUserProfile(), loadUserProfile(), UserProfileRow (+2 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.08
Nodes (8): contentDisposition(), isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, RFC-5987, RFC-6266, Injectable

### Community 4 - "index.ts"
Cohesion: 0.15
Nodes (17): APP_STATE_ID, appState, uploadReservations, account, session, authTables, user, verification (+9 more)

### Community 5 - "dependencies"
Cohesion: 0.06
Nodes (35): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, helmet, @nestjs/common, @nestjs/config, @nestjs/core (+27 more)

### Community 6 - "scripts"
Cohesion: 0.11
Nodes (19): scripts, build, db:generate, db:migrate, db:push, db:studio, format, lint (+11 more)

### Community 7 - "VideoAccessContext"
Cohesion: 0.16
Nodes (19): CommentResponse, CommentsController, Body, Controller, Delete, Get, HttpCode, Param (+11 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 9 - "bootstrap.ts"
Cohesion: 0.15
Nodes (15): AppModule, Module, logger, configureApp(), createExpressApp(), installBodyParsers(), isTranscriptAudioUpload(), LoggingInterceptor (+7 more)

### Community 10 - "folders.service.ts"
Cohesion: 0.11
Nodes (23): CreateFolderDto, CreateFolderInput, createFolderSchema, DeleteFolderQuery, deleteFolderSchema, folderName, UpdateFolderDto, UpdateFolderInput (+15 more)

### Community 11 - "exclude"
Cohesion: 0.20
Nodes (9): dist, node_modules, **/*.spec.ts, src/**/*, test, exclude, extends, include (+1 more)

### Community 12 - "system.controller.ts"
Cohesion: 0.25
Nodes (5): AdminGuard, Injectable, SetUploadsDto, setUploadsSchema, StorageStatusResponse

### Community 13 - "devDependencies"
Cohesion: 0.22
Nodes (9): eslint, eslint-plugin-prettier, globals, devDependencies, eslint, eslint-plugin-prettier, globals, typescript-eslint (+1 more)

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - "CurrentUser"
Cohesion: 0.21
Nodes (15): CurrentUser, RateLimit(), CompleteUploadDto, completeUploadSchema, PartUrlsDto, partUrlsSchema, Body, Controller (+7 more)

### Community 16 - "database.module.ts"
Cohesion: 0.11
Nodes (18): Env, DRIZZLE, PG_POOL, AdmissionOutcome, AdmissionRequest, decideAdmission(), isOverTripRatio(), isOverWarnRatio() (+10 more)

### Community 17 - "post-commit"
Cohesion: 0.40
Nodes (4): post-commit script, GRAPHIFY_CHANGED, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 18 - "setup-bucket.ts"
Cohesion: 0.52
Nodes (6): buildCorsRules(), clearNativeCorsRules(), isNativeCorsConflict(), LIFECYCLE_RULES, main(), required()

### Community 19 - "Architecture in five points"
Cohesion: 0.05
Nodes (38): 1. Neon — Postgres (required), 2. Backblaze B2 — object storage (required), 3. Render — hosting (required to deploy; nothing to do for local development), 4. A keep-alive pinger (required in production), 5. Google AI Studio — Gemini (optional, but transcripts need it), 6. Sentry (optional), Architecture in five points, Authentication (+30 more)

### Community 20 - "post-checkout"
Cohesion: 0.50
Nodes (3): post-checkout script, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 57 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): scripts/**/*.ts, compilerOptions, module, moduleResolution, extends, include, ./tsconfig.json

### Community 58 - "TranscriptsService"
Cohesion: 0.11
Nodes (16): AiMetadataDto, AiMetadataInput, aiMetadataSchema, TranscriptResponse, TranscriptsController, Body, Controller, Delete (+8 more)

### Community 59 - "auth.config.ts"
Cohesion: 0.07
Nodes (31): AuthEnv, createAuth(), db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword(), PASSWORD_MAX_LENGTH (+23 more)

### Community 60 - "views.service.spec.ts"
Cohesion: 0.10
Nodes (29): COMMENT_EDIT_WINDOW_MS, access(), build(), VIEWER, FOLDERS, build(), build(), OTHER_USER (+21 more)

### Community 61 - "access.dto.ts"
Cohesion: 0.11
Nodes (19): generateAnonId(), generateInviteToken(), generateSlug(), randomId(), SLUG_LENGTH, ClaimAccessDto, ClaimAccessInput, claimAccessSchema (+11 more)

### Community 62 - "views.service.ts"
Cohesion: 0.15
Nodes (10): userProfile, videoViews, GrantState, HeartbeatInput, NamedViewer, RETENTION_BUCKETS, Inject, Injectable (+2 more)

### Community 63 - "auth.module.ts"
Cohesion: 0.29
Nodes (9): AuthModule, Global, Module, SharingModule, Module, TranscriptsModule, Module, Module (+1 more)

### Community 64 - "auth.service.ts"
Cohesion: 0.17
Nodes (11): AuthService, Injectable, AuthGuard, USER, Injectable, OptionalAuthGuard, Injectable, RATE_LIMIT_KEY (+3 more)

### Community 65 - "proxy.guard.ts"
Cohesion: 0.18
Nodes (7): CommonModule, Global, Module, constantTimeEquals(), ProxyGuard, SECRET, Injectable

### Community 66 - "UsersService"
Cohesion: 0.10
Nodes (24): Body, Controller, CurrentUser, Delete, Get, HttpCode, Patch, Post (+16 more)

### Community 67 - "StorageGovernorService"
Cohesion: 0.21
Nodes (4): StorageGovernorService, toAdmissionException(), Inject, Injectable

### Community 68 - "VideoResponse"
Cohesion: 0.12
Nodes (14): CreateVideoDto, VideoResponse, Body, Controller, Delete, Get, HttpCode, Param (+6 more)

### Community 69 - "gemini-transcription.provider.ts"
Cohesion: 0.08
Nodes (26): TranscriptionError, TranscriptionErrorCode, TranscriptionRequest, TranscriptionResult, extractText(), GeminiResponse, GeminiTranscriptionProvider, RESPONSE_SCHEMA (+18 more)

### Community 70 - "upload.service.ts"
Cohesion: 0.24
Nodes (12): AVATAR_CONTAINERS, AvatarExtension, avatarExtensionFor(), isAvatarKeyFor(), MAX_PARTS, PART_SIZE, PART_URL_TTL_SEC, partCountFor() (+4 more)

### Community 71 - "Database"
Cohesion: 0.16
Nodes (13): CommentReactionSummary, toAuthor(), withinEditWindow(), CommentsService, Inject, Injectable, CreateCommentInput, createCommentSchema (+5 more)

### Community 72 - ".create"
Cohesion: 0.19
Nodes (10): SharingController, Body, Controller, Delete, Get, HttpCode, Param, Post (+2 more)

### Community 73 - "access-result.ts"
Cohesion: 0.13
Nodes (12): AccessLookups, AccessResult, AccessUser, ALLOW(), DENY(), DenyReason, isExpired(), resolveAccess() (+4 more)

### Community 74 - "videos.service.ts"
Cohesion: 0.10
Nodes (23): generateVideoId(), PLAYBACK_URL_TTL_RESTRICTED_SEC, videoExtensionFor(), downloadFilename(), EXTENSION_BY_MIME, stripControlChars(), CreateVideoInput, createVideoSchema (+15 more)

### Community 75 - "AppController"
Cohesion: 0.40
Nodes (3): AppController, Controller, Get

### Community 76 - "StorageProvider"
Cohesion: 0.10
Nodes (5): Inject, StorageProvider, Inject, Inject, Inject

### Community 77 - "RateLimitGuard"
Cohesion: 0.13
Nodes (8): RateLimitOptions, RateLimitGuard, ContextInput, Injectable, RateLimitResult, RateLimitService, Injectable, Window

### Community 78 - "video-access.guard.ts"
Cohesion: 0.24
Nodes (6): Auth, AUTH_BASE_PATH, AUTH_INSTANCE, REQUEST_USER_KEY, Inject, VIDEO_ACCESS_KEY

### Community 80 - ".heartbeat"
Cohesion: 0.12
Nodes (15): HeartbeatDto, AnalyticsController, Body, Controller, Get, HttpCode, Param, Post (+7 more)

### Community 81 - "RateLimitModule"
Cohesion: 0.67
Nodes (3): RateLimitModule, Global, Module

### Community 82 - "UploadService"
Cohesion: 0.22
Nodes (4): CompleteUploadInput, PartUrlsInput, Injectable, UploadService

### Community 83 - "env.schema.ts"
Cohesion: 0.18
Nodes (11): ConfigModule, Global, Module, booleanish, envSchema, FALSY, formatIssues(), base (+3 more)

### Community 84 - ".remove"
Cohesion: 0.14
Nodes (12): DeleteFolderDto, FoldersController, Body, Controller, Delete, Get, HttpCode, Param (+4 more)

### Community 85 - "AuthController"
Cohesion: 0.22
Nodes (8): All, AuthController, Controller, Inject, Post, Req, Res, UseGuards

### Community 86 - "AllExceptionsFilter"
Cohesion: 0.24
Nodes (7): Catch, AllExceptionsFilter, ErrorBody, isMachineCode(), slugify(), captureException, Injectable

### Community 87 - "transcripts.service.ts"
Cohesion: 0.14
Nodes (18): TRANSCRIPTION_PROVIDER, TranscriptionProvider, transcripts, effectiveStatus(), minutesAgo(), NOW, toTranscriptResponse(), TranscriptRow (+10 more)

### Community 88 - "DatabaseModule"
Cohesion: 0.33
Nodes (4): DatabaseModule, Global, Inject, Module

### Community 89 - "watch.service.ts"
Cohesion: 0.22
Nodes (7): RFC-5987, RFC-6266, PLAYBACK_URL_TTL_SEC, BucketUsage, CompletedPart, ObjectHead, StoredObject

### Community 90 - "WatchService"
Cohesion: 0.21
Nodes (7): CommentAuthor, AccessRole, initialsOf(), toWatchResponse(), WatchResponse, Injectable, WatchService

### Community 91 - "StorageSweeperJob"
Cohesion: 0.24
Nodes (4): Cron, StorageSweeperJob, Inject, Injectable

### Community 92 - "SystemController"
Cohesion: 0.22
Nodes (7): SystemController, Body, Controller, Get, HttpCode, Post, UseGuards

### Community 101 - "package.json"
Cohesion: 0.22
Nodes (8): author, description, engines, node, license, name, private, version

### Community 102 - "health.controller.spec.ts"
Cohesion: 0.29
Nodes (6): test, LivenessReport, build(), DEGRADED, OK, HealthReport

### Community 103 - "HealthController"
Cohesion: 0.32
Nodes (5): HealthController, Controller, Get, HttpCode, Res

### Community 104 - ".constructor"
Cohesion: 0.29
Nodes (4): StorageReconcileJob, Cron, Inject, Injectable

### Community 105 - "complete-onboarding.dto.ts"
Cohesion: 0.29
Nodes (6): CompleteOnboardingDto, CompleteOnboardingInput, completeOnboardingSchema, UpdatePreferencesDto, UpdatePreferencesInput, updatePreferencesSchema

### Community 106 - "HealthService"
Cohesion: 0.40
Nodes (3): HealthService, Inject, Injectable

## Knowledge Gaps
- **252 isolated node(s):** `Stack`, `Authentication`, `Recording → uploaded, route by route`, `The storage governor`, ``VideoAccessGuard` — the one place access is decided` (+247 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **44 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `scripts` connect `scripts` to `package.json`, `health.controller.spec.ts`?**
  _High betweenness centrality (0.161) - this node is a cross-community bridge._
- **Why does `test` connect `health.controller.spec.ts` to `scripts`?**
  _High betweenness centrality (0.160) - this node is a cross-community bridge._
- **What connects `Stack`, `Authentication`, `Recording → uploaded, route by route` to the rest of the system?**
  _252 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.08333333333333333 - nodes in this community are weakly interconnected._
- **Should `index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14623655913978495 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.05714285714285714 - nodes in this community are weakly interconnected._
- **Should `scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._