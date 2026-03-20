/**
 * Tests for module exports in Holo Search SDK.
 *
 * This module verifies that all public APIs are correctly exported
 * from the main entry point.
 */

import { describe, it, expect } from 'vitest';
import * as HoloSearch from '../src/index';

describe('Module Exports', () => {
  describe('Main Client API', () => {
    it('should export Client class', () => {
      expect(HoloSearch.Client).toBeDefined();
      expect(typeof HoloSearch.Client).toBe('function');
    });

    it('should export connect factory function', () => {
      expect(HoloSearch.connect).toBeDefined();
      expect(typeof HoloSearch.connect).toBe('function');
    });

    it('should be able to instantiate Client', () => {
      const config = {
        host: 'localhost',
        port: 5432,
        database: 'test_db',
        accessKeyId: 'test_key',
        accessKeySecret: 'test_secret',
      };
      const client = new HoloSearch.Client(config);
      expect(client).toBeInstanceOf(HoloSearch.Client);
    });
  });

  describe('Exception Classes', () => {
    it('should export HoloSearchError', () => {
      expect(HoloSearch.HoloSearchError).toBeDefined();
      expect(typeof HoloSearch.HoloSearchError).toBe('function');
    });

    it('should export ConnectionError', () => {
      expect(HoloSearch.ConnectionError).toBeDefined();
      expect(typeof HoloSearch.ConnectionError).toBe('function');
    });

    it('should export QueryError', () => {
      expect(HoloSearch.QueryError).toBeDefined();
      expect(typeof HoloSearch.QueryError).toBe('function');
    });

    it('should export SqlError', () => {
      expect(HoloSearch.SqlError).toBeDefined();
      expect(typeof HoloSearch.SqlError).toBe('function');
    });

    it('should export TableError', () => {
      expect(HoloSearch.TableError).toBeDefined();
      expect(typeof HoloSearch.TableError).toBe('function');
    });

    it('should be able to instantiate exception classes', () => {
      const holoError = new HoloSearch.HoloSearchError('test');
      const connError = new HoloSearch.ConnectionError('test');
      const queryError = new HoloSearch.QueryError('test');
      const sqlError = new HoloSearch.SqlError('test');
      const tableError = new HoloSearch.TableError('test');

      expect(holoError).toBeInstanceOf(HoloSearch.HoloSearchError);
      expect(connError).toBeInstanceOf(HoloSearch.ConnectionError);
      expect(queryError).toBeInstanceOf(HoloSearch.QueryError);
      expect(sqlError).toBeInstanceOf(HoloSearch.SqlError);
      expect(tableError).toBeInstanceOf(HoloSearch.TableError);
    });

    it('should have correct inheritance for exception classes', () => {
      const connError = new HoloSearch.ConnectionError('test');
      const queryError = new HoloSearch.QueryError('test');
      const sqlError = new HoloSearch.SqlError('test');
      const tableError = new HoloSearch.TableError('test');

      expect(connError).toBeInstanceOf(HoloSearch.HoloSearchError);
      expect(queryError).toBeInstanceOf(HoloSearch.HoloSearchError);
      expect(sqlError).toBeInstanceOf(HoloSearch.HoloSearchError);
      expect(tableError).toBeInstanceOf(HoloSearch.HoloSearchError);
    });
  });

  describe('Backend Classes', () => {
    it('should export HoloConnect', () => {
      expect(HoloSearch.HoloConnect).toBeDefined();
      expect(typeof HoloSearch.HoloConnect).toBe('function');
    });

    it('should export HoloDB', () => {
      expect(HoloSearch.HoloDB).toBeDefined();
      expect(typeof HoloSearch.HoloDB).toBe('function');
    });

    it('should export HoloTable', () => {
      expect(HoloSearch.HoloTable).toBeDefined();
      expect(typeof HoloSearch.HoloTable).toBe('function');
    });

    it('should export QueryBuilder', () => {
      expect(HoloSearch.QueryBuilder).toBeDefined();
      expect(typeof HoloSearch.QueryBuilder).toBe('function');
    });
  });

  describe('Filter Classes and Functions', () => {
    it('should export FilterExpression', () => {
      expect(HoloSearch.FilterExpression).toBeDefined();
      expect(typeof HoloSearch.FilterExpression).toBe('function');
    });

    it('should export Filter factory function', () => {
      expect(HoloSearch.Filter).toBeDefined();
      expect(typeof HoloSearch.Filter).toBe('function');
    });

    it('should export AndFilter factory function', () => {
      expect(HoloSearch.AndFilter).toBeDefined();
      expect(typeof HoloSearch.AndFilter).toBe('function');
    });

    it('should export OrFilter factory function', () => {
      expect(HoloSearch.OrFilter).toBeDefined();
      expect(typeof HoloSearch.OrFilter).toBe('function');
    });

    it('should export NotFilter factory function', () => {
      expect(HoloSearch.NotFilter).toBeDefined();
      expect(typeof HoloSearch.NotFilter).toBe('function');
    });

    it('should export TextSearchFilter factory function', () => {
      expect(HoloSearch.TextSearchFilter).toBeDefined();
      expect(typeof HoloSearch.TextSearchFilter).toBe('function');
    });

    it('should export LogicalOperator enum', () => {
      expect(HoloSearch.LogicalOperator).toBeDefined();
      expect(HoloSearch.LogicalOperator.AND).toBe('AND');
      expect(HoloSearch.LogicalOperator.OR).toBe('OR');
    });

    it('should be able to create filter instances', () => {
      const filter1 = HoloSearch.Filter('age > 18');
      const filter2 = HoloSearch.AndFilter('a = 1', 'b = 2');
      const filter3 = HoloSearch.OrFilter('x = 1', 'y = 2');
      const filter4 = HoloSearch.NotFilter('deleted = true');
      const filter5 = HoloSearch.TextSearchFilter('content', 'query', 0.5);

      expect(filter1).toBeInstanceOf(HoloSearch.FilterExpression);
      expect(filter2).toBeInstanceOf(HoloSearch.FilterExpression);
      expect(filter3).toBeInstanceOf(HoloSearch.FilterExpression);
      expect(filter4).toBeInstanceOf(HoloSearch.FilterExpression);
      expect(filter5).toBeInstanceOf(HoloSearch.FilterExpression);
    });
  });

  describe('SQL Utility Functions', () => {
    it('should export buildTextSearchSql', () => {
      expect(HoloSearch.buildTextSearchSql).toBeDefined();
      expect(typeof HoloSearch.buildTextSearchSql).toBe('function');
    });

    it('should export buildTokenizeSql', () => {
      expect(HoloSearch.buildTokenizeSql).toBeDefined();
      expect(typeof HoloSearch.buildTokenizeSql).toBe('function');
    });

    it('should export buildAnalyzerParamsSql', () => {
      expect(HoloSearch.buildAnalyzerParamsSql).toBeDefined();
      expect(typeof HoloSearch.buildAnalyzerParamsSql).toBe('function');
    });

    it('should export quoteIdentifier', () => {
      expect(HoloSearch.quoteIdentifier).toBeDefined();
      expect(typeof HoloSearch.quoteIdentifier).toBe('function');
    });

    it('should export quoteLiteral', () => {
      expect(HoloSearch.quoteLiteral).toBeDefined();
      expect(typeof HoloSearch.quoteLiteral).toBe('function');
    });

    it('should be able to use quoteIdentifier', () => {
      const result = HoloSearch.quoteIdentifier('column_name');
      expect(result).toBe('"column_name"');
    });

    it('should be able to use quoteLiteral', () => {
      const result = HoloSearch.quoteLiteral('value');
      expect(result).toBe("'value'");
    });

    it('should be able to use buildTextSearchSql', () => {
      const result = HoloSearch.buildTextSearchSql({
        column: 'content',
        expression: 'search term',
      });
      expect(result).toContain('TEXT_SEARCH');
    });

    it('should be able to use buildTokenizeSql', () => {
      const result = HoloSearch.buildTokenizeSql({
        column: 'content',
        tokenizer: 'jieba',
      });
      expect(result).toContain('TOKENIZE');
    });
  });

  describe('Types and Constants', () => {
    it('should export VectorSearchFunction constant', () => {
      expect(HoloSearch.VectorSearchFunction).toBeDefined();
      expect(typeof HoloSearch.VectorSearchFunction).toBe('object');
    });

    it('should have correct VectorSearchFunction mappings', () => {
      expect(HoloSearch.VectorSearchFunction['Euclidean']).toBe('approx_euclidean_distance');
      expect(HoloSearch.VectorSearchFunction['InnerProduct']).toBe('approx_inner_product_distance');
      expect(HoloSearch.VectorSearchFunction['Cosine']).toBe('approx_cosine_distance');
    });
  });

  describe('Export Completeness', () => {
    it('should have all expected top-level exports', () => {
      const expectedExports = [
        // Main Client API
        'Client',
        'connect',
        // Types
        'VectorSearchFunction',
        // Exceptions
        'HoloSearchError',
        'ConnectionError',
        'QueryError',
        'SqlError',
        'TableError',
        // Backend
        'HoloConnect',
        'HoloDB',
        'HoloTable',
        'QueryBuilder',
        // Filters
        'FilterExpression',
        'Filter',
        'AndFilter',
        'OrFilter',
        'NotFilter',
        'TextSearchFilter',
        'LogicalOperator',
        // SQL Utils
        'buildTextSearchSql',
        'buildTokenizeSql',
        'buildAnalyzerParamsSql',
        'quoteIdentifier',
        'quoteLiteral',
      ];

      for (const exportName of expectedExports) {
        expect(HoloSearch).toHaveProperty(exportName);
      }
    });
  });
});
