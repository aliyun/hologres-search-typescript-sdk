/**
 * Tests for filter module in Holo Search SDK.
 *
 * This module contains tests for filter expression classes.
 */

import { describe, it, expect } from 'vitest';
import {
  FilterExpression,
  LogicalOperator,
  Filter,
  AndFilter,
  OrFilter,
  NotFilter,
  TextSearchFilter,
} from '../src/backend/filter';
import { SqlError } from '../src/exceptions';

describe('FilterExpression', () => {
  describe('initialization', () => {
    it('should initialize with string condition', () => {
      const condition = 'age > 18';
      const filterExpr = new FilterExpression(condition);

      expect(filterExpr.condition).toBe(condition);
      expect(filterExpr.operator).toBeNull();
      expect(filterExpr.left).toBeNull();
      expect(filterExpr.right).toBeNull();
      expect(filterExpr.isNegated).toBe(false);
    });

    it('should initialize with empty string as null condition', () => {
      const filterExpr = new FilterExpression('');

      expect(filterExpr.condition).toBeNull();
    });
  });

  describe('and() method', () => {
    it('should combine two filters with AND operator', () => {
      const filter1 = new FilterExpression('age > 18');
      const filter2 = new FilterExpression("status = 'active'");

      const result = filter1.and(filter2);

      expect(result.operator).toBe(LogicalOperator.AND);
      expect(result.left).toBe(filter1);
      expect(result.right).toBe(filter2);
      expect(result.condition).toBeNull();
    });
  });

  describe('or() method', () => {
    it('should combine two filters with OR operator', () => {
      const filter1 = new FilterExpression('premium = true');
      const filter2 = new FilterExpression('vip = true');

      const result = filter1.or(filter2);

      expect(result.operator).toBe(LogicalOperator.OR);
      expect(result.left).toBe(filter1);
      expect(result.right).toBe(filter2);
      expect(result.condition).toBeNull();
    });
  });

  describe('not() method', () => {
    it('should negate the filter expression', () => {
      const filterExpr = new FilterExpression('deleted = true');

      const result = filterExpr.not();

      expect(result.isNegated).toBe(true);
      expect(result.condition).toBe('deleted = true');
    });

    it('should handle double negation', () => {
      const filterExpr = new FilterExpression('active = true');

      const result = filterExpr.not().not();

      expect(result.isNegated).toBe(false);
    });
  });

  describe('toSql()', () => {
    it('should convert simple condition to SQL', () => {
      const filterExpr = new FilterExpression('age > 18');

      const sql = filterExpr.toSql();

      expect(sql).toBe('age > 18');
    });

    it('should convert AND expression to SQL', () => {
      const filter1 = new FilterExpression('age > 18');
      const filter2 = new FilterExpression("status = 'active'");
      const combined = filter1.and(filter2);

      const sql = combined.toSql();

      expect(sql).toContain('AND');
      expect(sql).toContain('(');
      expect(sql).toContain(')');
      expect(sql).toBe("(age > 18) AND (status = 'active')");
    });

    it('should convert OR expression to SQL', () => {
      const filter1 = new FilterExpression('premium = true');
      const filter2 = new FilterExpression('vip = true');
      const combined = filter1.or(filter2);

      const sql = combined.toSql();

      expect(sql).toContain('OR');
      expect(sql).toBe('(premium = true) OR (vip = true)');
    });

    it('should convert NOT expression to SQL', () => {
      const filterExpr = new FilterExpression('deleted = true');
      const negated = filterExpr.not();

      const sql = negated.toSql();

      expect(sql).toContain('NOT');
      expect(sql).toBe('NOT (deleted = true)');
    });

    it('should convert complex expression to SQL', () => {
      const filter1 = new FilterExpression('age > 18');
      const filter2 = new FilterExpression("status = 'active'");
      const filter3 = new FilterExpression('premium = true');

      const combined = filter1.and(filter2).or(filter3);

      const sql = combined.toSql();

      expect(sql).toContain('AND');
      expect(sql).toContain('OR');
    });

    it('should convert empty condition to 1=1', () => {
      const filterExpr = new FilterExpression('');

      const sql = filterExpr.toSql();

      expect(sql).toBe('1=1');
    });
  });

  describe('toString()', () => {
    it('should return debug string representation', () => {
      const filterExpr = new FilterExpression('age > 18');

      const str = filterExpr.toString();

      expect(str).toBe('FilterExpression(age > 18)');
    });
  });
});

