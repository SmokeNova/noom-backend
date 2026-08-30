# Graph Report - noom-backend  (2026-08-23)

## Corpus Check
- 202 files · ~174,925 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1496 nodes · 2976 edges · 106 communities (69 shown, 37 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 7 edges (avg confidence: 0.76)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `43645764`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- CurrentUser
- auth.service.ts
- VideoAccessContext
- S3StorageProvider
- index.ts
- dependencies
- scripts
- me.controller.ts
- compilerOptions
- app.e2e-spec.ts
- videos.service.ts
- exclude
- users.service.ts
- eslint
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
- 4) Rules (generation + audit)
- CLAUDE.md
- viewer-identity.ts
- 4) Rules (generation + audit)
- devDependencies
- 4) Rules (generation + audit)
- branch-name.sh
- pre-commit
- lint-staged
- @nestjs/cli
- @nestjs/schematics
- @nestjs/testing
- prettier
- 4) Rules (generation + audit)
- supertest
- @swc/core
- 4) Rules (generation + audit)
- 4) Rules (generation + audit)
- ts-node
- 4) Rules (generation + audit)
- @types/express
- transcripts.service.ts
- 4) Rules (generation + audit)
- @types/supertest
- typescript
- unplugin-swc
- vitest
- @vitest/coverage-v8
- eslint-config-prettier
- tsconfig.scripts.json
- 4) Rules (generation + audit)
- 4) Rules (generation + audit)
- videos.controller.ts
- list-cursor.ts
- views.service.spec.ts
- SystemController
- .partUrls
- app.module.ts
- ratelimit.guard.ts
- video-access.guard.ts
- VideosService
- gemini-transcription.provider.ts
- SessionUser
- Core tasks (use Sentry CLI)
- transcript.schema.ts
- env.schema.ts
- package.json
- Workflow
- StorageProvider
- fixtures.ts
- AGENTS.md
- UsersService
- ViewsService
- logging.interceptor.ts
- .applyMetadata
- security-best-practices/SKILL.md
- transcript.response.ts
- views.service.ts
- all-exceptions.filter.ts
- upload.controller.ts
- download-filename.ts
- Threat Modeling Prompt Template for LLMs
- Security Controls and Asset Categories
- @commitlint/cli
- Database
- eslint-plugin-prettier
- globals
- typescript-eslint
- drizzle-orm
- express
- helmet
- @types/pg
- @nestjs/config
- @nestjs/platform-express
- @nestjs/schedule
- reflect-metadata
- rxjs
- zod

## God Nodes (most connected - your core abstractions)
1. `Database` - 73 edges
2. `SessionUser` - 70 edges
3. `StorageGovernorService` - 34 edges
4. `VideosService` - 34 edges
5. `StorageProvider` - 33 edges
6. `4) Rules (generation + audit)` - 31 edges
7. `4) Rules (generation + audit)` - 30 edges
8. `CurrentUser` - 29 edges
9. `4) Rules (generation + audit)` - 28 edges
10. `4) Rules (generation + audit)` - 25 edges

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

## Communities (106 total, 37 thin omitted)

### Community 0 - "CurrentUser"
Cohesion: 0.15
Nodes (19): Put, CurrentUser, RateLimit(), MeController, Body, Controller, Delete, Get (+11 more)

### Community 1 - "auth.service.ts"
Cohesion: 0.19
Nodes (9): AUTH_INSTANCE, REQUEST_USER_KEY, AuthService, Injectable, AuthGuard, USER, Injectable, OptionalAuthGuard (+1 more)

### Community 2 - "VideoAccessContext"
Cohesion: 0.21
Nodes (11): VideoAccess, VideoAccessContext, Controller, Get, UseGuards, WatchController, initialsOf(), toWatchResponse() (+3 more)

### Community 3 - "S3StorageProvider"
Cohesion: 0.05
Nodes (29): HealthController, LivenessReport, DEGRADED, OK, Controller, Get, HttpCode, Res (+21 more)

