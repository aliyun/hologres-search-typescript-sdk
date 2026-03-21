/**
 * SQL utility functions for Holo Search SDK.
 *
 * Contains helper functions for building SQL queries.
 */

import { SqlError } from '../../exceptions';
import type {
  PinyinFilterParamType,
  TextFilterType,
  TextSearchModeType,
  TextSearchOperatorType,
  TokenizerType,
} from '../../types';

// =============================================================================
// Type definitions for filter parameters
// =============================================================================

/**
 * Filter parameter value types for different filter types.
 */
export type FilterParamValue =
  | boolean // for lowercase, removepunct
  | string // for stop (single word), stemmer, removepunct (mode)
  | number // for length
  | string[] // for stop (word list)
  | Partial<Record<PinyinFilterParamType, number | boolean>>; // for pinyin

/**
 * Filter parameters map type.
 * Uses Map to preserve insertion order (equivalent to Python's OrderedDict).
 */
export type FilterParams = Map<TextFilterType, FilterParamValue>;

/**
 * Tokenizer parameters type.
 */
export type TokenizerParams = Record<string, string | number | boolean>;

/**
 * Options for text search.
 */
export type TextSearchOptions = Record<string, string | number | boolean | undefined>;

// =============================================================================
// SQL Escaping Utilities
// =============================================================================

/**
 * Quote a SQL identifier (table name, column name, etc.).
 * Wraps the identifier in double quotes and escapes any internal double quotes.
 *
 * @param name - The identifier to quote
 * @returns The quoted identifier
 *
 * @example
 * quoteIdentifier('column_name') // returns '"column_name"'
 * quoteIdentifier('table"name')  // returns '"table""name"'
 */
