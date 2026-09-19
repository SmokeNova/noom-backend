# Graph Report - noom-backend  (2026-09-19)

## Corpus Check
- 189 files · ~117,100 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1084 nodes · 2449 edges · 89 communities (57 shown, 32 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 5 edges (avg confidence: 0.74)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f6b22e90`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- CurrentUser
- auth.service.ts
- VideoAccessContext
- S3StorageProvider
- videos.ts
- dependencies
- scripts
- auth.config.ts
- compilerOptions
- app.e2e-spec.ts
- videos.service.ts
- exclude
- upload.service.ts
- DatabaseModule
- nest-cli.json
- auth.module.ts
- storage-governor.service.ts
- post-commit
- setup-bucket.ts
- Noom API
- post-checkout
- @commitlint/config-conventional
- dotenv
- drizzle-kit
- system.controller.ts
- CLAUDE.md
- viewer-identity.ts
- @types/node
- devDependencies
- Global
- branch-name.sh
- pre-commit
- lint-staged
- @nestjs/cli
- @nestjs/schematics
- @nestjs/testing
- prettier
- Module
- supertest
- @swc/core
- transcripts.service.ts
- proxy.guard.ts
- ts-node
- SessionUser
- @types/express
- env.schema.ts
- sharing.module.ts
- @types/supertest
- typescript
- unplugin-swc
- vitest
- @vitest/coverage-v8
- eslint-config-prettier
- tsconfig.scripts.json
- views.service.ts
- AuthService
- Env
- transcripts.service.spec.ts
- me.controller.ts
- AppController
- .partUrls
- app.module.ts
- ratelimit.guard.ts
- video-access.guard.ts
- VideosController
- gemini-transcription.provider.ts
- VideosService
- videos.controller.ts
- LoggingInterceptor
- ErrorReporter
- RateLimitModule
- Global
- StorageProvider
- views.service.spec.ts
- Module
- UsersService
- .heartbeat
- all-exceptions.filter.ts
- download-filename.ts
- @commitlint/cli
- StorageGovernorService
- eslint-plugin-prettier
- globals
- typescript-eslint
- @types/pg

## God Nodes (most connected - your core abstractions)
1. `SessionUser` - 47 edges
2. `StorageGovernorService` - 34 edges
3. `VideosService` - 34 edges
4. `CurrentUser` - 29 edges
5. `Database` - 29 edges
6. `StorageProvider` - 28 edges
7. `ErrorReporter` - 24 edges
8. `RateLimit()` - 23 edges
9. `compilerOptions` - 22 edges
10. `Env` - 21 edges

## Surprising Connections (you probably didn't know these)
- `fakeDatabase` --references--> `Database`  [EXTRACTED]
  test/fake-db.ts → src/db/database.module.ts
- `access()` --calls--> `videoRow()`  [EXTRACTED]
  src/sharing/watch.service.spec.ts → test/fixtures.ts
- `build()` --calls--> `fakeDatabase`  [EXTRACTED]
  src/transcripts/transcripts.service.spec.ts → test/fake-db.ts
- `generatingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/transcripts/transcripts.service.spec.ts → test/fixtures.ts
- `uploadingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/upload/upload.service.spec.ts → test/fixtures.ts

## Import Cycles
- None detected.

## Communities (89 total, 32 thin omitted)

### Community 0 - "CurrentUser"
Cohesion: 0.17
Nodes (15): Put, CurrentUser, RateLimit(), AvatarUploadUrlDto, CommitAvatarDto, MeController, Body, Controller (+7 more)

### Community 1 - "auth.service.ts"
Cohesion: 0.30
Nodes (4): REQUEST_USER_KEY, AuthGuard, USER, Injectable

### Community 2 - "VideoAccessContext"
Cohesion: 0.24
Nodes (9): VideoAccess, VideoAccessContext, Controller, Get, UseGuards, WatchController, WatchResponse, Injectable (+1 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.08
Nodes (13): contentDisposition(), isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, RFC-5987, RFC-6266, RFC-5987 (+5 more)

### Community 4 - "videos.ts"
Cohesion: 0.15
Nodes (14): APP_STATE_ID, appState, uploadReservations, account, session, authTables, user, verification (+6 more)

### Community 5 - "dependencies"
Cohesion: 0.05
Nodes (39): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, express, helmet, @nestjs/common, @nestjs/config (+31 more)

### Community 6 - "scripts"
Cohesion: 0.05
Nodes (40): author, description, engines, node, license, name, private, scripts (+32 more)

### Community 7 - "auth.config.ts"
Cohesion: 0.11
Nodes (26): AuthEnv, createAuth(), EMAIL_OTP_POLICY, createAuth(), db, emailSender, env, sentEmails (+18 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 9 - "app.e2e-spec.ts"
Cohesion: 0.15
Nodes (16): AppModule, Module, configureApp(), createExpressApp(), installBodyParsers(), isTranscriptAudioUpload(), getRequestId(), REQUEST_ID_HEADER (+8 more)

### Community 10 - "videos.service.ts"
Cohesion: 0.24
Nodes (8): AVATAR, Database, DRIZZLE, DependencyStatus, rebuildUserCountersSql, PLAYBACK_URL_TTL_SEC, STORAGE_PROVIDER, StoredObject

### Community 11 - "exclude"
Cohesion: 0.20
Nodes (9): dist, node_modules, **/*.spec.ts, src/**/*, test, exclude, extends, include (+1 more)

### Community 12 - "upload.service.ts"
Cohesion: 0.13
Nodes (21): AVATAR_CONTAINERS, AvatarExtension, avatarExtensionFor(), isAvatarKeyFor(), MAX_PARTS, PART_SIZE, PART_URL_TTL_SEC, partCountFor() (+13 more)

### Community 13 - "DatabaseModule"
Cohesion: 0.33
Nodes (4): DatabaseModule, Global, Inject, Module

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - "auth.module.ts"
Cohesion: 0.17
Nodes (11): All, Auth, AUTH_BASE_PATH, AUTH_INSTANCE, AuthController, Controller, Inject, Post (+3 more)

### Community 16 - "storage-governor.service.ts"
Cohesion: 0.16
Nodes (13): QUOTAS, RECORDING, AdmissionOutcome, AdmissionRequest, decideAdmission(), isOverTripRatio(), isOverWarnRatio(), LedgerSnapshot (+5 more)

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

### Community 24 - "system.controller.ts"
Cohesion: 0.25
Nodes (5): AdminGuard, Injectable, SetUploadsDto, setUploadsSchema, StorageStatusResponse

### Community 26 - "viewer-identity.ts"
Cohesion: 0.14
Nodes (18): getClientIp(), header(), ANON_ID_COOKIE, cookieOptions(), parseCookies(), readCookie(), setCookie(), generateAnonId() (+10 more)

### Community 28 - "devDependencies"
Cohesion: 0.29
Nodes (7): eslint, @eslint/js, husky, devDependencies, eslint, @eslint/js, husky

### Community 40 - "transcripts.service.ts"
Cohesion: 0.16
Nodes (17): transcripts, AiMetadataDto, AiMetadataInput, aiMetadataSchema, effectiveStatus(), minutesAgo(), NOW, toTranscriptResponse() (+9 more)

### Community 41 - "proxy.guard.ts"
Cohesion: 0.18
Nodes (7): Global, Module, CommonModule, constantTimeEquals(), ProxyGuard, SECRET, Injectable

### Community 43 - "SessionUser"
Cohesion: 0.21
Nodes (10): SessionUser, TranscriptsController, Body, Controller, Get, HttpCode, Param, Post (+2 more)

### Community 45 - "env.schema.ts"
Cohesion: 0.18
Nodes (11): ConfigModule, Global, Module, booleanish, envSchema, FALSY, formatIssues(), base (+3 more)

### Community 46 - "sharing.module.ts"
Cohesion: 0.28
Nodes (9): AuthModule, SharingModule, Module, TranscriptsModule, Module, Module, VideosModule, Module (+1 more)

### Community 57 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): scripts/**/*.ts, compilerOptions, module, moduleResolution, extends, include, ./tsconfig.json

### Community 58 - "views.service.ts"
Cohesion: 0.19
Nodes (9): initialsOf(), toWatchResponse(), VideoRow, HeartbeatDto, HeartbeatInput, heartbeatSchema, NamedViewer, RETENTION_BUCKETS (+1 more)

### Community 59 - "AuthService"
Cohesion: 0.20
Nodes (5): AuthService, Inject, Injectable, OptionalAuthGuard, Injectable

### Community 60 - "Env"
Cohesion: 0.22
Nodes (6): Env, Inject, StorageReconcileJob, Inject, Injectable, Inject

### Community 61 - "transcripts.service.spec.ts"
Cohesion: 0.08
Nodes (26): AUDIO, RESULT, ensureUserProfile(), findUserProfile(), loadUserProfile(), UserProfileRow, user, ListVideosQuery (+18 more)

### Community 62 - "me.controller.ts"
Cohesion: 0.15
Nodes (13): CompleteOnboardingDto, CompleteOnboardingInput, completeOnboardingSchema, UpdatePreferencesDto, UpdatePreferencesInput, updatePreferencesSchema, AvatarUploadUrlInput, avatarUploadUrlSchema (+5 more)

### Community 63 - "AppController"
Cohesion: 0.40
Nodes (3): AppController, Controller, Get

### Community 64 - ".partUrls"
Cohesion: 0.36
Nodes (7): Body, Controller, HttpCode, Param, Post, UseGuards, UploadController

### Community 65 - "app.module.ts"
Cohesion: 0.17
Nodes (16): AiModule, Module, GovernorModule, Module, HealthModule, Module, JobsModule, Module (+8 more)

### Community 66 - "ratelimit.guard.ts"
Cohesion: 0.13
Nodes (10): RATE_LIMIT_KEY, RateLimitOptions, RateLimitScope, RateLimitGuard, ContextInput, Injectable, RateLimitResult, RateLimitService (+2 more)

### Community 67 - "video-access.guard.ts"
Cohesion: 0.18
Nodes (8): AccessResult, AccessRole, AccessUser, resolveAccess(), notFound(), Injectable, VIDEO_ACCESS_KEY, VideoAccessGuard

### Community 68 - "VideosController"
Cohesion: 0.14
Nodes (14): Query, ListVideosDto, VideoResponse, Body, Controller, Delete, Get, HttpCode (+6 more)

### Community 69 - "gemini-transcription.provider.ts"
Cohesion: 0.07
Nodes (28): TRANSCRIPTION_PROVIDER, TranscriptionError, TranscriptionErrorCode, TranscriptionProvider, TranscriptionRequest, TranscriptionResult, extractText(), GeminiResponse (+20 more)

### Community 70 - "VideosService"
Cohesion: 0.07
Nodes (12): StorageSweeperJob, Cron, Injectable, normaliseMime(), TranscriptsService, Inject, Injectable, Injectable (+4 more)

### Community 71 - "videos.controller.ts"
Cohesion: 0.50
Nodes (3): UpdateVideoDto, UpdateVideoInput, updateVideoSchema

### Community 72 - "LoggingInterceptor"
Cohesion: 0.50
Nodes (3): LoggingInterceptor, statusOf(), Injectable

### Community 73 - "ErrorReporter"
Cohesion: 0.11
Nodes (16): captureContext(), clean(), ErrorContext, ErrorLevel, ErrorReporter, isAbort(), label(), reportedObjects (+8 more)

### Community 74 - "RateLimitModule"
Cohesion: 0.67
Nodes (3): RateLimitModule, Global, Module

### Community 76 - "StorageProvider"
Cohesion: 0.12
Nodes (3): Inject, Inject, StorageProvider

### Community 77 - "views.service.spec.ts"
Cohesion: 0.18
Nodes (10): access(), build(), generatingRow(), uploadingRow(), access(), build(), VIEWER, profileRow() (+2 more)

### Community 80 - ".heartbeat"
Cohesion: 0.12
Nodes (16): AnalyticsController, Body, Controller, Get, HttpCode, Param, Post, Req (+8 more)

### Community 86 - "all-exceptions.filter.ts"
Cohesion: 0.12
Nodes (21): Catch, AllExceptionsFilter, ErrorBody, EXPECTED_OPERATIONAL_ERRORS, isMachineCode(), pathOf(), routeOf(), slugify() (+13 more)

### Community 88 - "download-filename.ts"
Cohesion: 0.60
Nodes (3): downloadFilename(), EXTENSION_BY_MIME, stripControlChars()

### Community 92 - "StorageGovernorService"
Cohesion: 0.11
Nodes (12): StorageGovernorService, toAdmissionException(), Injectable, Cron, SystemController, Body, Controller, Get (+4 more)

## Knowledge Gaps
- **219 isolated node(s):** `Stack`, `Request architecture`, `Main API surfaces`, `Product defaults`, `Error reporting` (+214 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **32 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What connects `Stack`, `Request architecture`, `Main API surfaces` to the rest of the system?**
  _219 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.08275862068965517 - nodes in this community are weakly interconnected._
- **Should `videos.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14855072463768115 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.05128205128205128 - nodes in this community are weakly interconnected._
- **Should `scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.04964539007092199 - nodes in this community are weakly interconnected._
- **Should `auth.config.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10512820512820513 - nodes in this community are weakly interconnected._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.08695652173913043 - nodes in this community are weakly interconnected._