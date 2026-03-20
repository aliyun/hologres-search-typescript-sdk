/**
 * Hologres Search SDK for Node.js
 *
 * A TypeScript SDK for interacting with Alibaba Cloud Hologres database,
 * providing vector search and full-text search capabilities.
 */

// =============================================================================
// Main Client API
// =============================================================================

export { Client, connect } from './client';

// =============================================================================
// Types
// =============================================================================

export type {
  ConnectionConfig,
  DistanceType,
  BaseQuantizationType,
  PreciseQuantizationType,
  PreciseIOType,
  TokenizerType,
  TextFilterType,
  TextSearchModeType,
  TextSearchOperatorType,
  PinyinFilterParamType,
} from './types';

export { VectorSearchFunction } from './types';

// =============================================================================
// Exceptions
// =============================================================================

export {
  HoloSearchError,
  ConnectionError,
  QueryError,
  SqlError,
  TableError,
  type ErrorDetails,
} from './exceptions';

// =============================================================================
// Backend Modules
// =============================================================================

// Core backend classes
export { HoloConnect, HoloDB, HoloTable, QueryBuilder } from './backend';

// Table types
export type { VectorIndexConfig } from './backend';

// Filter classes
export {
  FilterExpression,
  Filter,
  AndFilter,
  OrFilter,
  NotFilter,
  TextSearchFilter,
  LogicalOperator,
  type TextSearchFilterOptions,
} from './backend';

// SQL utility functions
export {
  buildTextSearchSql,
  buildTokenizeSql,
  buildAnalyzerParamsSql,
  quoteIdentifier,
  quoteLiteral,
} from './backend';

// SQL utility types
export type {
  FilterParams,
  TokenizerParams,
  TextSearchOptions,
  FilterParamValue,
} from './backend';