describe('Filter factory function', () => {
  it('should create FilterExpression instance', () => {
    const filterObj = Filter('age > 18');

    expect(filterObj).toBeInstanceOf(FilterExpression);
    expect(filterObj.condition).toBe('age > 18');
  });

  it('should support and() method', () => {
    const filter1 = Filter('age > 18');
    const filter2 = Filter("status = 'active'");

    const result = filter1.and(filter2);

    expect(result.operator).toBe(LogicalOperator.AND);
  });

  it('should support or() method', () => {
    const filter1 = Filter('premium = true');
    const filter2 = Filter('vip = true');

    const result = filter1.or(filter2);

    expect(result.operator).toBe(LogicalOperator.OR);
  });

  it('should support not() method', () => {
    const filterObj = Filter('deleted = true');

    const result = filterObj.not();

    expect(result.isNegated).toBe(true);
  });
});

describe('AndFilter factory function', () => {
  it('should create AND filter with two string conditions', () => {
    const result = AndFilter('age > 18', "status = 'active'");

    expect(result).toBeInstanceOf(FilterExpression);
    expect(result.operator).toBe(LogicalOperator.AND);
  });

  it('should create AND filter with three conditions', () => {
    const result = AndFilter('age > 18', "status = 'active'", 'premium = true');

    expect(result).toBeInstanceOf(FilterExpression);
    const sql = result.toSql();
    expect(sql).toContain('AND');
  });

  it('should create AND filter with FilterExpression objects', () => {
    const filter1 = Filter('age > 18');
    const filter2 = Filter("status = 'active'");

    const result = AndFilter(filter1, filter2);

    expect(result).toBeInstanceOf(FilterExpression);
    expect(result.operator).toBe(LogicalOperator.AND);
  });

  it('should create AND filter with mixed types', () => {
    const filter1 = Filter('age > 18');

    const result = AndFilter(filter1, "status = 'active'");

    expect(result).toBeInstanceOf(FilterExpression);
    expect(result.operator).toBe(LogicalOperator.AND);
  });

  it('should throw SqlError when no conditions provided', () => {
    expect(() => AndFilter()).toThrow(SqlError);
    expect(() => AndFilter()).toThrow('At least one condition is required for AndFilter');
  });

  it('should return single condition when only one provided', () => {
    const result = AndFilter('age > 18');

    expect(result).toBeInstanceOf(FilterExpression);
    expect(result.condition).toBe('age > 18');
    expect(result.operator).toBeNull();
  });
});

describe('OrFilter factory function', () => {
  it('should create OR filter with two string conditions', () => {
    const result = OrFilter('premium = true', 'vip = true');

    expect(result).toBeInstanceOf(FilterExpression);
    expect(result.operator).toBe(LogicalOperator.OR);
  });

  it('should create OR filter with three conditions', () => {
    const result = OrFilter('premium = true', 'vip = true', 'admin = true');

    expect(result).toBeInstanceOf(FilterExpression);
    const sql = result.toSql();
    expect(sql).toContain('OR');
  });

  it('should create OR filter with FilterExpression objects', () => {
    const filter1 = Filter('premium = true');
    const filter2 = Filter('vip = true');

    const result = OrFilter(filter1, filter2);

    expect(result).toBeInstanceOf(FilterExpression);
    expect(result.operator).toBe(LogicalOperator.OR);
  });

  it('should create OR filter with mixed types', () => {
    const filter1 = Filter('premium = true');

    const result = OrFilter(filter1, 'vip = true');

    expect(result).toBeInstanceOf(FilterExpression);
    expect(result.operator).toBe(LogicalOperator.OR);
  });

  it('should throw SqlError when no conditions provided', () => {
    expect(() => OrFilter()).toThrow(SqlError);
    expect(() => OrFilter()).toThrow('At least one condition is required for OrFilter');
  });

  it('should return single condition when only one provided', () => {
    const result = OrFilter('premium = true');

    expect(result).toBeInstanceOf(FilterExpression);
    expect(result.condition).toBe('premium = true');
    expect(result.operator).toBeNull();
  });
});

