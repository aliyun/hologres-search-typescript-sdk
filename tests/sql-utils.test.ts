/**
 * Tests for SQL utility functions in Holo Search SDK.
 *
 * This module contains tests for SQL building helper functions.
 */

import { describe, it, expect } from 'vitest';
import {
  quoteIdentifier,
  quoteLiteral,
  buildAnalyzerParamsSql,
  buildTokenizeSql,
  buildTextSearchSql,
  type FilterParams,
} from '../src/backend/utils/sql-utils';
import { SqlError } from '../src/exceptions';

describe('quoteIdentifier', () => {
  it('should quote a simple identifier', () => {
    expect(quoteIdentifier('column_name')).toBe('"column_name"');
  });

  it('should escape internal double quotes', () => {
    expect(quoteIdentifier('table"name')).toBe('"table""name"');
  });

  it('should handle empty string', () => {
    expect(quoteIdentifier('')).toBe('""');
  });

  it('should handle identifier with special characters', () => {
    expect(quoteIdentifier('my-column')).toBe('"my-column"');
    expect(quoteIdentifier('column.name')).toBe('"column.name"');
  });
});

describe('quoteLiteral', () => {
  it('should quote a simple literal', () => {
    expect(quoteLiteral('hello')).toBe("'hello'");
  });

  it('should escape internal single quotes', () => {
    expect(quoteLiteral("it's")).toBe("'it''s'");
  });

  it('should handle empty string', () => {
    expect(quoteLiteral('')).toBe("''");
  });

  it('should handle multiple single quotes', () => {
    expect(quoteLiteral("it's a test's")).toBe("'it''s a test''s'");
  });
});