### Community 4 - "index.ts"
Cohesion: 0.23
Nodes (9): account, session, authTables, user, verification, transcriptStatus, videoStatus, visibility (+1 more)

### Community 5 - "dependencies"
Cohesion: 0.11
Nodes (19): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, @nestjs/common, @nestjs/core, nestjs-zod, @node-rs/argon2, dependencies (+11 more)

### Community 6 - "scripts"
Cohesion: 0.10
Nodes (21): scripts, build, db:generate, db:migrate, db:push, db:studio, format, lint (+13 more)

### Community 7 - "me.controller.ts"
Cohesion: 0.14
Nodes (15): CompleteOnboardingDto, CompleteOnboardingInput, completeOnboardingSchema, UpdatePreferencesDto, UpdatePreferencesInput, updatePreferencesSchema, AvatarUploadUrlDto, AvatarUploadUrlInput (+7 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 9 - "app.e2e-spec.ts"
Cohesion: 0.17
Nodes (13): AppModule, Module, AUTH_BASE_PATH, configureApp(), createExpressApp(), installBodyParsers(), isTranscriptAudioUpload(), PG_POOL (+5 more)

### Community 10 - "videos.service.ts"
Cohesion: 0.33
Nodes (7): DRIZZLE, userProfile, rebuildUserCountersSql, PLAYBACK_URL_TTL_SEC, STORAGE_PROVIDER, CreateVideoInput, createVideoSchema

### Community 11 - "exclude"
Cohesion: 0.20
Nodes (9): dist, node_modules, **/*.spec.ts, src/**/*, test, exclude, extends, include (+1 more)

### Community 12 - "users.service.ts"
Cohesion: 0.19
Nodes (16): AVATAR, QUOTAS, RECORDING, AVATAR_CONTAINERS, AvatarExtension, avatarExtensionFor(), isAvatarKeyFor(), MAX_PARTS (+8 more)

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - "AuthController"
Cohesion: 0.16
Nodes (10): All, Auth, AuthController, Controller, Inject, Post, Req, Res (+2 more)

### Community 16 - "storage-governor.service.ts"
Cohesion: 0.11
Nodes (16): APP_STATE_ID, appState, uploadReservations, AdmissionOutcome, AdmissionRequest, decideAdmission(), isOverWarnRatio(), LedgerSnapshot (+8 more)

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

### Community 24 - "4) Rules (generation + audit)"
Cohesion: 0.04
Nodes (48): 0) Safety, boundaries, and anti-abuse constraints (MUST FOLLOW), 1.1 Generation mode (default), 1.2 Passive review mode (always on while editing), 1.3 Active audit mode (explicit scan request), 1) Operating modes, 2.1 Untrusted input (treat as attacker-controlled unless proven otherwise), 2.2 State-changing request, 2.3 Required audit finding format (+40 more)

### Community 26 - "viewer-identity.ts"
Cohesion: 0.14
Nodes (18): getClientIp(), header(), ANON_ID_COOKIE, cookieOptions(), parseCookies(), readCookie(), setCookie(), generateAnonId() (+10 more)

### Community 27 - "4) Rules (generation + audit)"
Cohesion: 0.05
Nodes (43): 0) Safety, boundaries, and anti-abuse constraints (MUST FOLLOW), 1.1 Generation mode (default), 1.2 Passive review mode (always on while editing), 1.3 Active audit mode (explicit scan request), 1) Operating modes, 2.1 Untrusted input (treat as attacker-controlled unless proven otherwise), 2.2 State-changing request, 2.3 Required audit finding format (+35 more)

### Community 28 - "devDependencies"
Cohesion: 0.29
Nodes (7): @eslint/js, husky, devDependencies, @eslint/js, husky, @types/node, @types/node

### Community 29 - "4) Rules (generation + audit)"
Cohesion: 0.05
Nodes (41): 0) Safety, boundaries, and anti-abuse constraints (MUST FOLLOW), 1.1 Generation mode (default), 1.2 Passive review mode (always on while editing), 1.3 Active audit mode (explicit scan request), 1) Operating modes, 2.1 Untrusted input (treat as attacker-controlled unless proven otherwise), 2.2 State-changing request, 2.3 Required audit finding format (+33 more)

