# Graph Report - noom-backend  (2026-09-21)

## Corpus Check
- 196 files · ~119,101 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1128 nodes · 2709 edges · 105 communities (59 shown, 46 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 7 edges (avg confidence: 0.76)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0cf3ab57`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- CurrentUser
- transcripts.service.spec.ts
- VideoAccessContext
- S3StorageProvider
- MaintenanceService
- dependencies
- scripts
- auth.config.ts
- compilerOptions
- @commitlint/config-conventional
- videos.service.ts
- exclude
- upload.service.ts
- Get
- nest-cli.json
- watch.controller.ts
- storage-governor.service.ts
- post-commit
- setup-bucket.ts
- Noom API
- post-checkout
- .applyMetadata
- dotenv
- drizzle-kit
- system.controller.ts
- CLAUDE.md
- viewer-identity.ts
- @types/node
- devDependencies
- SessionUser
- branch-name.sh
- pre-commit
- lint-staged
- @nestjs/cli
- @nestjs/schematics
- @nestjs/testing
- prettier
- gemini-transcription.provider.ts
- supertest
- @swc/core
- videos.ts
- fixtures.ts
- ts-node
- AuthController
- @types/express
- env.schema.ts
- app.module.ts
- @types/supertest
- typescript
- unplugin-swc
- vitest
- @vitest/coverage-v8
- eslint-config-prettier
- tsconfig.scripts.json
- video-access.guard.ts
- logging.interceptor.ts
- SystemController
- package.json
- app.e2e-spec.ts
- views.service.spec.ts
- .partUrls
- profile.dto.ts
- auth.service.ts
- TranscriptsService
- bootstrap.ts
- transcript.schema.ts
- VideosService
- @aws-sdk/s3-request-presigner
- @commitlint/cli
- drizzle-orm
- helmet
- @nestjs/core
- StorageProvider
- users.service.ts
- transcript.response.spec.ts
- nestjs-zod
- .heartbeat
- GeminiTranscriptionProvider
- reflect-metadata
- @sentry/nestjs
- @upstash/redis
- zod
- error-reporter.ts
- auth.constants.ts
- complete-onboarding.dto.ts
- upload.dto.ts
- update-video.dto.ts
- @aws-sdk/client-s3
- Database
- eslint-plugin-prettier
- globals
- typescript-eslint
- express
- @nestjs/config
- @nestjs/schedule
- @types/pg
- @node-rs/argon2
- resend
- rxjs
- Controller
- Inject

## God Nodes (most connected - your core abstractions)
1. `Database` - 74 edges
2. `SessionUser` - 70 edges
3. `StorageGovernorService` - 34 edges
4. `VideosService` - 34 edges
5. `StorageProvider` - 33 edges
6. `CurrentUser` - 29 edges
7. `Env` - 25 edges
8. `ErrorReporter` - 23 edges
9. `RateLimit()` - 23 edges
10. `VideoAccessContext` - 22 edges

## Surprising Connections (you probably didn't know these)
- `fakeDatabase` --references--> `Database`  [EXTRACTED]
  test/fake-db.ts → src/db/database.module.ts
- `access()` --calls--> `videoRow()`  [EXTRACTED]
  src/sharing/watch.service.spec.ts → test/fixtures.ts
- `build()` --calls--> `videoRow()`  [EXTRACTED]
  src/transcripts/transcripts.service.spec.ts → test/fixtures.ts
- `generatingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/transcripts/transcripts.service.spec.ts → test/fixtures.ts
- `uploadingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/upload/upload.service.spec.ts → test/fixtures.ts

## Import Cycles
- None detected.

## Communities (105 total, 46 thin omitted)

### Community 0 - "CurrentUser"
Cohesion: 0.15
Nodes (17): Put, CurrentUser, RateLimit(), AvatarUploadUrlDto, MeController, Body, Controller, Delete (+9 more)

### Community 1 - "transcripts.service.spec.ts"
Cohesion: 0.15
Nodes (14): AUDIO, build(), RESULT, build(), build(), BUILDER_METHODS, BuilderCalls, BuilderMethod (+6 more)

### Community 2 - "VideoAccessContext"
Cohesion: 0.21
Nodes (10): VideoAccess, VIDEO_ACCESS_KEY, VideoAccessContext, Controller, Get, UseGuards, WatchController, WatchResponse (+2 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.08
Nodes (14): contentDisposition(), isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, RFC-5987, RFC-6266, RFC-5987 (+6 more)

### Community 4 - "MaintenanceService"
Cohesion: 0.10
Nodes (19): Controller, Get, Header, Inject, MAINTENANCE_EXEMPT_PATHS, MAINTENANCE_MESSAGE, MAINTENANCE_REDIS, MaintenanceController (+11 more)

### Community 5 - "dependencies"
Cohesion: 0.22
Nodes (9): better-auth, @nestjs/common, @nestjs/platform-express, dependencies, better-auth, @nestjs/common, @nestjs/platform-express, pg (+1 more)

### Community 6 - "scripts"
Cohesion: 0.06
Nodes (33): scripts, build, db:generate, db:migrate, db:push, db:studio, format, lint (+25 more)

### Community 7 - "auth.config.ts"
Cohesion: 0.07
Nodes (34): authEmailRequestBudget(), AuthEnv, createAuth(), EMAIL_OTP_POLICY, isRecord(), createAuth(), db, emailSender (+26 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 10 - "videos.service.ts"
Cohesion: 0.18
Nodes (14): transcripts, videos, initialsOf(), toWatchResponse(), PLAYBACK_URL_TTL_SEC, effectiveStatus(), TranscriptRow, TranscriptStatus (+6 more)

### Community 11 - "exclude"
Cohesion: 0.20
Nodes (9): dist, node_modules, **/*.spec.ts, src/**/*, test, exclude, extends, include (+1 more)

### Community 12 - "upload.service.ts"
Cohesion: 0.16
Nodes (18): QUOTAS, RECORDING, AVATAR_CONTAINERS, AvatarExtension, avatarExtensionFor(), isAvatarKeyFor(), MAX_PARTS, PART_SIZE (+10 more)

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - "watch.controller.ts"
Cohesion: 0.18
Nodes (5): AuthService, Injectable, USER, OptionalAuthGuard, Injectable

### Community 16 - "storage-governor.service.ts"
Cohesion: 0.15
Nodes (11): APP_STATE_ID, appState, uploadReservations, AdmissionOutcome, AdmissionRequest, decideAdmission(), isOverWarnRatio(), LedgerSnapshot (+3 more)

### Community 17 - "post-commit"
Cohesion: 0.40
Nodes (4): post-commit script, GRAPHIFY_CHANGED, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 18 - "setup-bucket.ts"
Cohesion: 0.52
Nodes (6): buildCorsRules(), clearNativeCorsRules(), isNativeCorsConflict(), LIFECYCLE_RULES, main(), required()

### Community 19 - "Noom API"
Cohesion: 0.15
Nodes (12): Authentication email, Database migrations, Error reporting, Local development, Main API surfaces, Noom API, Operational notes, Product defaults (+4 more)

### Community 20 - "post-checkout"
Cohesion: 0.50
Nodes (3): post-checkout script, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 21 - ".applyMetadata"
Cohesion: 0.14
Nodes (12): AiMetadataDto, AiMetadataInput, aiMetadataSchema, TranscriptsController, Body, Controller, Get, HttpCode (+4 more)

### Community 24 - "system.controller.ts"
Cohesion: 0.25
Nodes (5): AdminGuard, Injectable, SetUploadsDto, setUploadsSchema, StorageStatusResponse

### Community 26 - "viewer-identity.ts"
Cohesion: 0.14
Nodes (18): getClientIp(), header(), ANON_ID_COOKIE, cookieOptions(), parseCookies(), readCookie(), setCookie(), generateAnonId() (+10 more)

### Community 28 - "devDependencies"
Cohesion: 0.29
Nodes (7): eslint, @eslint/js, husky, devDependencies, eslint, @eslint/js, husky

### Community 29 - "SessionUser"
Cohesion: 0.39
Nodes (4): SessionUser, loadUserProfile(), Injectable, UsersService

### Community 37 - "gemini-transcription.provider.ts"
Cohesion: 0.16
Nodes (12): TranscriptionError, TranscriptionErrorCode, TranscriptionRequest, TranscriptionResult, GeminiResponse, RESPONSE_SCHEMA, MODEL_JSON, REQUEST (+4 more)

### Community 40 - "videos.ts"
Cohesion: 0.21
Nodes (9): account, session, authTables, user, verification, transcriptStatus, videoStatus, visibility (+1 more)

### Community 41 - "fixtures.ts"
Cohesion: 0.27
Nodes (8): access(), generatingRow(), uploadingRow(), access(), profileRow(), TEST_USER, TEST_VIDEO_ID, videoRow()

### Community 43 - "AuthController"
Cohesion: 0.22
Nodes (8): All, AuthController, Controller, Inject, Post, Req, Res, UseGuards

### Community 45 - "env.schema.ts"
Cohesion: 0.18
Nodes (10): booleanish, Env, envSchema, FALSY, formatIssues(), base, prodExtras, TRUTHY (+2 more)

### Community 46 - "app.module.ts"
Cohesion: 0.05
Nodes (47): AiModule, Module, AppController, Controller, Get, AuthModule, Global, Module (+39 more)

### Community 57 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): scripts/**/*.ts, compilerOptions, module, moduleResolution, extends, include, ./tsconfig.json

### Community 58 - "video-access.guard.ts"
Cohesion: 0.29
Nodes (5): REQUEST_USER_KEY, resolveAccess(), notFound(), Injectable, VideoAccessGuard

### Community 59 - "logging.interceptor.ts"
Cohesion: 0.31
Nodes (7): LoggingInterceptor, statusOf(), Injectable, getRequestId(), REQUEST_ID_HEADER, requestIdMiddleware(), run()

### Community 60 - "SystemController"
Cohesion: 0.22
Nodes (7): SystemController, Body, Controller, Get, HttpCode, Post, UseGuards

### Community 61 - "package.json"
Cohesion: 0.22
Nodes (8): author, description, engines, node, license, name, private, version

### Community 62 - "app.e2e-spec.ts"
Cohesion: 0.25
Nodes (7): AppModule, Module, PG_POOL, PROFILE_ROW, SESSION_USER, E2E_PROXY_SECRET, TEST_ENV

### Community 63 - "views.service.spec.ts"
Cohesion: 0.25
Nodes (5): AccessResult, AccessRole, AccessUser, RETENTION_BUCKETS, VIEWER

### Community 64 - ".partUrls"
Cohesion: 0.29
Nodes (9): Body, Controller, HttpCode, Param, Post, UseGuards, UploadController, PartUrl (+1 more)

### Community 65 - "profile.dto.ts"
Cohesion: 0.22
Nodes (8): AvatarUploadUrlInput, avatarUploadUrlSchema, CommitAvatarDto, CommitAvatarInput, commitAvatarSchema, UpdateProfileDto, UpdateProfileInput, updateProfileSchema

### Community 66 - "auth.service.ts"
Cohesion: 0.22
Nodes (8): AuthGuard, Injectable, RATE_LIMIT_KEY, RateLimitOptions, RateLimitScope, RateLimitGuard, ContextInput, Injectable

### Community 67 - "TranscriptsService"
Cohesion: 0.29
Nodes (4): toTranscriptResponse(), normaliseMime(), TranscriptsService, Injectable

### Community 68 - "bootstrap.ts"
Cohesion: 0.46
Nodes (5): configureApp(), createExpressApp(), installBodyParsers(), isTranscriptAudioUpload(), bootstrap()

### Community 69 - "transcript.schema.ts"
Cohesion: 0.20
Nodes (12): chapter, clamp(), flatten(), MAX_CHAPTERS, MAX_SEGMENTS, MAX_SUMMARY_LENGTH, MAX_TITLE_LENGTH, MAX_TRANSCRIPT_TEXT_BYTES (+4 more)

### Community 70 - "VideosService"
Cohesion: 0.06
Nodes (31): Query, CompleteUploadInput, PartUrlsInput, Injectable, UploadService, downloadFilename(), EXTENSION_BY_MIME, stripControlChars() (+23 more)

### Community 76 - "StorageProvider"
Cohesion: 0.13
Nodes (6): DRIZZLE, DependencyStatus, rebuildUserCountersSql, Inject, STORAGE_PROVIDER, StorageProvider

### Community 77 - "users.service.ts"
Cohesion: 0.23
Nodes (7): TRANSCRIPTION_PROVIDER, TranscriptionProvider, AVATAR, userProfile, findUserProfile(), UserProfileRow, user

### Community 78 - "transcript.response.spec.ts"
Cohesion: 0.32
Nodes (6): minutesAgo(), NOW, AUDIO_MIME_TYPES, MAX_AUDIO_BYTES, MAX_CONCURRENT_TRANSCRIPTIONS, TRANSCRIPT_STALE_MS

### Community 80 - ".heartbeat"
Cohesion: 0.11
Nodes (17): HeartbeatDto, AnalyticsController, Body, Controller, Get, HttpCode, Param, Post (+9 more)

### Community 81 - "GeminiTranscriptionProvider"
Cohesion: 0.33
Nodes (3): extractText(), GeminiTranscriptionProvider, Injectable

### Community 86 - "error-reporter.ts"
Cohesion: 0.06
Nodes (34): Catch, AllExceptionsFilter, ErrorBody, EXPECTED_OPERATIONAL_ERRORS, isMachineCode(), pathOf(), routeOf(), slugify() (+26 more)

### Community 87 - "auth.constants.ts"
Cohesion: 0.38
Nodes (4): Auth, AUTH_BASE_PATH, AUTH_INSTANCE, Inject

### Community 88 - "complete-onboarding.dto.ts"
Cohesion: 0.29
Nodes (6): CompleteOnboardingDto, CompleteOnboardingInput, completeOnboardingSchema, UpdatePreferencesDto, UpdatePreferencesInput, updatePreferencesSchema

### Community 89 - "upload.dto.ts"
Cohesion: 0.40
Nodes (4): CompleteUploadDto, completeUploadSchema, PartUrlsDto, partUrlsSchema

### Community 90 - "update-video.dto.ts"
Cohesion: 0.50
Nodes (3): UpdateVideoDto, UpdateVideoInput, updateVideoSchema

### Community 92 - "Database"
Cohesion: 0.11
Nodes (16): ErrorReporter, Injectable, Database, isOverTripRatio(), StorageGovernorService, Inject, Injectable, StorageReconcileJob (+8 more)

## Knowledge Gaps
- **216 isolated node(s):** `Stack`, `Request architecture`, `Main API surfaces`, `Product defaults`, `Error reporting` (+211 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **46 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `scripts` connect `scripts` to `package.json`?**
  _High betweenness centrality (0.180) - this node is a cross-community bridge._
- **What connects `Stack`, `Request architecture`, `Main API surfaces` to the rest of the system?**
  _216 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `CurrentUser` be split into smaller, more focused modules?**
  _Cohesion score 0.14814814814814814 - nodes in this community are weakly interconnected._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.07575757575757576 - nodes in this community are weakly interconnected._
- **Should `MaintenanceService` be split into smaller, more focused modules?**
  _Cohesion score 0.09672830725462304 - nodes in this community are weakly interconnected._
- **Should `scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.05975609756097561 - nodes in this community are weakly interconnected._
- **Should `auth.config.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07138535995160314 - nodes in this community are weakly interconnected._