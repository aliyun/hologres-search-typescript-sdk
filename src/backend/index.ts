// Backend module exports

// Connection module
export { HoloConnect } from './connection';

// Database module
export { HoloDB } from './database';

// Table module
export { HoloTable, type VectorIndexConfig } from './table';

// Query module
export { QueryBuilder } from './query';

// Filter module
export {
  LogicalOperator,
  FilterExpression,
  Filter,
  AndFilter,
  OrFilter,
  NotFilter,
  TextSearchFilter,
  type TextSearchFilterOptions,
} from './filter';

// Utils module
export {
  quoteIdentifier,
  quoteLiteral,
  buildAnalyzerParamsSql,
  buildTokenizeSql,
  buildTextSearchSql,
  type FilterParamValue,
  type FilterParams,
  type TokenizerParams,
  type TextSearchOptions,
} from './utils/sql-utils';
