# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.4.1] - 2026-03-20

### Added
- Complete TypeScript rewrite of the Hologres Search SDK
- Full type definitions with 30+ exported types for type safety and IDE intellisense
- Async/await API for all database operations
- ESM and CommonJS dual-format package output
- Connection pooling via `pg.Pool` (replacing single connections)
- `Symbol.asyncDispose` support for automatic resource cleanup (`await using`)
- Chainable filter API with `.and()`, `.or()`, `.not()` methods
- TypeScript declaration files (.d.ts) for consumer type checking
- Vitest-based test suite
- ESLint + Prettier code quality tooling

### Changed
- **BREAKING**: Runtime changed from Python to Node.js (>=18.0.0)
- **BREAKING**: Package manager changed from pip to npm
- **BREAKING**: All method names changed from snake_case to camelCase:
  - `set_vector_index()` → `setVectorIndex()`
  - `search_vector()` → `searchVector()`
  - `create_text_index()` → `createTextIndex()`
  - `search_text()` → `searchText()`
  - `insert_one()` → `insertOne()`
  - `insert_multi()` → `insertMulti()`
  - `upsert_one()` → `upsertOne()`
  - (and all other methods follow the same pattern)
- **BREAKING**: Filter composition changed from operator overloading (`&`, `|`, `~`) to method calls (`.and()`, `.or()`, `.not()`)
- **BREAKING**: Connection config property names changed:
  - `access_key_id` → `accessKeyId`
  - `access_key_secret` → `accessKeySecret`
- **BREAKING**: All database operation methods now return Promises (async)
- Database driver changed from `psycopg` to `pg` (node-postgres)
- Build system changed from setuptools to tsup
- Test framework changed from pytest to Vitest

### Removed
- Python runtime dependency
- numpy dependency (vectors represented as `number[]`)
- psycopg dependency (replaced by pg)

### Unchanged
- All Hologres-specific SQL generation logic (vector index, full-text search, TEXT_SEARCH, TOKENIZE functions)
- Core API design and class hierarchy (Client → HoloDB → HoloTable → QueryBuilder)
- Support for all 9 tokenizer types and 3 distance metrics
- INSERT OVERWRITE and ON CONFLICT upsert support