### Community 37 - "4) Rules (generation + audit)"
Cohesion: 0.05
Nodes (40): 0) Safety, boundaries, and anti-abuse constraints (MUST FOLLOW), 1.1 Generation mode (default), 1.2 Passive review mode (always on while editing), 1.3 Active audit mode (explicit scan request), 1) Operating modes, 2.1 Untrusted input (treat as attacker-controlled unless proven otherwise), 2.2 State-changing request, 2.3 Required audit finding format (+32 more)

### Community 40 - "4) Rules (generation + audit)"
Cohesion: 0.05
Nodes (39): 0) Safety, boundaries, and anti-abuse constraints (MUST FOLLOW), 1.1 Generation mode (default), 1.2 Passive review mode (always on while editing), 1.3 Active audit mode (explicit scan request), 1) Operating modes, 2.1 Untrusted input (treat as attacker-controlled unless proven otherwise), 2.2 State-changing request, 2.3 Required audit finding format (+31 more)

### Community 41 - "4) Rules (generation + audit)"
Cohesion: 0.05
Nodes (37): 0) Safety, boundaries, and anti-abuse constraints (MUST FOLLOW), 1.1 Generation mode (default), 1.2 Passive review mode (always on while editing), 1.3 Active audit mode (explicit scan request), 1) Operating modes, 2.1 Untrusted input (treat as attacker-controlled unless proven otherwise), 2.2 State-changing request (frontend perspective), 2.3 Required audit finding format (+29 more)

### Community 43 - "4) Rules (generation + audit)"
Cohesion: 0.05
Nodes (36): 0) Safety, boundaries, and anti-abuse constraints (MUST FOLLOW), 1.1 Generation mode (default), 1.2 Passive review mode (always on while editing), 1.3 Active audit mode (explicit scan request), 1) Operating modes, 2.1 Untrusted input (treat as attacker-controlled unless proven otherwise), 2.2 State-changing request, 2.3 Required audit finding format (+28 more)

### Community 45 - "transcripts.service.ts"
Cohesion: 0.18
Nodes (11): TranscriptionError, TranscriptionProvider, AiMetadataDto, AiMetadataInput, aiMetadataSchema, AUDIO_MIME_TYPES, MAX_AUDIO_BYTES, MAX_CONCURRENT_TRANSCRIPTIONS (+3 more)

### Community 46 - "4) Rules (generation + audit)"
Cohesion: 0.06
Nodes (35): 0) Safety, boundaries, and anti-abuse constraints (MUST FOLLOW), 1.1 Generation mode (default), 1.2 Passive review mode (always on while editing), 1.3 Active audit mode (explicit scan request), 1) Operating modes, 2.1 Untrusted input (treat as attacker-controlled unless proven otherwise), 2.2 State-changing action (frontend perspective), 2.3 Required audit finding format (+27 more)

### Community 57 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): scripts/**/*.ts, compilerOptions, module, moduleResolution, extends, include, ./tsconfig.json

### Community 58 - "4) Rules (generation + audit)"
Cohesion: 0.06
Nodes (31): 0) Safety, boundaries, and anti-abuse constraints (MUST FOLLOW), 1.1 Generation mode (default), 1.2 Passive review mode (always on while editing), 1.3 Active audit mode (explicit scan request), 1) Operating modes, 2.1 Untrusted input (treat as attacker-controlled unless proven otherwise), 2.2 Dangerous sink (DOM XSS / code execution sink), 2.3 Required audit finding format (+23 more)

### Community 59 - "4) Rules (generation + audit)"
Cohesion: 0.06
Nodes (31): 0) Safety, boundaries, and anti-abuse constraints (MUST FOLLOW), 1.1 Generation mode (default), 1.2 Passive review mode (always on while editing), 1.3 Active audit mode (explicit scan request), 1) Operating modes, 2.1 Untrusted input (treat as attacker-controlled unless proven otherwise), 2.2 High-risk “sinks” in jQuery contexts, 2.3 Required audit finding format (+23 more)

