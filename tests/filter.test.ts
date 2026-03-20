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
      operator: 'and',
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
      operator: 'or',
      tokenizer: 'jieba',
      tokenizerParams: { mode: 'search' },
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
