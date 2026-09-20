# Graph Report - noom-backend  (2026-09-20)

## Corpus Check
- 189 files · ~117,345 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1085 nodes · 2617 edges · 74 communities (46 shown, 28 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 5 edges (avg confidence: 0.74)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `79bbf328`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- SessionUser
- auth.service.ts
- video-access.guard.ts
- S3StorageProvider
- index.ts
- dependencies
- scripts
- auth.config.ts
- compilerOptions
- @commitlint/config-conventional
- exclude
- upload.service.ts
- DatabaseModule
- nest-cli.json
- AuthController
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
- branch-name.sh
- pre-commit
- lint-staged
- @nestjs/cli
- @nestjs/schematics
- @nestjs/testing
- prettier
- supertest
- @swc/core
- videos.service.ts
- proxy.guard.ts
- ts-node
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
- users.service.ts
- AppController
- CurrentUser
- app.module.ts
- views.controller.ts
- videos.controller.ts
- gemini-transcription.provider.ts
- VideosService
- ViewsModule
- RateLimitModule
- StorageProvider
- transcripts.service.spec.ts
- views.service.ts
- error-reporter.ts
- @commitlint/cli
- Database
- eslint-plugin-prettier
- globals
- typescript-eslint
- @types/pg

## God Nodes (most connected - your core abstractions)
1. `Database` - 73 edges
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
- `generatingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/transcripts/transcripts.service.spec.ts → test/fixtures.ts
- `uploadingRow()` --calls--> `videoRow()`  [EXTRACTED]
  src/upload/upload.service.spec.ts → test/fixtures.ts
- `build()` --calls--> `fakeDatabase`  [EXTRACTED]
  src/videos/videos.service.spec.ts → test/fake-db.ts

## Import Cycles
- None detected.

## Communities (74 total, 28 thin omitted)

### Community 0 - "SessionUser"
Cohesion: 0.14
Nodes (17): Put, SessionUser, CompleteOnboardingDto, UpdatePreferencesDto, AvatarUploadUrlDto, CommitAvatarDto, UpdateProfileDto, MeController (+9 more)

### Community 1 - "auth.service.ts"
Cohesion: 0.13
Nodes (13): AUTH_BASE_PATH, AUTH_INSTANCE, REQUEST_USER_KEY, AuthService, Injectable, AuthGuard, USER, Injectable (+5 more)

### Community 2 - "video-access.guard.ts"
Cohesion: 0.06
Nodes (32): AccessResult, AccessRole, AccessUser, resolveAccess(), VideoAccess, notFound(), Injectable, VIDEO_ACCESS_KEY (+24 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.08
Nodes (14): contentDisposition(), isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, RFC-5987, RFC-6266, RFC-5987 (+6 more)

### Community 4 - "index.ts"
Cohesion: 0.24
Nodes (8): account, session, authTables, user, verification, transcriptStatus, videoStatus, visibility

### Community 5 - "dependencies"
Cohesion: 0.04
Nodes (47): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, express, helmet, @nestjs/common, @nestjs/config (+39 more)

### Community 6 - "scripts"
Cohesion: 0.06
Nodes (33): scripts, build, db:generate, db:migrate, db:push, db:studio, format, lint (+25 more)

### Community 7 - "auth.config.ts"
Cohesion: 0.07
Nodes (32): authEmailRequestBudget(), AuthEnv, createAuth(), EMAIL_OTP_POLICY, isRecord(), createAuth(), db, emailSender (+24 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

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

### Community 15 - "AuthController"
Cohesion: 0.16
Nodes (10): All, Auth, AuthController, Controller, Inject, Post, Req, Res (+2 more)

### Community 16 - "storage-governor.service.ts"
Cohesion: 0.20
Nodes (10): QUOTAS, RECORDING, AdmissionOutcome, AdmissionRequest, decideAdmission(), isOverWarnRatio(), LedgerSnapshot, InsufficientStorageException (+2 more)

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
Nodes (7): eslint, @eslint/js, husky, devDependencies, eslint, @eslint/js, husky

### Community 40 - "videos.service.ts"
Cohesion: 0.22
Nodes (12): transcripts, videos, PLAYBACK_URL_TTL_SEC, effectiveStatus(), toTranscriptResponse(), TranscriptRow, TranscriptStatus, VideoRow (+4 more)

### Community 41 - "proxy.guard.ts"
Cohesion: 0.18
Nodes (7): CommonModule, Global, Module, constantTimeEquals(), ProxyGuard, SECRET, Injectable

### Community 45 - "env.schema.ts"
Cohesion: 0.18
Nodes (11): ConfigModule, Global, Module, booleanish, envSchema, FALSY, formatIssues(), base (+3 more)

### Community 46 - "auth.module.ts"
Cohesion: 0.28
Nodes (9): AuthModule, Global, Module, GovernorModule, Module, SharingModule, Module, Module (+1 more)

### Community 57 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): scripts/**/*.ts, compilerOptions, module, moduleResolution, extends, include, ./tsconfig.json

### Community 62 - "users.service.ts"
Cohesion: 0.19
Nodes (11): TRANSCRIPTION_PROVIDER, AVATAR, APP_STATE_ID, appState, uploadReservations, AvatarUploadUrlInput, avatarUploadUrlSchema, CommitAvatarInput (+3 more)

### Community 63 - "AppController"
Cohesion: 0.40
Nodes (3): AppController, Controller, Get

### Community 64 - "CurrentUser"
Cohesion: 0.25
Nodes (12): CurrentUser, CompleteUploadDto, PartUrlsDto, Body, Controller, HttpCode, Param, Post (+4 more)

### Community 65 - "app.module.ts"
Cohesion: 0.22
Nodes (10): HealthModule, Module, JobsModule, Module, StorageModule, Module, SystemModule, Module (+2 more)

### Community 66 - "views.controller.ts"
Cohesion: 0.23
Nodes (7): RATE_LIMIT_KEY, RateLimit(), RateLimitOptions, RateLimitScope, RateLimitGuard, ContextInput, Injectable

### Community 68 - "videos.controller.ts"
Cohesion: 0.13
Nodes (15): Query, CreateVideoDto, ListVideosDto, UpdateVideoDto, Body, Controller, Delete, Get (+7 more)

### Community 69 - "gemini-transcription.provider.ts"
Cohesion: 0.08
Nodes (26): TranscriptionError, TranscriptionErrorCode, TranscriptionRequest, TranscriptionResult, extractText(), GeminiResponse, GeminiTranscriptionProvider, RESPONSE_SCHEMA (+18 more)

### Community 70 - "VideosService"
Cohesion: 0.08
Nodes (21): Inject, CompleteUploadInput, Injectable, UploadService, downloadFilename(), EXTENSION_BY_MIME, stripControlChars(), ListVideosQuery (+13 more)

### Community 74 - "RateLimitModule"
Cohesion: 0.67
Nodes (3): RateLimitModule, Global, Module

### Community 76 - "StorageProvider"
Cohesion: 0.14
Nodes (6): DRIZZLE, userProfile, DependencyStatus, rebuildUserCountersSql, STORAGE_PROVIDER, StorageProvider

### Community 77 - "transcripts.service.spec.ts"
Cohesion: 0.05
Nodes (47): AppModule, Module, configureApp(), createExpressApp(), installBodyParsers(), isTranscriptAudioUpload(), getRequestId(), REQUEST_ID_HEADER (+39 more)

### Community 80 - "views.service.ts"
Cohesion: 0.09
Nodes (24): videoViews, initialsOf(), toWatchResponse(), HeartbeatDto, HeartbeatInput, heartbeatSchema, AnalyticsController, Body (+16 more)

### Community 86 - "error-reporter.ts"
Cohesion: 0.08
Nodes (32): Catch, AllExceptionsFilter, ErrorBody, EXPECTED_OPERATIONAL_ERRORS, isMachineCode(), pathOf(), routeOf(), slugify() (+24 more)

### Community 92 - "Database"
Cohesion: 0.05
Nodes (33): TranscriptionProvider, ErrorReporter, Injectable, Env, Database, isOverTripRatio(), StorageGovernorService, toAdmissionException() (+25 more)

## Knowledge Gaps
- **215 isolated node(s):** `env`, `AuthEmailKind`, `db`, `env`, `sentEmails` (+210 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **28 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `scripts` connect `scripts` to `dependencies`?**
  _High betweenness centrality (0.209) - this node is a cross-community bridge._
- **What connects `env`, `AuthEmailKind`, `db` to the rest of the system?**
  _215 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `SessionUser` be split into smaller, more focused modules?**
  _Cohesion score 0.13538461538461538 - nodes in this community are weakly interconnected._
- **Should `auth.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13054187192118227 - nodes in this community are weakly interconnected._
- **Should `video-access.guard.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06101190476190476 - nodes in this community are weakly interconnected._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.08172043010752689 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.041666666666666664 - nodes in this community are weakly interconnected._