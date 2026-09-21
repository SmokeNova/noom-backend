# Graph Report - noom-backend  (2026-09-21)

## Corpus Check
- 189 files · ~117,572 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1085 nodes · 2629 edges · 87 communities (59 shown, 28 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 7 edges (avg confidence: 0.76)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a0b23c11`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- MeController
- auth.service.ts
- VideoAccessContext
- S3StorageProvider
- UsersService
- dependencies
- scripts
- auth.config.ts
- compilerOptions
- @commitlint/config-conventional
- ErrorReporter
- exclude
- upload.service.ts
- DatabaseModule
- nest-cli.json
- .handleWrite
- storage-governor.service.ts
- post-commit
- setup-bucket.ts
- Noom API
- post-checkout
- transcripts.module.ts
- dotenv
- drizzle-kit
- system.controller.ts
- CLAUDE.md
- viewer-identity.ts
- @types/node
- devDependencies
- fixtures.ts
- branch-name.sh
- pre-commit
- lint-staged
- @nestjs/cli
- @nestjs/schematics
- @nestjs/testing
- prettier
- transcripts.service.spec.ts
- supertest
- @swc/core
- videos.service.ts
- proxy.guard.ts
- ts-node
- .capture
- @types/express
- env.schema.ts
- auth.module.ts
- @types/supertest
- typescript
- unplugin-swc
- vitest
- @vitest/coverage-v8
- eslint-config-prettier
- tsconfig.scripts.json
- views.service.ts
- request-id.middleware.ts
- video-access.guard.ts
- app.e2e-spec.ts
- users.service.ts
- AppController
- CurrentUser
- app.module.ts
- RateLimit
- Env
- views.service.spec.ts
- gemini-transcription.provider.ts
- VideosService
- bootstrap.ts
- ViewsModule
- AuthController
- RateLimitModule
- TranscriptionProvider
- StorageProvider
- users.service.spec.ts
- complete-onboarding.dto.ts
- eslint
- SessionUser
- all-exceptions.filter.ts
- Database
- eslint-plugin-prettier
- globals
- typescript-eslint
- @types/pg

## God Nodes (most connected - your core abstractions)
1. `Database` - 74 edges
2. `SessionUser` - 70 edges
3. `StorageGovernorService` - 34 edges
4. `VideosService` - 34 edges
5. `StorageProvider` - 33 edges
6. `CurrentUser` - 29 edges
7. `ErrorReporter` - 24 edges
8. `RateLimit()` - 23 edges
9. `VideoAccessContext` - 22 edges
10. `VideoRow` - 22 edges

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

## Communities (87 total, 28 thin omitted)

### Community 0 - "MeController"
Cohesion: 0.13
Nodes (16): Put, CompleteOnboardingDto, UpdatePreferencesDto, AvatarUploadUrlDto, CommitAvatarDto, UpdateProfileDto, MeController, Body (+8 more)

### Community 1 - "auth.service.ts"
Cohesion: 0.18
Nodes (8): AUTH_BASE_PATH, AUTH_INSTANCE, REQUEST_USER_KEY, AuthService, Injectable, USER, OptionalAuthGuard, Injectable

### Community 2 - "VideoAccessContext"
Cohesion: 0.08
Nodes (25): VideoAccess, VideoAccessContext, Controller, Get, UseGuards, WatchController, WatchResponse, Inject (+17 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.08
Nodes (14): contentDisposition(), isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, RFC-5987, RFC-6266, RFC-5987 (+6 more)

### Community 4 - "UsersService"
Cohesion: 0.24
Nodes (6): ensureUserProfile(), findUserProfile(), loadUserProfile(), UserProfileRow, Injectable, UsersService

### Community 5 - "dependencies"
Cohesion: 0.04
Nodes (47): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, express, helmet, @nestjs/common, @nestjs/config (+39 more)

### Community 6 - "scripts"
Cohesion: 0.06
Nodes (33): scripts, build, db:generate, db:migrate, db:push, db:studio, format, lint (+25 more)

### Community 7 - "auth.config.ts"
Cohesion: 0.07
Nodes (33): authEmailRequestBudget(), AuthEnv, createAuth(), EMAIL_OTP_POLICY, isRecord(), createAuth(), db, emailSender (+25 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 10 - "ErrorReporter"
Cohesion: 0.17
Nodes (12): captureContext(), clean(), ErrorContext, ErrorLevel, ErrorReporter, isAbort(), label(), reportedObjects (+4 more)

### Community 11 - "exclude"
Cohesion: 0.20
Nodes (9): dist, node_modules, **/*.spec.ts, src/**/*, test, exclude, extends, include (+1 more)

### Community 12 - "upload.service.ts"
Cohesion: 0.18
Nodes (16): AVATAR_CONTAINERS, AvatarExtension, avatarExtensionFor(), isAvatarKeyFor(), MAX_PARTS, PART_SIZE, PART_URL_TTL_SEC, partCountFor() (+8 more)

### Community 13 - "DatabaseModule"
Cohesion: 0.33
Nodes (4): DatabaseModule, Global, Inject, Module

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - ".handleWrite"
Cohesion: 0.33
Nodes (5): All, Post, Req, Res, UseGuards

### Community 16 - "storage-governor.service.ts"
Cohesion: 0.18
Nodes (10): APP_STATE_ID, appState, uploadReservations, AdmissionOutcome, AdmissionRequest, decideAdmission(), isOverWarnRatio(), LedgerSnapshot (+2 more)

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

### Community 21 - "transcripts.module.ts"
Cohesion: 0.28
Nodes (6): AiModule, Module, TranscriptsModule, Module, Module, UsersModule

### Community 24 - "system.controller.ts"
Cohesion: 0.12
Nodes (12): AdminGuard, Injectable, SetUploadsDto, setUploadsSchema, StorageStatusResponse, SystemController, Body, Controller (+4 more)

### Community 26 - "viewer-identity.ts"
Cohesion: 0.14
Nodes (18): getClientIp(), header(), ANON_ID_COOKIE, cookieOptions(), parseCookies(), readCookie(), setCookie(), generateAnonId() (+10 more)

### Community 28 - "devDependencies"
Cohesion: 0.29
Nodes (7): @commitlint/cli, @eslint/js, husky, devDependencies, @commitlint/cli, @eslint/js, husky

### Community 29 - "fixtures.ts"
Cohesion: 0.27
Nodes (8): access(), generatingRow(), uploadingRow(), access(), profileRow(), TEST_USER, TEST_VIDEO_ID, videoRow()

### Community 37 - "transcripts.service.spec.ts"
Cohesion: 0.21
Nodes (9): minutesAgo(), NOW, AUDIO_MIME_TYPES, MAX_AUDIO_BYTES, MAX_CONCURRENT_TRANSCRIPTIONS, TRANSCRIPT_STALE_MS, normaliseMime(), AUDIO (+1 more)

### Community 40 - "videos.service.ts"
Cohesion: 0.27
Nodes (10): transcripts, videos, effectiveStatus(), toTranscriptResponse(), TranscriptRow, TranscriptStatus, VideoRow, UpdateVideoInput (+2 more)

### Community 41 - "proxy.guard.ts"
Cohesion: 0.18
Nodes (7): CommonModule, Global, Module, constantTimeEquals(), ProxyGuard, SECRET, Injectable

### Community 43 - ".capture"
Cohesion: 0.30
Nodes (4): StorageSweeperJob, Cron, Inject, Injectable

### Community 45 - "env.schema.ts"
Cohesion: 0.18
Nodes (11): ConfigModule, Global, Module, booleanish, envSchema, FALSY, formatIssues(), base (+3 more)

### Community 46 - "auth.module.ts"
Cohesion: 0.28
Nodes (9): AuthModule, Global, Module, GovernorModule, Module, SharingModule, Module, Module (+1 more)

### Community 57 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): scripts/**/*.ts, compilerOptions, module, moduleResolution, extends, include, ./tsconfig.json

### Community 58 - "views.service.ts"
Cohesion: 0.24
Nodes (8): userProfile, initialsOf(), toWatchResponse(), PLAYBACK_URL_TTL_SEC, HeartbeatInput, heartbeatSchema, NamedViewer, VIEW_DEDUPE_WINDOW_MS

### Community 59 - "request-id.middleware.ts"
Cohesion: 0.29
Nodes (7): LoggingInterceptor, statusOf(), Injectable, getRequestId(), REQUEST_ID_HEADER, requestIdMiddleware(), run()

### Community 60 - "video-access.guard.ts"
Cohesion: 0.29
Nodes (5): resolveAccess(), notFound(), Injectable, VIDEO_ACCESS_KEY, VideoAccessGuard

### Community 61 - "app.e2e-spec.ts"
Cohesion: 0.25
Nodes (7): AppModule, Module, PG_POOL, PROFILE_ROW, SESSION_USER, E2E_PROXY_SECRET, TEST_ENV

### Community 62 - "users.service.ts"
Cohesion: 0.19
Nodes (12): TRANSCRIPTION_PROVIDER, AVATAR, QUOTAS, RECORDING, AvatarUploadUrlInput, avatarUploadUrlSchema, CommitAvatarInput, commitAvatarSchema (+4 more)

### Community 63 - "AppController"
Cohesion: 0.40
Nodes (3): AppController, Controller, Get

### Community 64 - "CurrentUser"
Cohesion: 0.20
Nodes (14): CurrentUser, AuthGuard, Injectable, CompleteUploadDto, PartUrlsDto, Body, Controller, HttpCode (+6 more)

### Community 65 - "app.module.ts"
Cohesion: 0.22
Nodes (10): HealthModule, Module, JobsModule, Module, StorageModule, Module, SystemModule, Module (+2 more)

### Community 66 - "RateLimit"
Cohesion: 0.15
Nodes (12): RATE_LIMIT_KEY, RateLimit(), RateLimitOptions, RateLimitScope, RateLimitGuard, ContextInput, Injectable, CreateVideoDto (+4 more)

### Community 67 - "Env"
Cohesion: 0.22
Nodes (6): Env, Inject, StorageReconcileJob, Inject, Injectable, Inject

### Community 68 - "views.service.spec.ts"
Cohesion: 0.25
Nodes (5): AccessResult, AccessRole, AccessUser, RETENTION_BUCKETS, VIEWER

### Community 69 - "gemini-transcription.provider.ts"
Cohesion: 0.06
Nodes (35): TranscriptionError, TranscriptionErrorCode, TranscriptionRequest, TranscriptionResult, extractText(), GeminiResponse, GeminiTranscriptionProvider, RESPONSE_SCHEMA (+27 more)

### Community 70 - "VideosService"
Cohesion: 0.06
Nodes (30): Query, CompleteUploadInput, Injectable, UploadService, downloadFilename(), EXTENSION_BY_MIME, stripControlChars(), ListVideosDto (+22 more)

### Community 71 - "bootstrap.ts"
Cohesion: 0.46
Nodes (5): configureApp(), createExpressApp(), installBodyParsers(), isTranscriptAudioUpload(), bootstrap()

### Community 73 - "AuthController"
Cohesion: 0.29
Nodes (5): Auth, AuthController, Controller, Inject, Inject

### Community 74 - "RateLimitModule"
Cohesion: 0.67
Nodes (3): RateLimitModule, Global, Module

### Community 75 - "TranscriptionProvider"
Cohesion: 0.33
Nodes (3): TranscriptionProvider, Inject, Inject

### Community 76 - "StorageProvider"
Cohesion: 0.14
Nodes (5): DRIZZLE, DependencyStatus, rebuildUserCountersSql, STORAGE_PROVIDER, StorageProvider

### Community 77 - "users.service.spec.ts"
Cohesion: 0.14
Nodes (13): build(), user, build(), build(), BUILDER_METHODS, BuilderCalls, BuilderMethod, calledBuilderMethod() (+5 more)

### Community 78 - "complete-onboarding.dto.ts"
Cohesion: 0.40
Nodes (4): CompleteOnboardingInput, completeOnboardingSchema, UpdatePreferencesInput, updatePreferencesSchema

### Community 80 - "SessionUser"
Cohesion: 0.13
Nodes (18): SessionUser, HeartbeatDto, AnalyticsController, Body, Controller, Get, HttpCode, Param (+10 more)

### Community 86 - "all-exceptions.filter.ts"
Cohesion: 0.12
Nodes (21): Catch, AllExceptionsFilter, ErrorBody, EXPECTED_OPERATIONAL_ERRORS, isMachineCode(), pathOf(), routeOf(), slugify() (+13 more)

### Community 92 - "Database"
Cohesion: 0.15
Nodes (8): Database, isOverTripRatio(), StorageGovernorService, toAdmissionException(), Injectable, Cron, Inject, Inject

## Knowledge Gaps
- **215 isolated node(s):** `branch-name.sh script`, `$schema`, `collection`, `sourceRoot`, `deleteOutDir` (+210 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **28 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `scripts` connect `scripts` to `dependencies`?**
  _High betweenness centrality (0.192) - this node is a cross-community bridge._
- **What connects `branch-name.sh script`, `$schema`, `collection` to the rest of the system?**
  _215 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `MeController` be split into smaller, more focused modules?**
  _Cohesion score 0.12681159420289856 - nodes in this community are weakly interconnected._
- **Should `VideoAccessContext` be split into smaller, more focused modules?**
  _Cohesion score 0.07764705882352942 - nodes in this community are weakly interconnected._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.08172043010752689 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.041666666666666664 - nodes in this community are weakly interconnected._
- **Should `scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.05975609756097561 - nodes in this community are weakly interconnected._