describe('buildAnalyzerParamsSql', () => {
  it('should return null when tokenizer is undefined', () => {
    const result = buildAnalyzerParamsSql(undefined);
    expect(result).toBeNull();
  });

  it('should return null when tokenizer params and filter params are undefined', () => {
    const result = buildAnalyzerParamsSql('jieba');
    expect(result).toBeNull();
  });

  it('should build analyzer params with tokenizer only', () => {
    const result = buildAnalyzerParamsSql('jieba', {});
    expect(result).not.toBeNull();
    expect(result).toContain('"type":"jieba"');
  });

  it('should build analyzer params with tokenizer params', () => {
    const tokenizerParams = { max_token_length: 100, mode: 'search' };
    const result = buildAnalyzerParamsSql('ik', tokenizerParams);

    expect(result).not.toBeNull();
    expect(result).toContain('"tokenizer"');
    expect(result).toContain('ik');
  });

  it('should build analyzer params with lowercase filter', () => {
    const filterParams: FilterParams = new Map([['lowercase', true]]);
    const result = buildAnalyzerParamsSql('standard', {}, filterParams);

    expect(result).not.toBeNull();
    expect(result).toContain('"filter"');
    expect(result).toContain('"lowercase"');
  });

  it('should skip lowercase filter when false', () => {
    const filterParams: FilterParams = new Map([['lowercase', false]]);
    const result = buildAnalyzerParamsSql('standard', {}, filterParams);

    // When lowercase is false, it should not add the filter
    // But we still need the tokenizer part
    expect(result).not.toBeNull();
    expect(result).toContain('"tokenizer"');
  });

  it('should build analyzer params with stop filter as list', () => {
    const filterParams: FilterParams = new Map([['stop', ['the', 'a', 'an']]]);
    const result = buildAnalyzerParamsSql('standard', {}, filterParams);

    expect(result).not.toBeNull();
    expect(result).toContain('"filter"');
    expect(result).toContain('"type": "stop"');
    expect(result).toContain('stop_words');
  });

  it('should build analyzer params with stop filter as string', () => {
    const filterParams: FilterParams = new Map([['stop', 'english']]);
    const result = buildAnalyzerParamsSql('standard', {}, filterParams);

    expect(result).not.toBeNull();
    expect(result).toContain('"filter"');
    expect(result).toContain('stop_words');
  });

  it('should build analyzer params with stemmer filter', () => {
    const filterParams: FilterParams = new Map([['stemmer', 'english']]);
    const result = buildAnalyzerParamsSql('standard', {}, filterParams);

    expect(result).not.toBeNull();
    expect(result).toContain('"filter"');
    expect(result).toContain('"type": "stemmer"');
    expect(result).toContain('language');
  });

  it('should build analyzer params with length filter', () => {
    const filterParams: FilterParams = new Map([['length', 50]]);
    const result = buildAnalyzerParamsSql('standard', {}, filterParams);

    expect(result).not.toBeNull();
    expect(result).toContain('"filter"');
    expect(result).toContain('"type": "length"');
    expect(result).toContain('"max":50');
  });

  it('should build analyzer params with removepunct filter as bool', () => {
    const filterParams: FilterParams = new Map([['removepunct', true]]);
    const result = buildAnalyzerParamsSql('standard', {}, filterParams);

    expect(result).not.toBeNull();
    expect(result).toContain('"filter"');
    expect(result).toContain('"removepunct"');
  });

  it('should skip removepunct filter when value is false', () => {
    const filterParams: FilterParams = new Map([['removepunct', false]]);
    const result = buildAnalyzerParamsSql('standard', {}, filterParams);

    // When removepunct is false, it should not add the filter entry
    expect(result).not.toBeNull();
    expect(result).toContain('"tokenizer"');
  });

  it('should build analyzer params with removepunct filter as string', () => {
    const filterParams: FilterParams = new Map([['removepunct', 'all']]);
    const result = buildAnalyzerParamsSql('standard', {}, filterParams);

    expect(result).not.toBeNull();
    expect(result).toContain('"filter"');
    expect(result).toContain('removepunct');
    expect(result).toContain('mode');
  });

  it('should build analyzer params with pinyin filter', () => {
    const filterParams: FilterParams = new Map([
      ['pinyin', { keep_first_letter: true, keep_full_pinyin: true }],
    ]);
    const result = buildAnalyzerParamsSql('pinyin', {}, filterParams);

    expect(result).not.toBeNull();
    expect(result).toContain('"filter"');
    expect(result).toContain('"type": "pinyin"');
  });

  it('should build analyzer params with multiple filters', () => {
    const filterParams: FilterParams = new Map([
      ['lowercase', true],
      ['stop', ['the', 'a']],
      ['stemmer', 'english'],
    ]);
    const result = buildAnalyzerParamsSql('standard', {}, filterParams);

    expect(result).not.toBeNull();
    expect(result).toContain('"filter"');
    expect(result).toContain('"lowercase"');
    expect(result).toContain('stop');
    expect(result).toContain('stemmer');
  });

  it('should throw SqlError for invalid lowercase type', () => {
    const filterParams: FilterParams = new Map([['lowercase', 'invalid' as unknown as boolean]]);

    expect(() => {
      buildAnalyzerParamsSql('standard', {}, filterParams);
    }).toThrow(SqlError);
  });

  it('should throw SqlError for invalid stop type', () => {
    const filterParams: FilterParams = new Map([['stop', 123 as unknown as string[]]]);

    expect(() => {
      buildAnalyzerParamsSql('standard', {}, filterParams);
    }).toThrow(SqlError);
  });

  it('should throw SqlError for invalid stemmer type', () => {
    const filterParams: FilterParams = new Map([['stemmer', 123 as unknown as string]]);

    expect(() => {
      buildAnalyzerParamsSql('standard', {}, filterParams);
    }).toThrow(SqlError);
  });

  it('should throw SqlError for invalid length type', () => {
    const filterParams: FilterParams = new Map([['length', 'invalid' as unknown as number]]);

    expect(() => {
      buildAnalyzerParamsSql('standard', {}, filterParams);
    }).toThrow(SqlError);
  });

  it('should throw SqlError for invalid removepunct type', () => {
    const filterParams: FilterParams = new Map([['removepunct', 123 as unknown as boolean]]);

    expect(() => {
      buildAnalyzerParamsSql('standard', {}, filterParams);
    }).toThrow(SqlError);
  });

  it('should throw SqlError for invalid pinyin type', () => {
    const filterParams: FilterParams = new Map([
      ['pinyin', 'invalid' as unknown as Record<string, boolean>],
    ]);

    expect(() => {
      buildAnalyzerParamsSql('pinyin', {}, filterParams);
    }).toThrow(SqlError);
  });

  it('should throw SqlError for unknown filter parameter key', () => {
    const filterParams: FilterParams = new Map([
      ['unknown_filter' as unknown as 'lowercase', true],
    ]);

    expect(() => {
      buildAnalyzerParamsSql('standard', {}, filterParams);
    }).toThrow(SqlError);
    expect(() => {
      buildAnalyzerParamsSql('standard', {}, filterParams);
    }).toThrow('Invalid filter parameter');
  });
});