export function quoteIdentifier(name: string): string {
  // Escape internal double quotes by doubling them
  const escaped = name.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Quote a SQL literal value (string).
 * Wraps the value in single quotes and escapes any internal single quotes.
 *
 * @param value - The string value to quote
 * @returns The quoted literal
 *
 * @example
 * quoteLiteral('hello')     // returns "'hello'"
 * quoteLiteral("it's")      // returns "'it''s'"
 */
export function quoteLiteral(value: string): string {
  // Escape internal single quotes by doubling them
  const escaped = value.replace(/'/g, "''");
  return `'${escaped}'`;
}

// =============================================================================
// Analyzer Parameters Builder
// =============================================================================

/**
 * Build the analyzer parameters SQL string for tokenization.
 *
 * @param tokenizer - The tokenizer type
 * @param tokenizerParams - Optional tokenizer-specific parameters
 * @param filterParams - Optional filter parameters (Map to preserve order)
 * @returns The formatted analyzer_params JSON string, or null if not needed
 *
 * @throws SqlError if invalid filter parameter types are provided
 */
export function buildAnalyzerParamsSql(
  tokenizer?: TokenizerType,
  tokenizerParams?: TokenizerParams,
  filterParams?: FilterParams,
): string | null {
  if (tokenizer === undefined || (tokenizerParams === undefined && filterParams === undefined)) {
    return null;
  }

  // Build tokenizer parameters
  const tokenizerParamsParts: string[] = [`"type":${quoteIdentifier(tokenizer)}`];

  if (tokenizerParams) {
    for (const [key, value] of Object.entries(tokenizerParams)) {
      if (typeof value === 'string') {
        tokenizerParamsParts.push(`${quoteIdentifier(key)}: ${quoteIdentifier(value)}`);
      } else {
        // For numbers and booleans, use the value directly
        tokenizerParamsParts.push(`${quoteIdentifier(key)}: ${value}`);
      }
    }
  }

  let analyzerParams = `"tokenizer": {${tokenizerParamsParts.join(', ')}}`;

  // Build filter parameters
  if (filterParams && filterParams.size > 0) {
    const filterParamsParts: string[] = [];

    for (const [key, value] of filterParams) {
      switch (key) {
        case 'lowercase':
          if (typeof value === 'boolean') {
            if (value) {
              filterParamsParts.push('"lowercase"');
            }
          } else {
            throw new SqlError("Invalid value type for filter parameter 'lowercase'");
          }
          break;

        case 'stop':
          if (Array.isArray(value)) {
            const stopWords = value.map((word) => quoteIdentifier(word)).join(', ');
            filterParamsParts.push(`{"type": "stop", "stop_words":[${stopWords}]}`);
          } else if (typeof value === 'string') {
            filterParamsParts.push(`{"type": "stop", "stop_words":[${quoteIdentifier(value)}]}`);
          } else {
            throw new SqlError("Invalid value type for filter parameter 'stop'");
          }
          break;

        case 'stemmer':
          if (typeof value === 'string') {
            filterParamsParts.push(`{"type": "stemmer", "language":${quoteIdentifier(value)}}`);
          } else {
            throw new SqlError("Invalid value type for filter parameter 'stemmer'");
          }
          break;

        case 'length':
          if (typeof value === 'number') {
            filterParamsParts.push(`{"type": "length", "max":${value}}`);
          } else {
            throw new SqlError("Invalid value type for filter parameter 'length'");
          }
          break;

        case 'removepunct':
          if (typeof value === 'boolean') {
            if (value) {
              filterParamsParts.push('"removepunct"');
            }
          } else if (typeof value === 'string') {
            filterParamsParts.push(`{"type": "removepunct", "mode":${quoteIdentifier(value)}}`);
          } else {
            throw new SqlError("Invalid value type for filter parameter 'removepunct'");
          }
          break;

        case 'pinyin':
          if (typeof value === 'object' && !Array.isArray(value)) {
            const pinyinParamsParts: string[] = [];
            for (const [k, v] of Object.entries(value)) {
              pinyinParamsParts.push(`${quoteIdentifier(k)}: ${v}`);
            }
            filterParamsParts.push(`{"type": "pinyin", ${pinyinParamsParts.join(', ')}}`);
          } else {
            throw new SqlError("Invalid value type for filter parameter 'pinyin'");
          }
          break;

        default:
          throw new SqlError(`Invalid filter parameter: ${key}`);
      }
    }

    if (filterParamsParts.length > 0) {
      analyzerParams += `, "filter": [${filterParamsParts.join(', ')}]`;
    }
  }

  return `'{${analyzerParams}}'`;
}

// =============================================================================
// TOKENIZE SQL Builder
// =============================================================================

/**
 * Build the TOKENIZE SQL function call.
 *
 * @param options - Tokenize options
 * @param options.column - Column name to tokenize (mutually exclusive with text)
 * @param options.text - Text string to tokenize (mutually exclusive with column)
 * @param options.tokenizer - The tokenizer type
 * @param options.tokenizerParams - Optional tokenizer-specific parameters
 * @param options.filterParams - Optional filter parameters
 * @returns The TOKENIZE SQL string
 *
 * @throws SqlError if neither or both column and text are specified
 *
 * @example
 * // Tokenize a column
 * buildTokenizeSql({ column: 'content', tokenizer: 'jieba' })
 * // returns: TOKENIZE(content, 'jieba')
 *
 * // Tokenize a text string
 * buildTokenizeSql({ text: 'hello world', tokenizer: 'standard' })
 * // returns: TOKENIZE('hello world', 'standard')
 */
export function buildTokenizeSql(options: {
  column?: string;
  text?: string;
  tokenizer: TokenizerType;
  tokenizerParams?: TokenizerParams;
  filterParams?: FilterParams;
}): string {
  const { column, text, tokenizer, tokenizerParams, filterParams } = options;

  if (column === undefined && text === undefined) {
    throw new SqlError('Either column or text must be specified.');
  }
  if (column !== undefined && text !== undefined) {
    throw new SqlError('Only one of column or text can be specified.');
  }

  const analyzerParams = buildAnalyzerParamsSql(tokenizer, tokenizerParams, filterParams);

  // Determine the search data: column name (unquoted) or text literal (quoted)
  const searchData = column !== undefined ? column : quoteLiteral(text as string);

  if (analyzerParams) {
    return `TOKENIZE(${searchData}, ${quoteLiteral(tokenizer)}, ${analyzerParams})`;
  } else {
    return `TOKENIZE(${searchData}, ${quoteLiteral(tokenizer)})`;
  }
}

// =============================================================================
// TEXT_SEARCH SQL Builder
// =============================================================================

/**
 * Build the TEXT_SEARCH SQL function call.
 *
 * @param options - Text search options
 * @param options.column - Column name to search
 * @param options.expression - Search expression
 * @param options.mode - Optional search mode
 * @param options.operator - Optional search operator (AND/OR)
 * @param options.tokenizer - Optional tokenizer type
 * @param options.tokenizerParams - Optional tokenizer-specific parameters
 * @param options.filterParams - Optional filter parameters
 * @param options.searchOptions - Optional additional search options
 * @returns The TEXT_SEARCH SQL string
 *
 * @example
 * buildTextSearchSql({
 *   column: 'content',
 *   expression: 'hello world',
 *   mode: 'match',
 *   operator: 'AND',
 *   tokenizer: 'jieba'
 * })
 * // returns: TEXT_SEARCH(content, 'hello world', mode => 'match', operator => 'AND', tokenizer => 'jieba')
 */
export function buildTextSearchSql(options: {
  column: string;
  expression: string;
  mode?: TextSearchModeType;
  operator?: TextSearchOperatorType;
  tokenizer?: TokenizerType;
  tokenizerParams?: TokenizerParams;
  filterParams?: FilterParams;
  searchOptions?: TextSearchOptions;
}): string {
  const {
    column,
    expression,
    mode,
    operator,
    tokenizer,
    tokenizerParams,
    filterParams,
    searchOptions,
  } = options;

  const analyzerParams = buildAnalyzerParamsSql(tokenizer, tokenizerParams, filterParams);

  // Build the search SQL parts
  const searchSqlParts: string[] = [column, quoteLiteral(expression)];

  if (mode) {
    searchSqlParts.push(`mode => ${quoteLiteral(mode)}`);
  }
  if (operator) {
    searchSqlParts.push(`operator => ${quoteLiteral(operator)}`);
  }
  if (tokenizer) {
    searchSqlParts.push(`tokenizer => ${quoteLiteral(tokenizer)}`);
  }
  if (analyzerParams) {
    searchSqlParts.push(`analyzer_params => ${analyzerParams}`);
  }

  // Build options string from additional search options
  if (searchOptions) {
    let optionsStr = '';
    for (const [key, value] of Object.entries(searchOptions)) {
      if (value !== undefined && value !== null) {
        optionsStr += `${key}=${value};`;
      }
    }
    if (optionsStr.length > 0) {
      searchSqlParts.push(`options => ${quoteLiteral(optionsStr)}`);
    }
  }

  return `TEXT_SEARCH(${searchSqlParts.join(', ')})`;
}