describe('NotFilter factory function', () => {
  it('should create NOT filter with string condition', () => {
    const result = NotFilter('deleted = true');

    expect(result).toBeInstanceOf(FilterExpression);
    expect(result.isNegated).toBe(true);
  });

  it('should create NOT filter with FilterExpression', () => {
    const filterObj = Filter('banned = true');

    const result = NotFilter(filterObj);

    expect(result).toBeInstanceOf(FilterExpression);
    expect(result.isNegated).toBe(true);
  });

  it('should generate correct SQL', () => {
    const result = NotFilter('active = false');

    const sql = result.toSql();

    expect(sql).toContain('NOT');
    expect(sql).toBe('NOT (active = false)');
  });
});

describe('TextSearchFilter factory function', () => {
  it('should create basic text search filter', () => {
    const result = TextSearchFilter('content', 'search term', 0.5);

    expect(result).toBeInstanceOf(FilterExpression);
    const sql = result.toSql();
    expect(sql).toContain('TEXT_SEARCH');
    expect(sql).toContain('>');
    expect(sql).toContain('0.5');
  });

  it('should create text search filter with default threshold', () => {
    const result = TextSearchFilter('content', 'search term');

    const sql = result.toSql();
    expect(sql).toContain('TEXT_SEARCH');
    expect(sql).toContain('> 0');
  });

  it('should create text search filter with mode option', () => {
    const result = TextSearchFilter('content', 'search term', 0.5, {
      mode: 'phrase',
    });

    expect(result).toBeInstanceOf(FilterExpression);
    const sql = result.toSql();
    expect(sql).toContain('TEXT_SEARCH');
  });

  it('should create text search filter with operator option', () => {
    const result = TextSearchFilter('content', 'search term', 0.5, {
      operator: 'AND',
    });

    expect(result).toBeInstanceOf(FilterExpression);
    const sql = result.toSql();
    expect(sql).toContain('TEXT_SEARCH');
  });

  it('should create text search filter with tokenizer option', () => {
    const result = TextSearchFilter('content', 'search term', 0.5, {
      tokenizer: 'jieba',
    });

    expect(result).toBeInstanceOf(FilterExpression);
    const sql = result.toSql();
    expect(sql).toContain('TEXT_SEARCH');
  });

  it('should create text search filter with tokenizer params', () => {
    const result = TextSearchFilter('content', 'search term', 0.5, {
      tokenizer: 'ik',
      tokenizerParams: { max_token_length: 100 },
    });

    expect(result).toBeInstanceOf(FilterExpression);
    const sql = result.toSql();
    expect(sql).toContain('TEXT_SEARCH');
  });

  it('should create text search filter with filter params', () => {
    const filterParams = new Map<string, unknown>([['lowercase', true]]);

    const result = TextSearchFilter('content', 'search term', 0.5, {
      tokenizer: 'standard',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      filterParams: filterParams as any,
    });

    expect(result).toBeInstanceOf(FilterExpression);
    const sql = result.toSql();
    expect(sql).toContain('TEXT_SEARCH');
  });

  it('should create comprehensive text search filter', () => {
    const filterParams = new Map<string, unknown>([
      ['lowercase', true],
      ['stop', ['the', 'a']],
    ]);

    const result = TextSearchFilter('content', 'search term', 0.7, {
      mode: 'natural_language',
      operator: 'OR',
      tokenizer: 'jieba',
      tokenizerParams: { mode: 'search' },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      filterParams: filterParams as any,
      searchOptions: { slop: 2 },
    });

    expect(result).toBeInstanceOf(FilterExpression);
    const sql = result.toSql();
    expect(sql).toContain('TEXT_SEARCH');
    expect(sql).toContain('>');
  });
});

