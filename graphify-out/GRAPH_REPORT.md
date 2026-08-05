# Graph Report - noom-backend  (2026-08-06)

## Corpus Check
- 199 files · ~136,410 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1276 nodes · 3121 edges · 103 communities (58 shown, 45 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 5 edges (avg confidence: 0.74)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c40617dc`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.module.ts
- video-access.service.ts
- users.service.ts
- S3StorageProvider
- views.service.ts
- dependencies
- scripts
- auth.guard.spec.ts
- compilerOptions
- bootstrap.ts
- folders.service.ts
- exclude
- videos.service.ts
- devDependencies
- nest-cli.json
- .partUrls
- StorageProvider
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
- TranscriptResponse
- auth.config.ts
- views.service.spec.ts
- access.dto.ts
- VideosService
- auth.module.ts
- CurrentUser
- Env
- UsersService
- StorageGovernorService
- VideosController
- gemini-transcription.provider.ts
- upload.service.ts
- SessionUser
- .create
- access-result.ts
- VideoRow
- AppController
- Database
- RateLimitService
- video-access.guard.ts
- CommentsModule
- storage-governor.service.ts
- RateLimitModule
- .requireOwned
- env.schema.ts
- system.module.ts
- .handleWrite
- AllExceptionsFilter
- transcripts.service.ts
- DatabaseModule
- transcript.schema.ts
- transcript.response.ts
- .list
- .remove
- Cron
- Body
- Controller
- Get
- HttpCode
- Patch
- Post
- UseGuards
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

## Communities (103 total, 45 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.19
Nodes (14): AiModule, Module, GovernorModule, Module, HealthModule, Module, JobsModule, Module (+6 more)

### Community 1 - "video-access.service.ts"
Cohesion: 0.24
Nodes (10): generateAnonId(), generateInviteToken(), generateSlug(), generateVideoId(), randomId(), SLUG_LENGTH, videoAccess, CreateAccessInput (+2 more)

### Community 2 - "users.service.ts"
Cohesion: 0.16
Nodes (13): AVATAR, CompleteOnboardingDto, CompleteOnboardingInput, completeOnboardingSchema, UpdatePreferencesDto, UpdatePreferencesInput, updatePreferencesSchema, ensureUserProfile() (+5 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.08
Nodes (14): RFC-5987, RFC-6266, contentDisposition(), isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, RFC-5987 (+6 more)

### Community 4 - "views.service.ts"
Cohesion: 0.07
Nodes (35): APP_STATE_ID, appState, uploadReservations, account, session, authTables, user, verification (+27 more)

### Community 5 - "dependencies"
Cohesion: 0.05
Nodes (43): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, helmet, @nestjs/common, @nestjs/config, @nestjs/core (+35 more)

### Community 6 - "scripts"
Cohesion: 0.06
Nodes (33): scripts, build, db:generate, db:migrate, db:push, db:studio, format, lint (+25 more)

### Community 7 - "auth.guard.spec.ts"
Cohesion: 0.11
Nodes (10): Auth, AuthController, Controller, Inject, AuthService, Inject, Injectable, USER (+2 more)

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

### Community 12 - "videos.service.ts"
Cohesion: 0.14
Nodes (14): COMMENT_REACTIONS, QUOTAS, RECORDING, FOLDERS, PLAYBACK_URL_TTL_RESTRICTED_SEC, SetUploadsDto, setUploadsSchema, StorageStatusResponse (+6 more)

### Community 13 - "devDependencies"
Cohesion: 0.22
Nodes (9): eslint, eslint-plugin-prettier, globals, devDependencies, eslint, eslint-plugin-prettier, globals, typescript-eslint (+1 more)

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - ".partUrls"
Cohesion: 0.23
Nodes (11): CompleteUploadDto, PartUrlsDto, Body, Controller, HttpCode, Param, Post, UseGuards (+3 more)

### Community 16 - "StorageProvider"
Cohesion: 0.10
Nodes (11): DRIZZLE, PG_POOL, DependencyStatus, rebuildUserCountersSql, STORAGE_PROVIDER, StorageProvider, StoredObject, PROFILE_ROW (+3 more)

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

### Community 58 - "TranscriptResponse"
Cohesion: 0.19
Nodes (10): TranscriptResponse, TranscriptsController, Body, Controller, Get, HttpCode, Param, Post (+2 more)

### Community 59 - "auth.config.ts"
Cohesion: 0.08
Nodes (30): AuthEnv, createAuth(), db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword(), PASSWORD_MAX_LENGTH (+22 more)

### Community 60 - "views.service.spec.ts"
Cohesion: 0.09
Nodes (29): COMMENT_EDIT_WINDOW_MS, access(), build(), VIEWER, build(), build(), OTHER_USER, access() (+21 more)

### Community 61 - "access.dto.ts"
Cohesion: 0.08
Nodes (22): ClaimAccessDto, ClaimAccessInput, claimAccessSchema, createAccessSchema, VideoPasswordDto, VideoPasswordInput, videoPasswordSchema, Body (+14 more)

### Community 62 - "VideosService"
Cohesion: 0.22
Nodes (7): Inject, toVideoResponse(), VideoResponse, Post, Injectable, VideosService, Inject

### Community 63 - "auth.module.ts"
Cohesion: 0.29
Nodes (9): AuthModule, Global, Module, SharingModule, Module, TranscriptsModule, Module, Module (+1 more)

### Community 64 - "CurrentUser"
Cohesion: 0.21
Nodes (13): AUTH_BASE_PATH, AUTH_INSTANCE, REQUEST_USER_KEY, CurrentUser, AuthGuard, Injectable, RATE_LIMIT_KEY, RateLimit() (+5 more)

### Community 65 - "Env"
Cohesion: 0.18
Nodes (8): CommonModule, Global, Module, constantTimeEquals(), ProxyGuard, SECRET, Injectable, Env

### Community 66 - "UsersService"
Cohesion: 0.10
Nodes (24): Body, Controller, CurrentUser, Delete, Get, HttpCode, Patch, Post (+16 more)

### Community 67 - "StorageGovernorService"
Cohesion: 0.06
Nodes (20): Cron, StorageGovernorService, toAdmissionException(), Inject, Injectable, StorageReconcileJob, Cron, Inject (+12 more)

### Community 68 - "VideosController"
Cohesion: 0.13
Nodes (13): ListVideosDto, UpdateVideoDto, Body, Controller, Delete, Get, HttpCode, Param (+5 more)

### Community 69 - "gemini-transcription.provider.ts"
Cohesion: 0.12
Nodes (15): TranscriptionError, TranscriptionErrorCode, TranscriptionProvider, TranscriptionRequest, TranscriptionResult, extractText(), GeminiResponse, GeminiTranscriptionProvider (+7 more)

### Community 70 - "upload.service.ts"
Cohesion: 0.18
Nodes (15): AVATAR_CONTAINERS, AvatarExtension, avatarExtensionFor(), isAvatarKeyFor(), MAX_PARTS, PART_SIZE, partCountFor(), partSizeFor() (+7 more)

### Community 71 - "SessionUser"
Cohesion: 0.11
Nodes (28): SessionUser, CommentAuthor, CommentReactionSummary, CommentResponse, toAuthor(), withinEditWindow(), CommentsController, Body (+20 more)

### Community 72 - ".create"
Cohesion: 0.16
Nodes (11): CreateAccessDto, SharingController, Body, Controller, Delete, Get, HttpCode, Param (+3 more)

### Community 73 - "access-result.ts"
Cohesion: 0.16
Nodes (11): AccessLookups, AccessResult, AccessUser, ALLOW(), DENY(), DenyReason, isExpired(), resolveAccess() (+3 more)

### Community 74 - "VideoRow"
Cohesion: 0.20
Nodes (9): listVideosSchema, VIDEO_SORTS, VideoSort, decodeCursor(), DecodedCursor, encodeCursor(), SORT_SPECS, SortSpec (+1 more)

### Community 75 - "AppController"
Cohesion: 0.40
Nodes (3): AppController, Controller, Get

### Community 76 - "Database"
Cohesion: 0.15
Nodes (7): Database, denialFor(), Inject, TranscriptsService, Inject, Injectable, Inject

### Community 77 - "RateLimitService"
Cohesion: 0.20
Nodes (4): RateLimitResult, RateLimitService, Injectable, Window

### Community 78 - "video-access.guard.ts"
Cohesion: 0.16
Nodes (10): CreateCommentDto, createCommentSchema, UpdateCommentDto, updateCommentSchema, AccessRole, Injectable, VIDEO_ACCESS_KEY, VideoAccessGuard (+2 more)

### Community 80 - "storage-governor.service.ts"
Cohesion: 0.19
Nodes (8): AdmissionOutcome, AdmissionRequest, decideAdmission(), isOverTripRatio(), isOverWarnRatio(), LedgerSnapshot, InsufficientStorageException, LedgerState

### Community 81 - "RateLimitModule"
Cohesion: 0.67
Nodes (3): RateLimitModule, Global, Module

### Community 82 - ".requireOwned"
Cohesion: 0.18
Nodes (4): CompleteUploadInput, Inject, Injectable, UploadService

### Community 83 - "env.schema.ts"
Cohesion: 0.18
Nodes (11): ConfigModule, Global, Module, booleanish, envSchema, FALSY, formatIssues(), base (+3 more)

### Community 84 - "system.module.ts"
Cohesion: 0.29
Nodes (4): AdminGuard, Injectable, SystemModule, Module

### Community 85 - ".handleWrite"
Cohesion: 0.33
Nodes (5): All, Post, Req, Res, UseGuards

### Community 86 - "AllExceptionsFilter"
Cohesion: 0.24
Nodes (7): Catch, AllExceptionsFilter, ErrorBody, isMachineCode(), slugify(), captureException, Injectable

### Community 87 - "transcripts.service.ts"
Cohesion: 0.21
Nodes (10): TRANSCRIPTION_PROVIDER, AiMetadataDto, AiMetadataInput, aiMetadataSchema, AUDIO_MIME_TYPES, MAX_AUDIO_BYTES, MAX_CONCURRENT_TRANSCRIPTIONS, normaliseMime() (+2 more)

### Community 88 - "DatabaseModule"
Cohesion: 0.33
Nodes (4): DatabaseModule, Global, Inject, Module

### Community 89 - "transcript.schema.ts"
Cohesion: 0.20
Nodes (12): chapter, clamp(), flatten(), MAX_CHAPTERS, MAX_SEGMENTS, MAX_SUMMARY_LENGTH, MAX_TITLE_LENGTH, MAX_TRANSCRIPT_TEXT_BYTES (+4 more)

### Community 90 - "transcript.response.ts"
Cohesion: 0.27
Nodes (9): transcripts, effectiveStatus(), minutesAgo(), NOW, toTranscriptResponse(), TranscriptRow, TranscriptStatus, VideoRow (+1 more)

## Knowledge Gaps
- **251 isolated node(s):** `captureException`, `LedgerState`, `RFC-6266`, `RFC-5987`, `VideoExtension` (+246 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **45 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `scripts` connect `scripts` to `dependencies`?**
  _High betweenness centrality (0.153) - this node is a cross-community bridge._
- **What connects `captureException`, `LedgerState`, `RFC-6266` to the rest of the system?**
  _251 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.08275862068965517 - nodes in this community are weakly interconnected._
- **Should `views.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06533575317604355 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.045454545454545456 - nodes in this community are weakly interconnected._
- **Should `scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.05975609756097561 - nodes in this community are weakly interconnected._
- **Should `auth.guard.spec.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11428571428571428 - nodes in this community are weakly interconnected._