/**
 * Type definitions for Holo Search SDK.
 *
 * Defines common data types and structures used throughout the SDK.
 */

/**
 * Configuration for database connections.
 */
export interface ConnectionConfig {
  /** Database host address */
  host: string;
  /** Database port number */
  port: number;
  /** Database name */
  database: string;
  /** Alibaba Cloud Access Key ID */
  accessKeyId: string;
  /** Alibaba Cloud Access Key Secret */
  accessKeySecret: string;
  /** Database schema (default: "public") */
  schema?: string;
  /** Whether to enable autocommit mode (default: false) */
  autocommit?: boolean;
}

// =============================================================================
// Type aliases used for Vector Search
// =============================================================================

/**
 * Distance calculation type for vector search.
 */
export type DistanceType = 'Euclidean' | 'InnerProduct' | 'Cosine';

/**
 * Base quantization type for vector storage.
 */
export type BaseQuantizationType = 'sq8' | 'sq8_uniform' | 'fp16' | 'fp32' | 'rabitq';

/**
 * Precise quantization type for vector storage.
 */
export type PreciseQuantizationType = 'sq8' | 'sq8_uniform' | 'fp16' | 'fp32';

/**
 * Precise IO type for vector operations.
 */
export type PreciseIOType = 'block_memory_io' | 'reader_io';

/**
 * Mapping of distance types to their corresponding SQL function names.
 */
export const VectorSearchFunction: Record<DistanceType, string> = {
  Euclidean: 'approx_euclidean_distance',
  InnerProduct: 'approx_inner_product_distance',
  Cosine: 'approx_cosine_distance',
};

// =============================================================================
// Type aliases used for Text Search
// =============================================================================

/**
 * Tokenizer type for text search.
 */
export type TokenizerType =
  | 'jieba'
  | 'ik'
  | 'icu'
  | 'whitespace'
  | 'standard'
  | 'keyword'
  | 'simple'
  | 'ngram'
  | 'pinyin';

/**
 * Text filter type for text search preprocessing.
 */
export type TextFilterType =
  | 'lowercase'
  | 'stop'
  | 'stemmer'
  | 'length'
  | 'removepunct'
  | 'pinyin';

/**
 * Text search mode type.
 */
export type TextSearchModeType = 'match' | 'phrase' | 'natural_language' | 'term';

/**
 * Text search operator type for combining search conditions.
 */
export type TextSearchOperatorType = 'AND' | 'OR';

/**
 * Pinyin filter parameter type for Chinese text processing.
 */
export type PinyinFilterParamType =
  | 'keep_first_letter'
  | 'keep_separate_first_letter'
  | 'keep_full_pinyin'
  | 'keep_joined_full_pinyin'
  | 'keep_none_chinese'
  | 'keep_none_chinese_together'
  | 'none_chinese_pinyin_tokenize'
  | 'keep_original'
  | 'limit_first_letter_length'
  | 'lowercase'
  | 'trim_whitespace'
  | 'keep_none_chinese_in_first_letter'
  | 'keep_none_chinese_in_joined_full_pinyin'
  | 'remove_duplicated_term'
  | 'ignore_pinyin_offset'
  | 'fixed_pinyin_offset'
  | 'keep_separate_chinese';