describe('Filter integration tests', () => {
  it('should handle complex filter combination', () => {
    const ageFilter = Filter('age > 18');
    const statusFilter = Filter("status = 'active'");
    const premiumFilter = Filter('premium = true');

    // (age > 18 AND status = 'active') OR premium = true
    const combined = ageFilter.and(statusFilter).or(premiumFilter);

    const sql = combined.toSql();

    expect(sql).toContain('AND');
    expect(sql).toContain('OR');
    expect(sql).toContain('(');
  });

  it('should combine AndFilter with NOT', () => {
    const filter1 = Filter('age > 18');
    const filter2 = NotFilter('deleted = true');

    const result = filter1.and(filter2);

    const sql = result.toSql();

    expect(sql).toContain('AND');
    expect(sql).toContain('NOT');
  });

  it('should combine OrFilter with AndFilter', () => {
    const andResult = AndFilter('age > 18', "status = 'active'");
    const orCondition = Filter('admin = true');

    const combined = andResult.or(orCondition);

    const sql = combined.toSql();

    expect(sql).toContain('AND');
    expect(sql).toContain('OR');
  });

  it('should handle deeply nested logical operations', () => {
    const f1 = Filter('a = 1');
    const f2 = Filter('b = 2');
    const f3 = Filter('c = 3');
    const f4 = Filter('d = 4');

    // ((a = 1 AND b = 2) OR c = 3) AND d = 4
    const combined = f1.and(f2).or(f3).and(f4);

    const sql = combined.toSql();

    expect(sql).toContain('AND');
    expect(sql).toContain('OR');
    // Multiple levels of parentheses
    expect((sql.match(/\(/g) || []).length).toBeGreaterThanOrEqual(3);
  });

  it('should combine regular filter with text search filter', () => {
    const textFilter = TextSearchFilter('content', 'search', 0.5);
    const statusFilter = Filter("status = 'published'");

    const combined = textFilter.and(statusFilter);

    const sql = combined.toSql();

    expect(sql).toContain('TEXT_SEARCH');
    expect(sql).toContain('AND');
    expect(sql).toContain('status');
  });

  it('should handle multiple text search filters', () => {
    const textFilter1 = TextSearchFilter('title', 'hello', 0.3);
    const textFilter2 = TextSearchFilter('content', 'world', 0.5);

    const combined = textFilter1.and(textFilter2);

    const sql = combined.toSql();

    expect(sql).toContain('TEXT_SEARCH');
    expect(sql).toContain('AND');
  });

  it('should handle negated complex expression', () => {
    const filter1 = Filter('age > 18');
    const filter2 = Filter("status = 'active'");

    const combined = filter1.and(filter2).not();

    const sql = combined.toSql();

    expect(sql).toContain('NOT');
    expect(sql).toContain('AND');
  });
});

describe('LogicalOperator enum', () => {
  it('should have AND value', () => {
    expect(LogicalOperator.AND).toBe('AND');
  });

  it('should have OR value', () => {
    expect(LogicalOperator.OR).toBe('OR');
  });
});

// =============================================================================
// Edge cases and boundary conditions
// =============================================================================

describe('Filter edge cases and boundary conditions', () => {
  describe('empty condition string handling', () => {
    it('should handle chaining with empty filters', () => {
      const emptyFilter = Filter('');
      const normalFilter = Filter('age > 18');

      const combined = emptyFilter.and(normalFilter);
      const sql = combined.toSql();

      // Empty filter becomes 1=1
      expect(sql).toContain('1=1');
      expect(sql).toContain('AND');
      expect(sql).toContain('age > 18');
    });

    it('should handle multiple empty filters chained', () => {
      const empty1 = Filter('');
      const empty2 = Filter('');

      const combined = empty1.and(empty2);
      const sql = combined.toSql();

      // Both become 1=1
      expect(sql).toBe('(1=1) AND (1=1)');
    });

    it('should handle empty filter with OR', () => {
      const emptyFilter = Filter('');
      const normalFilter = Filter('status = true');

      const combined = emptyFilter.or(normalFilter);
      const sql = combined.toSql();

      expect(sql).toContain('1=1');
      expect(sql).toContain('OR');
    });

    it('should handle empty filter negation', () => {
      const emptyFilter = Filter('');
      const negated = emptyFilter.not();

      const sql = negated.toSql();

      expect(sql).toBe('NOT (1=1)');
    });
  });

  describe('long condition strings', () => {
    it('should handle very long condition string', () => {
      const longCondition = 'a' + ' = '.repeat(1) + '1'.repeat(1000);
      const filter = Filter(longCondition);

      const sql = filter.toSql();

      expect(sql).toBe(longCondition);
    });

    it('should handle long IN clause', () => {
      const ids = Array.from({ length: 100 }, (_, i) => i + 1).join(', ');
      const condition = `id IN (${ids})`;
      const filter = Filter(condition);

      const sql = filter.toSql();

      expect(sql).toContain('IN (1, 2, 3');
      expect(sql).toContain('100)');
    });

    it('should handle complex long expression', () => {
      const conditions = Array.from({ length: 10 }, (_, i) => `col_${i} = ${i}`).join(' AND ');
      const filter = Filter(conditions);

      const sql = filter.toSql();

      expect(sql).toContain('col_0 = 0');
      expect(sql).toContain('col_9 = 9');
    });
  });

  describe('special characters in conditions', () => {
    it('should preserve single quotes in conditions', () => {
      const filter = Filter("name = 'O''Brien'");

      const sql = filter.toSql();

      expect(sql).toContain("O''Brien");
    });

    it('should preserve double quotes in conditions', () => {
      const filter = Filter('"column" = 1');

      const sql = filter.toSql();

      expect(sql).toContain('"column"');
    });

    it('should handle parentheses in conditions', () => {
      const filter = Filter('(a + b) > (c * d)');

      const sql = filter.toSql();

      expect(sql).toContain('(a + b)');
      expect(sql).toContain('(c * d)');
    });

    it('should handle backslash in conditions', () => {
      const filter = Filter("path = 'C:\\Users\\test'");

      const sql = filter.toSql();

      expect(sql).toContain('C:\\Users\\test');
    });

    it('should handle unicode characters', () => {
      const filter = Filter("名前 = '中文测试'");

      const sql = filter.toSql();

      expect(sql).toContain('名前');
      expect(sql).toContain('中文测试');
    });

    it('should handle emoji in conditions', () => {
      const filter = Filter("emoji = '😀'");

      const sql = filter.toSql();

      expect(sql).toContain('😀');
    });
  });

  describe('SQL-like patterns in conditions', () => {
    it('should handle LIKE patterns', () => {
      const filter = Filter("name LIKE 'test%'");

      const sql = filter.toSql();

      expect(sql).toBe("name LIKE 'test%'");
    });

    it('should handle BETWEEN pattern', () => {
      const filter = Filter('age BETWEEN 18 AND 65');

      const sql = filter.toSql();

      expect(sql).toBe('age BETWEEN 18 AND 65');
    });

    it('should handle IS NULL pattern', () => {
      const filter = Filter('deleted_at IS NULL');

      const sql = filter.toSql();

      expect(sql).toBe('deleted_at IS NULL');
    });

    it('should handle IS NOT NULL pattern', () => {
      const filter = Filter('created_at IS NOT NULL');

      const sql = filter.toSql();

      expect(sql).toBe('created_at IS NOT NULL');
    });
  });

  describe('TextSearchFilter special characters', () => {
    it('should handle special characters in search term', () => {
      const filter = TextSearchFilter('content', "hello 'world", 0.5);

      const sql = filter.toSql();

      expect(sql).toContain('TEXT_SEARCH');
    });

    it('should handle unicode in search term', () => {
      const filter = TextSearchFilter('content', '中文搜索', 0.5);

      const sql = filter.toSql();

      expect(sql).toContain('TEXT_SEARCH');
      expect(sql).toContain('中文搜索');
    });

    it('should handle empty search term', () => {
      const filter = TextSearchFilter('content', '', 0.5);

      const sql = filter.toSql();

      expect(sql).toContain('TEXT_SEARCH');
    });

    it('should handle threshold of 0', () => {
      const filter = TextSearchFilter('content', 'search', 0);

      const sql = filter.toSql();

      expect(sql).toContain('> 0');
    });

    it('should handle negative threshold', () => {
      const filter = TextSearchFilter('content', 'search', -0.5);

      const sql = filter.toSql();

      expect(sql).toContain('> -0.5');
    });

    it('should handle very high threshold', () => {
      const filter = TextSearchFilter('content', 'search', 1.0);

      const sql = filter.toSql();

      expect(sql).toContain('> 1');
    });
  });

  describe('multiple nested NOT operations', () => {
    it('should handle triple negation', () => {
      const filter = Filter('active = true');
      const tripleNot = filter.not().not().not();

      const sql = tripleNot.toSql();

      expect(sql).toBe('NOT (active = true)');
      expect(tripleNot.isNegated).toBe(true);
    });

    it('should handle quadruple negation', () => {
      const filter = Filter('active = true');
      const quadrupleNot = filter.not().not().not().not();

      const sql = quadrupleNot.toSql();

      expect(sql).toBe('active = true');
      expect(quadrupleNot.isNegated).toBe(false);
    });

    it('should handle NOT on complex expression', () => {
      const f1 = Filter('a = 1');
      const f2 = Filter('b = 2');
      const combined = f1.or(f2).not();

      const sql = combined.toSql();

      expect(sql).toContain('NOT');
      expect(sql).toContain('OR');
    });

    it('should handle nested NOT with AND', () => {
      const f1 = NotFilter('deleted = true');
      const f2 = NotFilter('banned = true');
      const combined = f1.and(f2);

      const sql = combined.toSql();

      expect(sql).toContain('NOT');
      expect(sql).toContain('AND');
      // Should have two NOT clauses
      expect((sql.match(/NOT/g) || []).length).toBe(2);
    });

    it('should handle NOT on AND then NOT again', () => {
      const f1 = Filter('a = 1');
      const f2 = Filter('b = 2');
      const combined = f1.and(f2).not().not();

      const sql = combined.toSql();

      // Double negation should cancel out
      expect(sql).not.toContain('NOT');
      expect(sql).toContain('AND');
    });
  });

  describe('filter chaining edge cases', () => {
    it('should handle many conditions chained with AND', () => {
      let filter = Filter('a = 1');
      for (let i = 2; i <= 5; i++) {
        filter = filter.and(Filter(`${String.fromCharCode(96 + i)} = ${i}`));
      }

      const sql = filter.toSql();

      expect(sql).toContain('a = 1');
      expect(sql).toContain('e = 5');
      expect((sql.match(/AND/g) || []).length).toBe(4);
    });

    it('should handle many conditions chained with OR', () => {
      let filter = Filter('type = 1');
      for (let i = 2; i <= 5; i++) {
        filter = filter.or(Filter(`type = ${i}`));
      }

      const sql = filter.toSql();

      expect((sql.match(/OR/g) || []).length).toBe(4);
    });

    it('should handle alternating AND and OR', () => {
      const f1 = Filter('a = 1');
      const f2 = Filter('b = 2');
      const f3 = Filter('c = 3');
      const f4 = Filter('d = 4');

      const combined = f1.and(f2).or(f3).and(f4);

      const sql = combined.toSql();

      expect(sql).toContain('AND');
      expect(sql).toContain('OR');
    });
  });

  describe('AndFilter and OrFilter with many conditions', () => {
    it('should handle AndFilter with 5 conditions', () => {
      const result = AndFilter('a = 1', 'b = 2', 'c = 3', 'd = 4', 'e = 5');

      const sql = result.toSql();

      expect((sql.match(/AND/g) || []).length).toBe(4);
      expect(sql).toContain('a = 1');
      expect(sql).toContain('e = 5');
    });

    it('should handle OrFilter with 5 conditions', () => {
      const result = OrFilter('a = 1', 'b = 2', 'c = 3', 'd = 4', 'e = 5');

      const sql = result.toSql();

      expect((sql.match(/OR/g) || []).length).toBe(4);
      expect(sql).toContain('a = 1');
      expect(sql).toContain('e = 5');
    });

    it('should handle AndFilter with mixed Filter objects and strings', () => {
      const f1 = Filter('a = 1');
      const f2 = Filter('c = 3');

      const result = AndFilter(f1, 'b = 2', f2, 'd = 4');

      const sql = result.toSql();

      expect((sql.match(/AND/g) || []).length).toBe(3);
    });
  });

  describe('toString representation', () => {
    it('should show negated state in toString', () => {
      const filter = Filter('test = 1').not();

      const str = filter.toString();

      expect(str).toContain('FilterExpression');
    });

    it('should show combined expression in toString', () => {
      const f1 = Filter('a = 1');
      const f2 = Filter('b = 2');
      const combined = f1.and(f2);

      const str = combined.toString();

      expect(str).toContain('FilterExpression');
    });
  });
});