### Community 60 - "videos.controller.ts"
Cohesion: 0.40
Nodes (4): CreateVideoDto, UpdateVideoDto, UpdateVideoInput, updateVideoSchema

### Community 61 - "list-cursor.ts"
Cohesion: 0.16
Nodes (11): ListVideosDto, ListVideosQuery, listVideosSchema, VIDEO_SORTS, VideoSort, decodeCursor(), DecodedCursor, encodeCursor() (+3 more)

### Community 62 - "views.service.spec.ts"
Cohesion: 0.09
Nodes (26): AuthEnv, createAuth(), db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword(), PASSWORD_MAX_LENGTH (+18 more)

### Community 63 - "SystemController"
Cohesion: 0.22
Nodes (7): SystemController, Body, Controller, Get, HttpCode, Post, UseGuards

### Community 64 - ".partUrls"
Cohesion: 0.36
Nodes (7): Body, Controller, HttpCode, Param, Post, UseGuards, UploadController

### Community 65 - "app.module.ts"
Cohesion: 0.06
Nodes (43): AiModule, Module, AppController, Controller, Get, AuthModule, Global, Module (+35 more)

### Community 66 - "ratelimit.guard.ts"
Cohesion: 0.13
Nodes (10): RATE_LIMIT_KEY, RateLimitOptions, RateLimitScope, RateLimitGuard, ContextInput, Injectable, RateLimitResult, RateLimitService (+2 more)

### Community 67 - "video-access.guard.ts"
Cohesion: 0.18
Nodes (8): AccessResult, AccessRole, AccessUser, resolveAccess(), notFound(), Injectable, VIDEO_ACCESS_KEY, VideoAccessGuard

### Community 68 - "VideosService"
Cohesion: 0.09
Nodes (19): Query, Inject, Inject, toVideoResponse(), VideoResponse, VideoRow, Body, Controller (+11 more)

### Community 69 - "gemini-transcription.provider.ts"
Cohesion: 0.13
Nodes (14): TRANSCRIPTION_PROVIDER, TranscriptionErrorCode, TranscriptionRequest, TranscriptionResult, extractText(), GeminiResponse, GeminiTranscriptionProvider, RESPONSE_SCHEMA (+6 more)

### Community 70 - "SessionUser"
Cohesion: 0.21
Nodes (4): SessionUser, CompleteUploadInput, Injectable, UploadService

### Community 71 - "Core tasks (use Sentry CLI)"
Cohesion: 0.13
Nodes (14): 1) List issues (ordered by most recent), 2) Resolve an issue short ID to issue detail, 3) Issue detail, 4) Issue events, 5) Event detail, 6) AI-powered root cause analysis, 7) AI-powered fix plan, Core tasks (use Sentry CLI) (+6 more)

### Community 72 - "transcript.schema.ts"
Cohesion: 0.20
Nodes (12): chapter, clamp(), flatten(), MAX_CHAPTERS, MAX_SEGMENTS, MAX_SUMMARY_LENGTH, MAX_TITLE_LENGTH, MAX_TRANSCRIPT_TEXT_BYTES (+4 more)

### Community 73 - "env.schema.ts"
Cohesion: 0.12
Nodes (14): constantTimeEquals(), ProxyGuard, SECRET, Injectable, booleanish, Env, envSchema, FALSY (+6 more)

### Community 74 - "package.json"
Cohesion: 0.22
Nodes (8): author, description, engines, node, license, name, private, version

### Community 75 - "Workflow"
Cohesion: 0.14
Nodes (13): 1) Scope and extract the system model, 2) Derive boundaries, assets, and entry points, 3) Calibrate assets and attacker capabilities, 4) Enumerate threats as abuse paths, 5) Prioritize with explicit likelihood and impact reasoning, 6) Validate service context and assumptions with the user, 7) Recommend mitigations and focus paths, 8) Run a quality check before finalizing (+5 more)

