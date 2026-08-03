# Graph Report - noom-backend  (2026-08-03)

## Corpus Check
- 100 files · ~45,239 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 576 nodes · 936 edges · 58 communities (26 shown, 32 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 4 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a86d83c7`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.module.ts
- ratelimit.guard.ts
- users.service.ts
- StorageProvider
- videos.ts
- dependencies
- scripts
- auth.module.ts
- compilerOptions
- app.e2e-spec.ts
- health.service.ts
- exclude
- AllExceptionsFilter
- devDependencies
- nest-cli.json
- ids.ts
- auth.config.ts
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

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 22 edges
2. `scripts` - 20 edges
3. `Database` - 17 edges
4. `StorageProvider` - 17 edges
5. `S3StorageProvider` - 16 edges
6. `SessionUser` - 13 edges
7. `RateLimitService` - 13 edges
8. `UsersService` - 11 edges
9. `Noom API` - 11 edges
10. `AuthService` - 10 edges

## Surprising Connections (you probably didn't know these)
- `build()` --references--> `test`  [EXTRACTED]
  src/health/health.controller.spec.ts → package.json
- `fakeDatabase` --references--> `Database`  [EXTRACTED]
  test/fake-db.ts → src/db/database.module.ts
- `createAuth()` --indirect_call--> `hashPassword()`  [INFERRED]
  src/auth/auth.config.ts → src/auth/password.ts
- `createAuth()` --indirect_call--> `verifyPassword()`  [INFERRED]
  src/auth/auth.config.ts → src/auth/password.ts
- `createAuth()` --calls--> `ensureUserProfile()`  [EXTRACTED]
  src/auth/auth.config.ts → src/users/user-profile.repository.ts

## Import Cycles
- None detected.

## Communities (58 total, 32 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.05
Nodes (35): AppController, Controller, Get, AuthModule, Global, Module, CommonModule, Global (+27 more)

### Community 1 - "ratelimit.guard.ts"
Cohesion: 0.10
Nodes (15): getClientIp(), header(), RATE_LIMIT_KEY, RateLimitOptions, RateLimitScope, RateLimitGuard, ContextInput, Injectable (+7 more)

### Community 2 - "users.service.ts"
Cohesion: 0.07
Nodes (35): Body, SessionUser, COMMENT_REACTIONS, CommentReaction, QUOTAS, RECORDING, Database, DRIZZLE (+27 more)

### Community 3 - "StorageProvider"
Cohesion: 0.07
Nodes (16): isNotFound(), S3StorageOptions, S3StorageProvider, OPTIONS, Injectable, MAX_PARTS, PART_SIZE, PART_URL_TTL_SEC (+8 more)

### Community 4 - "videos.ts"
Cohesion: 0.12
Nodes (21): APP_STATE_ID, appState, uploadReservations, account, session, authTables, user, verification (+13 more)

### Community 5 - "dependencies"
Cohesion: 0.06
Nodes (33): @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, better-auth, drizzle-orm, helmet, @nestjs/common, @nestjs/config, @nestjs/core (+25 more)

### Community 6 - "scripts"
Cohesion: 0.07
Nodes (29): author, description, engines, node, license, name, private, scripts (+21 more)

### Community 7 - "auth.module.ts"
Cohesion: 0.10
Nodes (22): All, Req, Auth, AUTH_BASE_PATH, AUTH_INSTANCE, REQUEST_USER_KEY, AuthController, Controller (+14 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+14 more)

### Community 9 - "app.e2e-spec.ts"
Cohesion: 0.11
Nodes (20): AppModule, Module, logger, configureApp(), createExpressApp(), installBodyParsers(), LoggingInterceptor, statusOf() (+12 more)

### Community 10 - "health.service.ts"
Cohesion: 0.15
Nodes (13): HealthController, LivenessReport, DEGRADED, OK, Controller, Get, HttpCode, Res (+5 more)

### Community 11 - "exclude"
Cohesion: 0.20
Nodes (9): dist, node_modules, **/*.spec.ts, src/**/*, test, exclude, extends, include (+1 more)

### Community 12 - "AllExceptionsFilter"
Cohesion: 0.27
Nodes (6): Catch, AllExceptionsFilter, ErrorBody, isMachineCode(), slugify(), Injectable

### Community 13 - "devDependencies"
Cohesion: 0.22
Nodes (9): eslint, eslint-plugin-prettier, globals, devDependencies, eslint, eslint-plugin-prettier, globals, typescript-eslint (+1 more)

### Community 14 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 15 - "ids.ts"
Cohesion: 0.67
Nodes (4): generateAnonId(), generateSlug(), randomId(), SLUG_LENGTH

### Community 16 - "auth.config.ts"
Cohesion: 0.33
Nodes (10): AuthEnv, createAuth(), db, env, ARGON2_OPTIONS, ARGON2ID, hashPassword(), PASSWORD_MAX_LENGTH (+2 more)

### Community 17 - "post-commit"
Cohesion: 0.40
Nodes (4): post-commit script, GRAPHIFY_CHANGED, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 18 - "setup-bucket.ts"
Cohesion: 0.60
Nodes (4): buildCorsRules(), LIFECYCLE_RULES, main(), required()

### Community 19 - "Noom API"
Cohesion: 0.07
Nodes (26): 1. Neon — Postgres (required), 2. Backblaze B2 — object storage (required), 3. Render — hosting (required to deploy; nothing to do for local development), 4. A keep-alive pinger (required in production), 5. Sentry (optional), Architecture in five points, Authentication, Codebase map (+18 more)

### Community 20 - "post-checkout"
Cohesion: 0.50
Nodes (3): post-checkout script, GRAPHIFY_REBUILD_LOG, PYTHONHASHSEED

### Community 57 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): scripts/**/*.ts, compilerOptions, module, moduleResolution, extends, include, ./tsconfig.json

## Knowledge Gaps
- **172 isolated node(s):** `branch-name.sh script`, `$schema`, `collection`, `sourceRoot`, `deleteOutDir` (+167 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **32 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `build()` connect `scripts` to `health.service.ts`?**
  _High betweenness centrality (0.267) - this node is a cross-community bridge._
- **What connects `branch-name.sh script`, `$schema`, `collection` to the rest of the system?**
  _172 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `app.module.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05203619909502263 - nodes in this community are weakly interconnected._
- **Should `ratelimit.guard.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09747899159663866 - nodes in this community are weakly interconnected._
- **Should `users.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07467532467532467 - nodes in this community are weakly interconnected._
- **Should `StorageProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.06565656565656566 - nodes in this community are weakly interconnected._
- **Should `videos.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12100840336134454 - nodes in this community are weakly interconnected._