describe('buildTokenizeSql', () => {
  it('should build tokenize SQL with column', () => {
    const result = buildTokenizeSql({ column: 'content', tokenizer: 'jieba' });

    expect(result).toContain('TOKENIZE');
    expect(result).toContain('content');
    expect(result).toContain("'jieba'");
  });

  it('should build tokenize SQL with text', () => {
    const result = buildTokenizeSql({ text: 'Hello world', tokenizer: 'standard' });

    expect(result).toContain('TOKENIZE');
    expect(result).toContain('Hello world');
    expect(result).toContain("'standard'");
  });

  it('should build tokenize SQL with tokenizer params', () => {
    const result = buildTokenizeSql({
      column: 'content',
      tokenizer: 'ik',
      tokenizerParams: { max_token_length: 100 },
    });

    expect(result).toContain('TOKENIZE');
  });

  it('should build tokenize SQL with filter params', () => {
    const filterParams: FilterParams = new Map([['lowercase', true]]);
    const result = buildTokenizeSql({
      column: 'content',
      tokenizer: 'standard',
      filterParams,
    });

    expect(result).toContain('TOKENIZE');
  });

  it('should throw SqlError when neither column nor text is specified', () => {
    expect(() => {
      buildTokenizeSql({ tokenizer: 'jieba' });
    }).toThrow(SqlError);
    expect(() => {
      buildTokenizeSql({ tokenizer: 'jieba' });
    }).toThrow('Either column or text must be specified');
  });

  it('should throw SqlError when both column and text are specified', () => {
    expect(() => {
      buildTokenizeSql({ column: 'content', text: 'Hello', tokenizer: 'jieba' });
    }).toThrow(SqlError);
    expect(() => {
      buildTokenizeSql({ column: 'content', text: 'Hello', tokenizer: 'jieba' });
    }).toThrow('Only one of column or text can be specified');
  });

  it('should require tokenizer parameter (not optional)', () => {
    // This test verifies that tokenizer is now a required parameter.
    // TypeScript will enforce this at compile time, but we test the runtime behavior.
    const result = buildTokenizeSql({ column: 'content', tokenizer: 'standard' });

    expect(result).toContain('TOKENIZE');
    expect(result).toContain("'standard'");
  });
});

describe('buildTextSearchSql', () => {
  it('should build basic text search SQL', () => {
    const result = buildTextSearchSql({ column: 'content', expression: 'search term' });

    expect(result).toContain('TEXT_SEARCH');
    expect(result).toContain('content');
    expect(result).toContain('search term');
  });

  it('should build text search SQL with mode', () => {
    const result = buildTextSearchSql({
      column: 'content',
      expression: 'search term',
      mode: 'phrase',
    });

    expect(result).toContain('TEXT_SEARCH');
    expect(result).toContain("mode => 'phrase'");
  });

  it('should build text search SQL with operator', () => {
    const result = buildTextSearchSql({
      column: 'content',
      expression: 'search term',
      operator: 'AND',
    });

    expect(result).toContain('TEXT_SEARCH');
    expect(result).toContain("operator => 'AND'");
  });

  it('should build text search SQL with tokenizer', () => {
    const result = buildTextSearchSql({
      column: 'content',
      expression: 'search term',
      tokenizer: 'jieba',
    });

    expect(result).toContain('TEXT_SEARCH');
    expect(result).toContain("tokenizer => 'jieba'");
  });

  it('should build text search SQL with tokenizer params', () => {
    const result = buildTextSearchSql({
      column: 'content',
      expression: 'search term',
      tokenizer: 'ik',
      tokenizerParams: { max_token_length: 100 },
    });

    expect(result).toContain('TEXT_SEARCH');
  });

  it('should build text search SQL with filter params', () => {
    const filterParams: FilterParams = new Map([['lowercase', true]]);
    const result = buildTextSearchSql({
      column: 'content',
      expression: 'search term',
      tokenizer: 'standard',
      tokenizerParams: {},
      filterParams,
    });

    expect(result).toContain('TEXT_SEARCH');
    expect(result).toContain('analyzer_params');
  });

  it('should build text search SQL with options', () => {
    const result = buildTextSearchSql({
      column: 'content',
      expression: 'search term',
      searchOptions: { slop: 2, boost: 1.5 },
    });

    expect(result).toContain('TEXT_SEARCH');
    expect(result).toContain('options');
  });

  it('should build comprehensive text search SQL', () => {
    const filterParams: FilterParams = new Map([
      ['lowercase', true],
      ['stop', ['the', 'a']],
    ]);
    const result = buildTextSearchSql({
      column: 'content',
      expression: 'search term',
      mode: 'natural_language',
      operator: 'OR',
      tokenizer: 'jieba',
      tokenizerParams: { mode: 'search' },
      filterParams,
      searchOptions: { slop: 2 },
    });

    expect(result).toContain('TEXT_SEARCH');
    expect(result).toContain('mode');
    expect(result).toContain('operator');
    expect(result).toContain('tokenizer');
  });

  it('should skip options with undefined values', () => {
    const result = buildTextSearchSql({
      column: 'content',
      expression: 'search term',
      searchOptions: { slop: 2, boost: undefined },
    });

    expect(result).toContain('TEXT_SEARCH');
    expect(result).toContain('slop=2');
    expect(result).not.toContain('boost=undefined');
  });

  it('should not include options when all option values are undefined/null', () => {
    const result = buildTextSearchSql({
      column: 'content',
      expression: 'search term',
      searchOptions: { slop: undefined, boost: undefined },
    });

    expect(result).toContain('TEXT_SEARCH');
    expect(result).not.toContain('options');
  });
});