### Community 76 - "StorageProvider"
Cohesion: 0.07
Nodes (15): ErrorContext, ErrorLevel, ErrorReporter, reportedObjects, captureException, captureMessage, standaloneReporter, Injectable (+7 more)

### Community 77 - "fixtures.ts"
Cohesion: 0.22
Nodes (10): access(), build(), generatingRow(), uploadingRow(), access(), build(), profileRow(), TEST_USER (+2 more)

### Community 79 - "UsersService"
Cohesion: 0.29
Nodes (4): loadUserProfile(), Inject, Injectable, UsersService

### Community 80 - "ViewsService"
Cohesion: 0.13
Nodes (10): AnalyticsController, Controller, Get, Param, ViewHeartbeatController, ViewSessionsController, AnalyticsResponse, Inject (+2 more)

### Community 81 - "logging.interceptor.ts"
Cohesion: 0.31
Nodes (7): LoggingInterceptor, statusOf(), Injectable, getRequestId(), REQUEST_ID_HEADER, requestIdMiddleware(), run()

### Community 82 - ".applyMetadata"
Cohesion: 0.21
Nodes (9): TranscriptsController, Body, Controller, Get, HttpCode, Param, Post, Req (+1 more)

### Community 83 - "security-best-practices/SKILL.md"
Cohesion: 0.18
Nodes (10): A note on TLS, Avoid Using Incrementing IDs for Public IDs of Resources, Fixes, General Security Advice, Overrides, Overview, Report Format, Security Best Practices (+2 more)

### Community 84 - "transcript.response.ts"
Cohesion: 0.16
Nodes (12): transcripts, effectiveStatus(), minutesAgo(), NOW, toTranscriptResponse(), TranscriptResponse, TranscriptRow, TranscriptStatus (+4 more)

### Community 85 - "views.service.ts"
Cohesion: 0.25
Nodes (7): videoViews, HeartbeatDto, HeartbeatInput, heartbeatSchema, NamedViewer, VIEW_DEDUPE_WINDOW_MS, ViewSessionResponse

### Community 86 - "all-exceptions.filter.ts"
Cohesion: 0.10
Nodes (24): Catch, AllExceptionsFilter, ErrorBody, EXPECTED_OPERATIONAL_ERRORS, isMachineCode(), pathOf(), routeOf(), slugify() (+16 more)

### Community 87 - "upload.controller.ts"
Cohesion: 0.28
Nodes (7): CompleteUploadDto, completeUploadSchema, PartUrlsDto, PartUrlsInput, partUrlsSchema, PartUrl, UploadInitResponse

### Community 88 - "download-filename.ts"
Cohesion: 0.60
Nodes (3): downloadFilename(), EXTENSION_BY_MIME, stripControlChars()

### Community 89 - "Threat Modeling Prompt Template for LLMs"
Cohesion: 0.40
Nodes (4): Repository summary prompt, System prompt, Threat Modeling Prompt Template for LLMs, User prompt template

### Community 90 - "Security Controls and Asset Categories"
Cohesion: 0.40
Nodes (4): Asset categories (pick only what applies), Mitigation phrasing patterns, Security control categories, Security Controls and Asset Categories

### Community 92 - "Database"
Cohesion: 0.14
Nodes (7): isAbort(), Database, isOverTripRatio(), Cron, StorageSweeperJob, Cron, Injectable

## Knowledge Gaps
- **581 isolated node(s):** `branch-name.sh script`, `$schema`, `collection`, `sourceRoot`, `deleteOutDir` (+576 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **37 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `scripts` connect `scripts` to `package.json`?**
  _High betweenness centrality (0.091) - this node is a cross-community bridge._
- **Why does `build()` connect `scripts` to `S3StorageProvider`?**
  _High betweenness centrality (0.091) - this node is a cross-community bridge._
- **What connects `branch-name.sh script`, `$schema`, `collection` to the rest of the system?**
  _581 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `S3StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.05084745762711865 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._
- **Should `scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._
- **Should `me.controller.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1437908496732026 - nodes in this community are weakly interconnected._