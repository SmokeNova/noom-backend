# Graph Report - noom-backend  (2026-08-30)

## Corpus Check
- 185 files · ~115,475 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1055 nodes · 2383 edges · 75 communities (44 shown, 31 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 5 edges (avg confidence: 0.74)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `815d66a7`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- CurrentUser
- auth.service.ts
- watch.service.ts
- S3StorageProvider
- videos.ts
- dependencies
- scripts
- app.e2e-spec.ts
- compilerOptions
- bootstrap.ts
- views.service.ts
- exclude
- videos.service.ts
- DatabaseModule
- nest-cli.json
- AuthController
- storage-governor.service.ts
- post-commit
- setup-bucket.ts
- Noom API
- post-checkout
- @commitlint/config-conventional
- dotenv
- drizzle-kit
- AdminGuard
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
- ts-node
- @types/express
- @types/supertest
- typescript
- unplugin-swc
- vitest
- @vitest/coverage-v8
- eslint-config-prettier
- tsconfig.scripts.json
- video.response.ts
- users.service.ts
- SessionUser
- app.module.ts
- RateLimitGuard
- video-access.guard.ts
- videos.controller.ts
- transcripts.service.ts
- VideosService
- StorageGovernorService
- StorageProvider
- views.service.spec.ts
- UsersService
- .heartbeat
- auth.config.ts
- download-filename.ts
- @commitlint/cli
- .reconcile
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
10. `VideoAccessContext` - 21 edges

## Surprising Connections (you probably didn't know these)
- `fakeDatabase` --references--> `Database`  [EXTRACTED]
  test/fake-db.ts → src/db/database.module.ts
- `access()` --calls--> `videoRow()`  [EXTRACTED]
  src/sharing/watch.service.spec.ts → test/fixtures.ts
- `generatingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/transcripts/transcripts.service.spec.ts → test/fixtures.ts
- `uploadingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/upload/upload.service.spec.ts → test/fixtures.ts
- `build()` --calls--> `fakeDatabase`  [EXTRACTED]
  src/videos/videos.service.spec.ts → test/fake-db.ts

## Import Cycles
- None detected.

## Communities (75 total, 31 thin omitted)

### Community 0 - "CurrentUser"
Cohesion: 0.14
Nodes (22): Put, CurrentUser, RateLimit(), CompleteOnboardingDto, CompleteOnboardingInput, completeOnboardingSchema, UpdatePreferencesDto, UpdatePreferencesInput (+14 more)

### Community 1 - "auth.service.ts"
Cohesion: 0.15
Nodes (12): Auth, AUTH_BASE_PATH, AUTH_INSTANCE, REQUEST_USER_KEY, AuthService, Inject, Injectable, AuthGuard (+4 more)

### Community 2 - "watch.service.ts"
Cohesion: 0.21
Nodes (11): VideoAccess, VideoAccessContext, Controller, Get, UseGuards, WatchController, initialsOf(), toWatchResponse() (+3 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.08
Nodes (14): contentDisposition(), isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, RFC-5987, RFC-6266, RFC-5987 (+6 more)

### Community 4 - "videos.ts"
Cohesion: 0.15
Nodes (14): APP_STATE_ID, appState, uploadReservations, account, session, authTables, user, verification (+6 more)

### Community 5 - "dependencies"
Cohesion: 0.04
Nodes (45): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, express, helmet, @nestjs/common, @nestjs/config (+37 more)

### Community 6 - "scripts"
Cohesion: 0.06
Nodes (32): scripts, build, db:generate, db:migrate, db:push, db:studio, format, lint (+24 more)

### Community 7 - "app.e2e-spec.ts"
Cohesion: 0.15
Nodes (10): PG_POOL, PROFILE_ROW, SESSION_USER, BUILDER_METHODS, BuilderCalls, BuilderMethod, CALLS, FakeQueryBuilder (+2 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 9 - "bootstrap.ts"
Cohesion: 0.16
Nodes (14): AppModule, Module, configureApp(), createExpressApp(), installBodyParsers(), isTranscriptAudioUpload(), LoggingInterceptor, statusOf() (+6 more)

### Community 10 - "views.service.ts"
Cohesion: 0.18
Nodes (10): Env, Database, DRIZZLE, DependencyStatus, rebuildUserCountersSql, STORAGE_PROVIDER, StoredObject, NamedViewer (+2 more)

### Community 11 - "exclude"
Cohesion: 0.20
Nodes (9): dist, node_modules, **/*.spec.ts, src/**/*, test, exclude, extends, include (+1 more)

### Community 12 - "videos.service.ts"
Cohesion: 0.18
Nodes (15): AVATAR_CONTAINERS, AvatarExtension, avatarExtensionFor(), isAvatarKeyFor(), MAX_PARTS, PART_SIZE, partCountFor(), partSizeFor() (+7 more)

### Community 13 - "DatabaseModule"
Cohesion: 0.33
Nodes (4): DatabaseModule, Global, Inject, Module

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - "AuthController"
Cohesion: 0.22
Nodes (8): All, AuthController, Controller, Inject, Post, Req, Res, UseGuards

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
Cohesion: 0.17
Nodes (11): Database migrations, Error reporting, Local development, Main API surfaces, Noom API, Operational notes, Product defaults, Quotas and storage safety (+3 more)

### Community 20 - "post-checkout"
Cohesion: 0.50
Nodes (3): post-checkout script, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 26 - "viewer-identity.ts"
Cohesion: 0.14
Nodes (18): getClientIp(), header(), ANON_ID_COOKIE, cookieOptions(), parseCookies(), readCookie(), setCookie(), generateAnonId() (+10 more)

### Community 28 - "devDependencies"
Cohesion: 0.29
Nodes (7): eslint, @eslint/js, husky, devDependencies, eslint, @eslint/js, husky

### Community 57 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): scripts/**/*.ts, compilerOptions, module, moduleResolution, extends, include, ./tsconfig.json

### Community 61 - "video.response.ts"
Cohesion: 0.20
Nodes (10): ListVideosQuery, listVideosSchema, VIDEO_SORTS, VideoSort, decodeCursor(), DecodedCursor, encodeCursor(), SORT_SPECS (+2 more)

### Community 62 - "users.service.ts"
Cohesion: 0.17
Nodes (13): AVATAR, AvatarUploadUrlInput, avatarUploadUrlSchema, CommitAvatarInput, commitAvatarSchema, UpdateProfileInput, updateProfileSchema, ensureUserProfile() (+5 more)

### Community 64 - "SessionUser"
Cohesion: 0.18
Nodes (16): SessionUser, CompleteUploadDto, CompleteUploadInput, completeUploadSchema, PartUrlsDto, PartUrlsInput, partUrlsSchema, Body (+8 more)

### Community 65 - "app.module.ts"
Cohesion: 0.05
Nodes (51): Global, Module, AiModule, Module, AppController, Controller, Get, AuthModule (+43 more)

### Community 66 - "RateLimitGuard"
Cohesion: 0.12
Nodes (10): RATE_LIMIT_KEY, RateLimitOptions, RateLimitScope, RateLimitGuard, ContextInput, Injectable, RateLimitResult, RateLimitService (+2 more)

### Community 67 - "video-access.guard.ts"
Cohesion: 0.18
Nodes (8): AccessResult, AccessRole, AccessUser, resolveAccess(), notFound(), Injectable, VIDEO_ACCESS_KEY, VideoAccessGuard

### Community 68 - "videos.controller.ts"
Cohesion: 0.12
Nodes (18): Query, CreateVideoDto, ListVideosDto, UpdateVideoDto, UpdateVideoInput, updateVideoSchema, VideoResponse, Body (+10 more)

### Community 69 - "transcripts.service.ts"
Cohesion: 0.05
Nodes (47): TRANSCRIPTION_PROVIDER, TranscriptionError, TranscriptionErrorCode, TranscriptionProvider, TranscriptionRequest, TranscriptionResult, extractText(), GeminiResponse (+39 more)

### Community 70 - "VideosService"
Cohesion: 0.06
Nodes (17): TranscriptsController, Body, Controller, Get, HttpCode, Param, Post, Req (+9 more)

### Community 73 - "StorageGovernorService"
Cohesion: 0.12
Nodes (13): ErrorReporter, Injectable, StorageGovernorService, toAdmissionException(), Inject, Injectable, StorageReconcileJob, Inject (+5 more)

### Community 76 - "StorageProvider"
Cohesion: 0.12
Nodes (3): Inject, Inject, StorageProvider

### Community 77 - "views.service.spec.ts"
Cohesion: 0.16
Nodes (16): access(), PLAYBACK_URL_TTL_SEC, build(), generatingRow(), uploadingRow(), build(), RETENTION_BUCKETS, access() (+8 more)

### Community 80 - ".heartbeat"
Cohesion: 0.10
Nodes (19): HeartbeatDto, HeartbeatInput, heartbeatSchema, AnalyticsController, Body, Controller, Get, HttpCode (+11 more)

### Community 86 - "auth.config.ts"
Cohesion: 0.05
Nodes (45): Catch, AuthEnv, createAuth(), db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword() (+37 more)

### Community 88 - "download-filename.ts"
Cohesion: 0.60
Nodes (3): downloadFilename(), EXTENSION_BY_MIME, stripControlChars()

### Community 92 - ".reconcile"
Cohesion: 0.12
Nodes (8): Cron, SystemController, Body, Controller, Get, HttpCode, Post, UseGuards

## Knowledge Gaps
- **213 isolated node(s):** `Stack`, `Request architecture`, `Main API surfaces`, `Product defaults`, `Error reporting` (+208 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **31 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `scripts` connect `scripts` to `dependencies`?**
  _High betweenness centrality (0.183) - this node is a cross-community bridge._
- **What connects `Stack`, `Request architecture`, `Main API surfaces` to the rest of the system?**
  _213 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `CurrentUser` be split into smaller, more focused modules?**
  _Cohesion score 0.13548387096774195 - nodes in this community are weakly interconnected._
- **Should `auth.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14516129032258066 - nodes in this community are weakly interconnected._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.07956989247311828 - nodes in this community are weakly interconnected._
- **Should `videos.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14855072463768115 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.043478260869565216 - nodes in this community are weakly interconnected._