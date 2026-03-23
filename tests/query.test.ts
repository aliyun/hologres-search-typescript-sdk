/**
 * Tests for QueryBuilder class in Holo Search SDK.
 *
 * This module contains comprehensive tests for QueryBuilder functionality including
 * query construction, method chaining, and SQL generation.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryBuilder } from '../src/backend/query';
import { HoloConnect } from '../src/backend/connection';
import { FilterExpression, Filter } from '../src/backend/filter';
import { SqlError } from '../src/exceptions';

// Mock HoloConnect
const createMockConnection = () =>
  ({
    execute: vi.fn().mockResolvedValue(undefined),
    fetchone: vi.fn().mockResolvedValue({ id: 1, name: 'test' }),
    fetchall: vi.fn().mockResolvedValue([{ id: 1 }, { id: 2 }]),
    fetchmany: vi.fn().mockResolvedValue([{ id: 1 }]),
    getResultColumns: vi.fn().mockReturnValue(['id', 'name']),
  }) as unknown as HoloConnect;

describe('QueryBuilder', () => {
  let mockConnection: HoloConnect;

  beforeEach(() => {
    mockConnection = createMockConnection();
  });

  describe('initialization', () => {
    it('should initialize with connection and table name', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');

      expect(qb).toBeInstanceOf(QueryBuilder);
    });

    it('should initialize with connection, table name, and alias', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table', 't1');

      expect(qb).toBeInstanceOf(QueryBuilder);
    });

    it('should initialize without table name', () => {
      const qb = new QueryBuilder(mockConnection);

      expect(qb).toBeInstanceOf(QueryBuilder);
    });
  });

  describe('limit()', () => {
    it('should set limit and return self for chaining', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');

      const result = qb.limit(10);

      expect(result).toBe(qb);
    });

    it('should include limit in SQL', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').limit(10);

      const sql = qb.toString();

      expect(sql).toContain('LIMIT 10');
    });

    it('should handle limit of 0', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').limit(0);

      const sql = qb.toString();

      expect(sql).toContain('LIMIT 0');
    });
  });

  describe('offset()', () => {
    it('should set offset and return self for chaining', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');

      const result = qb.offset(5);

      expect(result).toBe(qb);
    });

    it('should include offset in SQL', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').offset(20);

      const sql = qb.toString();

      expect(sql).toContain('OFFSET 20');
    });

    it('should handle offset of 0', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').offset(0);

      const sql = qb.toString();

      expect(sql).toContain('OFFSET 0');
    });
  });

  describe('where()', () => {
    it('should add string filter', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').where('id > 10');

      const sql = qb.toString();

      expect(sql).toContain('WHERE id > 10');
    });

    it('should add FilterExpression filter', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      const filter = new FilterExpression('status = 1');
      qb.select('*').where(filter);

      const sql = qb.toString();

      expect(sql).toContain('WHERE status = 1');
    });

    it('should support multiple where calls with AND', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').where('id > 10').where("name = 'test'");

      const sql = qb.toString();

      expect(sql).toContain('WHERE id > 10 AND');
      expect(sql).toContain("name = 'test'");
    });
  });

  describe('andWhere()', () => {
    it('should add filter with AND operator', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').where('id > 10').andWhere("status = 'active'");

      const sql = qb.toString();

      expect(sql).toContain('WHERE id > 10 AND');
      expect(sql).toContain("status = 'active'");
    });
  });

  describe('orWhere()', () => {
    it('should add filter with OR operator', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').where('id > 10').orWhere("status = 'active'");

      const sql = qb.toString();

      expect(sql).toContain('WHERE id > 10 OR');
      expect(sql).toContain("status = 'active'");
    });

    it('should support FilterExpression', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      const filter = Filter("status = 'active'");
      qb.select('*').where('id > 10').orWhere(filter);

      const sql = qb.toString();

      expect(sql).toContain('OR');
    });
  });

  describe('select()', () => {
    it('should accept single column string', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('id');

      const sql = qb.toString();

      expect(sql).toContain('SELECT id');
    });

    it('should accept array of columns', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select(['id', 'name', 'email']);

      const sql = qb.toString();

      expect(sql).toContain('SELECT id, name, email');
    });

    it('should accept object with aliases', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select({ id: 'user_id', name: 'user_name' });

      const sql = qb.toString();

      expect(sql).toContain('id AS "user_id"');
      expect(sql).toContain('name AS "user_name"');
    });

    it('should accept object with null alias', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select({ id: null, name: 'user_name' });

      const sql = qb.toString();

      expect(sql).toContain('id,');
      expect(sql).toContain('name AS "user_name"');
    });

    it('should support multiple select calls', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('id').select(['name', 'email']).select({ age: 'user_age' });

      const sql = qb.toString();

      expect(sql).toContain('id');
      expect(sql).toContain('name');
      expect(sql).toContain('email');
      expect(sql).toContain('age AS "user_age"');
    });

    it('should handle empty array', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select([]);

      expect(() => qb.toString()).toThrow(SqlError);
    });

    it('should handle empty object', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select({});

      expect(() => qb.toString()).toThrow(SqlError);
    });
  });

  describe('orderBy()', () => {
    it('should set order by with default desc', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').orderBy('created_at');

      const sql = qb.toString();

      expect(sql).toContain('ORDER BY created_at DESC');
    });

    it('should set order by with asc', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').orderBy('name', 'asc');

      const sql = qb.toString();

      expect(sql).toContain('ORDER BY name ASC');
    });

    it('should set order by with explicit desc', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').orderBy('price', 'desc');

      const sql = qb.toString();

      expect(sql).toContain('ORDER BY price DESC');
    });
  });

  describe('groupBy()', () => {
    it('should set group by', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select(['category', 'COUNT(*)']).groupBy('category');

      const sql = qb.toString();

      expect(sql).toContain('GROUP BY category');
    });
  });

  describe('setDistanceColumn()', () => {
    it('should set distance column', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      const result = qb.setDistanceColumn('distance');

      expect(result).toBe(qb);
    });
  });

  describe('minDistance()', () => {
    it('should set minimum distance filter', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').setDistanceColumn('distance').minDistance(0.5);

      const sql = qb.toString();

      expect(sql).toContain('>= 0.5');
      expect(sql).toContain('"distance"');
    });
  });

  describe('maxDistance()', () => {
    it('should set maximum distance filter', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').setDistanceColumn('distance').maxDistance(0.8);

      const sql = qb.toString();

      expect(sql).toContain('<= 0.8');
      expect(sql).toContain('"distance"');
    });
  });

  describe('selectTokenize()', () => {
    it('should add tokenize to select with column', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.selectTokenize('content', undefined, 'tokens', 'jieba');

      const sql = qb.toString();

      expect(sql).toContain('TOKENIZE');
      expect(sql).toContain('"tokens"');
    });

    it('should add tokenize to select with text', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.selectTokenize(undefined, 'hello world', 'tokens', 'jieba');

      const sql = qb.toString();

      expect(sql).toContain('TOKENIZE');
    });

    it('should default tokenizer to jieba when not specified', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.selectTokenize('content', undefined, 'tokens');

      const sql = qb.toString();

      expect(sql).toContain('TOKENIZE');
      expect(sql).toContain("'jieba'");
    });

    it('should handle selectTokenize without outputName', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.selectTokenize('content');

      const sql = qb.toString();

      expect(sql).toContain('TOKENIZE');
      // Without outputName, no AS alias should appear
      expect(sql).not.toContain(' AS ');
    });
  });

  describe('selectTextSearch()', () => {
    it('should add text search to select', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.selectTextSearch('content', 'search query', 'score');

      const sql = qb.toString();

      expect(sql).toContain('TEXT_SEARCH');
      expect(sql).toContain('"score"');
    });

    it('should add text search without output name', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.selectTextSearch('content', 'search query');

      const sql = qb.toString();

      expect(sql).toContain('TEXT_SEARCH');
      // Without outputName, no alias should be applied
      expect(sql).not.toContain(' AS ');
    });

    it('should add text search with all options', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.selectTextSearch(
        'content',
        'search query',
        'score',
        'phrase',
        'AND',
        'jieba',
        { mode: 'search' },
        new Map([['lowercase', true]]),
        { highlight: 'true' },
      );

      const sql = qb.toString();

      expect(sql).toContain('TEXT_SEARCH');
      expect(sql).toContain('"score"');
    });

    it('should add text search with options', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.selectTextSearch('content', 'search query', 'score', 'phrase', 'AND', 'jieba');

      const sql = qb.toString();

      expect(sql).toContain('TEXT_SEARCH');
    });
  });

  describe('whereTextSearch()', () => {
    it('should add text search filter', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').whereTextSearch('content', 'search query', 0.5);

      const sql = qb.toString();

      expect(sql).toContain('TEXT_SEARCH');
      expect(sql).toContain('> 0.5');
    });

    it('should use default threshold of 0', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').whereTextSearch('content', 'search query');

      const sql = qb.toString();

      expect(sql).toContain('> 0');
    });
  });

  describe('andWhereTextSearch()', () => {
    it('should add text search filter with AND', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').where('id > 10').andWhereTextSearch('content', 'search query', 0.5);

      const sql = qb.toString();

      expect(sql).toContain('AND');
      expect(sql).toContain('TEXT_SEARCH');
    });
  });

  describe('orWhereTextSearch()', () => {
    it('should add text search filter with OR', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').where('id > 10').orWhereTextSearch('content', 'search query', 0.5);

      const sql = qb.toString();

      expect(sql).toContain('OR');
      expect(sql).toContain('TEXT_SEARCH');
    });

    it('should use default threshold of 0 when minThreshold is not provided', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').where('id > 10').orWhereTextSearch('content', 'search query');

      const sql = qb.toString();

      expect(sql).toContain('OR');
      expect(sql).toContain('TEXT_SEARCH');
      expect(sql).toContain('> 0');
    });
  });

  describe('join()', () => {
    it('should add INNER JOIN by default', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').join('other_table', 'test_table.id = other_table.test_id');

      const sql = qb.toString();

      expect(sql).toContain('INNER JOIN "other_table"');
      expect(sql).toContain('ON test_table.id = other_table.test_id');
    });

    it('should support FilterExpression condition', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      const condition = Filter('test_table.id = other_table.test_id');
      qb.select('*').join('other_table', condition);

      const sql = qb.toString();

      expect(sql).toContain('INNER JOIN');
    });

    it('should support table alias', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').join('other_table', 't1.id = ot.test_id', 'ot');

      const sql = qb.toString();

      expect(sql).toContain('"other_table" "ot"');
    });
  });

  describe('innerJoin()', () => {
    it('should add INNER JOIN', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').innerJoin('other_table', 'test_table.id = other_table.test_id');

      const sql = qb.toString();

      expect(sql).toContain('INNER JOIN');
    });
  });

  describe('leftJoin()', () => {
    it('should add LEFT JOIN', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').leftJoin('other_table', 'test_table.id = other_table.test_id');

      const sql = qb.toString();

      expect(sql).toContain('LEFT JOIN');
    });
  });

  describe('rightJoin()', () => {
    it('should add RIGHT JOIN', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').rightJoin('other_table', 'test_table.id = other_table.test_id');

      const sql = qb.toString();

      expect(sql).toContain('RIGHT JOIN');
    });
  });

  describe('fullJoin()', () => {
    it('should add FULL JOIN', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').fullJoin('other_table', 'test_table.id = other_table.test_id');

      const sql = qb.toString();

      expect(sql).toContain('FULL JOIN');
    });
  });

  describe('crossJoin()', () => {
    it('should add CROSS JOIN', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').crossJoin('other_table');

      const sql = qb.toString();

      expect(sql).toContain('CROSS JOIN "other_table"');
    });

    it('should support table alias', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').crossJoin('other_table', 'ot');

      const sql = qb.toString();

      expect(sql).toContain('CROSS JOIN "other_table" "ot"');
    });
  });

  describe('setTableAlias()', () => {
    it('should set table alias', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.setTableAlias('t1').select('*');

      const sql = qb.toString();

      expect(sql).toContain('"test_table" "t1"');
    });
  });

  describe('toString()', () => {
    it('should generate simple SELECT SQL', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select(['id', 'name']);

      const sql = qb.toString();

      expect(sql).toBe('SELECT id, name FROM "test_table";');
    });

    it('should generate SELECT with aliases', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select({ id: 'user_id', name: 'user_name' });

      const sql = qb.toString();

      expect(sql).toBe('SELECT id AS "user_id", name AS "user_name" FROM "test_table";');
    });

    it('should generate SELECT with WHERE clause', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select(['id', 'name']).where('id > 10').where("status = 'active'");

      const sql = qb.toString();

      expect(sql).toContain('WHERE id > 10 AND');
      expect(sql).toContain("status = 'active'");
    });

    it('should generate SELECT with GROUP BY', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select(['category', 'COUNT(*)']).groupBy('category');

      const sql = qb.toString();

      expect(sql).toContain('GROUP BY category');
    });

    it('should generate SELECT with ORDER BY', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select(['id', 'name']).orderBy('created_at', 'desc');

      const sql = qb.toString();

      expect(sql).toContain('ORDER BY created_at DESC');
    });

    it('should generate SELECT with LIMIT and OFFSET', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select(['id', 'name']).limit(10).offset(20);

      const sql = qb.toString();

      expect(sql).toContain('LIMIT 10 OFFSET 20');
    });

    it('should throw error when no select fields', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');

      expect(() => qb.toString()).toThrow(SqlError);
      expect(() => qb.toString()).toThrow('Select fields is not set');
    });

    it('should wrap query in subquery when distance filter is set', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').setDistanceColumn('distance').maxDistance(0.8);

      const sql = qb.toString();

      expect(sql).toContain('SELECT * FROM (SELECT');
      expect(sql).toContain('WHERE "distance" <= 0.8');
    });

    it('should throw error when distance filter without distance column', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').maxDistance(0.8);

      expect(() => qb.toString()).toThrow(SqlError);
      expect(() => qb.toString()).toThrow('Distance column is required');
    });

    it('should generate complex SQL with all clauses', () => {
      const qb = new QueryBuilder(mockConnection, 'users');
      qb.select({ id: 'user_id', name: 'user_name', email: null })
        .where('age > 18')
        .where("status = 'active'")
        .groupBy('department')
        .orderBy('created_at', 'asc')
        .limit(50)
        .offset(100);

      const sql = qb.toString();

      expect(sql).toContain('SELECT');
      expect(sql).toContain('FROM "users"');
      expect(sql).toContain('WHERE');
      expect(sql).toContain('GROUP BY department');
      expect(sql).toContain('ORDER BY created_at ASC');
      expect(sql).toContain('LIMIT 50');
      expect(sql).toContain('OFFSET 100');
    });
  });

  describe('submit()', () => {
    it('should execute query without returning results', async () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select(['id', 'name']);

      await qb.submit();

      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('SELECT id, name FROM "test_table"'),
      );
    });
  });

  describe('fetchone()', () => {
    it('should execute query and return single row', async () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select(['id', 'name']);

      const result = await qb.fetchone();

      expect(mockConnection.fetchone).toHaveBeenCalled();
      expect(result).toEqual({ id: 1, name: 'test' });
    });
  });

  describe('fetchall()', () => {
    it('should execute query and return all rows', async () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select(['id', 'name']);

      const result = await qb.fetchall();

      expect(mockConnection.fetchall).toHaveBeenCalled();
      expect(result).toEqual([{ id: 1 }, { id: 2 }]);
    });
  });

  describe('fetchmany()', () => {
    it('should execute query and return limited rows', async () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select(['id', 'name']);

      const result = await qb.fetchmany(5);

      expect(mockConnection.fetchmany).toHaveBeenCalledWith(expect.any(String), undefined, 5);
      expect(result).toEqual([{ id: 1 }]);
    });

    it('should work without size parameter', async () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select(['id', 'name']);

      await qb.fetchmany();

      expect(mockConnection.fetchmany).toHaveBeenCalledWith(
        expect.any(String),
        undefined,
        undefined,
      );
    });
  });

  describe('explain()', () => {
    it('should execute EXPLAIN query', async () => {
      const mockConn = createMockConnection();
      mockConn.fetchall = vi.fn().mockResolvedValue([{ 'QUERY PLAN': 'Seq Scan' }]);

      const qb = new QueryBuilder(mockConn, 'test_table');
      qb.select('*');

      const result = await qb.explain();

      expect(mockConn.fetchall).toHaveBeenCalledWith(expect.stringContaining('EXPLAIN SELECT'));
      expect(result).toEqual([{ 'QUERY PLAN': 'Seq Scan' }]);
    });
  });

  describe('explainAnalyze()', () => {
    it('should execute EXPLAIN ANALYZE query', async () => {
      const mockConn = createMockConnection();
      mockConn.fetchall = vi.fn().mockResolvedValue([{ 'QUERY PLAN': 'Seq Scan (cost=0.00)' }]);

      const qb = new QueryBuilder(mockConn, 'test_table');
      qb.select('*');

      const result = await qb.explainAnalyze();

      expect(mockConn.fetchall).toHaveBeenCalledWith(
        expect.stringContaining('EXPLAIN ANALYZE SELECT'),
      );
      expect(result).toEqual([{ 'QUERY PLAN': 'Seq Scan (cost=0.00)' }]);
    });
  });

  describe('getResultColumns()', () => {
    it('should return null initially', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');

      expect(qb.getResultColumns()).toBeNull();
    });

    it('should return columns after query execution', async () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select(['id', 'name']);

      await qb.fetchone();

      expect(qb.getResultColumns()).toEqual(['id', 'name']);
    });
  });

  describe('method chaining', () => {
    it('should support comprehensive method chaining', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');

      const result = qb
        .select(['id', 'name'])
        .where('id > 0')
        .where("status = 'active'")
        .orderBy('created_at', 'desc')
        .limit(20)
        .offset(10)
        .groupBy('category');

      expect(result).toBe(qb);

      const sql = result.toString();

      expect(sql).toContain('SELECT id, name');
      expect(sql).toContain('WHERE');
      expect(sql).toContain('GROUP BY');
      expect(sql).toContain('ORDER BY');
      expect(sql).toContain('LIMIT');
      expect(sql).toContain('OFFSET');
    });
  });

  describe('complex filter combinations', () => {
    it('should handle complex AND/OR combinations', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      qb.select('*').where('age > 18').andWhere("status = 'active'").orWhere('admin = true');

      const sql = qb.toString();

      expect(sql).toContain('WHERE age > 18 AND');
      expect(sql).toContain("status = 'active' OR");
      expect(sql).toContain('admin = true');
    });

    it('should support FilterExpression with complex conditions', () => {
      const qb = new QueryBuilder(mockConnection, 'test_table');
      const filter1 = Filter('age > 18');
      const filter2 = Filter("status = 'active'");
      const combined = filter1.and(filter2);

      qb.select('*').where(combined);

      const sql = qb.toString();

      expect(sql).toContain('WHERE');
      expect(sql).toContain('AND');
    });
  });

  describe('SQL generation without table name', () => {
    it('should generate SQL without FROM clause when no table name', () => {
      const qb = new QueryBuilder(mockConnection);
      qb.select('1 + 1');

      const sql = qb.toString();

      expect(sql).toBe('SELECT 1 + 1;');
      expect(sql).not.toContain('FROM');
    });
  });

  describe('joins with table alias', () => {
    it('should generate SQL with multiple joins', () => {
      const qb = new QueryBuilder(mockConnection, 'users', 'u');
      qb.select('*')
        .innerJoin('orders', 'u.id = o.user_id', 'o')
        .leftJoin('payments', 'o.id = p.order_id', 'p');

      const sql = qb.toString();

      expect(sql).toContain('FROM "users" "u"');
      expect(sql).toContain('INNER JOIN "orders" "o"');
      expect(sql).toContain('LEFT JOIN "payments" "p"');
    });
  });

  // =============================================================================
  // Additional edge cases and boundary conditions
  // =============================================================================

  describe('Edge cases and boundary conditions', () => {
    describe('multiple orderBy calls behavior', () => {
      it('should override previous orderBy when called multiple times', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select('*').orderBy('created_at', 'asc').orderBy('updated_at', 'desc');

        const sql = qb.toString();

        // Second call should override first
        expect(sql).toContain('ORDER BY updated_at DESC');
        expect(sql).not.toContain('created_at');
      });

      it('should use last orderBy direction', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select('*').orderBy('name', 'asc').orderBy('name', 'desc');

        const sql = qb.toString();

        expect(sql).toContain('ORDER BY name DESC');
      });
    });

    describe('empty where conditions', () => {
      it('should handle where with empty string', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select('*').where('');

        const sql = qb.toString();

        // Empty string still adds WHERE clause
        expect(sql).toContain('WHERE ');
      });

      it('should handle FilterExpression with empty condition', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        const filter = new FilterExpression('');
        qb.select('*').where(filter);

        const sql = qb.toString();

        expect(sql).toContain('WHERE');
      });
    });

    describe('selectTokenize and selectTextSearch combined', () => {
      it('should support both selectTokenize and selectTextSearch in same query', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.selectTokenize('content', undefined, 'tokens', 'jieba').selectTextSearch(
          'content',
          'search query',
          'score',
        );

        const sql = qb.toString();

        expect(sql).toContain('TOKENIZE');
        expect(sql).toContain('TEXT_SEARCH');
        expect(sql).toContain('"tokens"');
        expect(sql).toContain('"score"');
      });

      it('should support select with both tokenize and text search and regular columns', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select(['id', 'name'])
          .selectTokenize('content', undefined, 'tokens')
          .selectTextSearch('content', 'query', 'relevance');

        const sql = qb.toString();

        expect(sql).toContain('id, name');
        expect(sql).toContain('TOKENIZE');
        expect(sql).toContain('TEXT_SEARCH');
      });
    });

    describe('complex JOIN chain combinations', () => {
      it('should support all join types in single query', () => {
        const qb = new QueryBuilder(mockConnection, 'users', 'u');
        qb.select('*')
          .innerJoin('orders', 'u.id = o.user_id', 'o')
          .leftJoin('payments', 'o.id = p.order_id', 'p')
          .rightJoin('refunds', 'p.id = r.payment_id', 'r')
          .fullJoin('logs', 'u.id = l.user_id', 'l');

        const sql = qb.toString();

        expect(sql).toContain('INNER JOIN');
        expect(sql).toContain('LEFT JOIN');
        expect(sql).toContain('RIGHT JOIN');
        expect(sql).toContain('FULL JOIN');
      });

      it('should support multiple joins with same table using different aliases', () => {
        const qb = new QueryBuilder(mockConnection, 'users', 'u');
        qb.select('*')
          .innerJoin('addresses', 'u.billing_addr_id = b.id', 'b')
          .innerJoin('addresses', 'u.shipping_addr_id = s.id', 's');

        const sql = qb.toString();

        expect(sql).toContain('"addresses" "b"');
        expect(sql).toContain('"addresses" "s"');
      });

      it('should support join with FilterExpression condition', () => {
        const qb = new QueryBuilder(mockConnection, 'users');
        const condition = Filter('users.id = orders.user_id AND orders.status = 1');
        qb.select('*').innerJoin('orders', condition);

        const sql = qb.toString();

        expect(sql).toContain('INNER JOIN');
        expect(sql).toContain('ON users.id = orders.user_id AND orders.status = 1');
      });

      it('should support cross join followed by inner join', () => {
        const qb = new QueryBuilder(mockConnection, 'table_a', 'a');
        qb.select('*').crossJoin('table_b', 'b').innerJoin('table_c', 'a.id = c.a_id', 'c');

        const sql = qb.toString();

        expect(sql).toContain('CROSS JOIN "table_b" "b"');
        expect(sql).toContain('INNER JOIN "table_c" "c"');
      });
    });

    describe('large limit and offset values', () => {
      it('should handle very large limit', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select('*').limit(1000000);

        const sql = qb.toString();

        expect(sql).toContain('LIMIT 1000000');
      });

      it('should handle very large offset', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select('*').offset(999999999);

        const sql = qb.toString();

        expect(sql).toContain('OFFSET 999999999');
      });

      it('should handle both large limit and offset', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select('*').limit(10000).offset(50000);

        const sql = qb.toString();

        expect(sql).toContain('LIMIT 10000 OFFSET 50000');
      });
    });

    describe('distance filters combination', () => {
      it('should use minDistance filter', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select('*').setDistanceColumn('distance').minDistance(0.3);

        const sql = qb.toString();

        expect(sql).toContain('>= 0.3');
        expect(sql).toContain('SELECT * FROM (SELECT');
      });

      it('should override distance filter when called multiple times', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select('*').setDistanceColumn('distance').minDistance(0.2).maxDistance(0.9);

        const sql = qb.toString();

        // Last call should override
        expect(sql).toContain('<= 0.9');
        expect(sql).not.toContain('>= 0.2');
      });

      it('should handle zero distance threshold', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select('*').setDistanceColumn('dist').minDistance(0);

        const sql = qb.toString();

        expect(sql).toContain('>= 0');
      });
    });

    describe('complex query combinations', () => {
      it('should handle all clauses together', () => {
        const qb = new QueryBuilder(mockConnection, 'products', 'p');
        qb.select({ id: 'product_id', name: 'product_name', price: null })
          .innerJoin('categories', 'p.category_id = c.id', 'c')
          .leftJoin('reviews', 'p.id = r.product_id', 'r')
          .where('p.active = true')
          .andWhere('p.price > 0')
          .orWhere('p.featured = true')
          .groupBy('p.category_id')
          .orderBy('p.created_at', 'desc')
          .limit(100)
          .offset(0);

        const sql = qb.toString();

        expect(sql).toContain('SELECT id AS "product_id"');
        expect(sql).toContain('FROM "products" "p"');
        expect(sql).toContain('INNER JOIN "categories" "c"');
        expect(sql).toContain('LEFT JOIN "reviews" "r"');
        expect(sql).toContain('WHERE p.active = true AND');
        expect(sql).toContain('p.price > 0 OR');
        expect(sql).toContain('p.featured = true');
        expect(sql).toContain('GROUP BY p.category_id');
        expect(sql).toContain('ORDER BY p.created_at DESC');
        expect(sql).toContain('LIMIT 100 OFFSET 0');
      });

      it('should support text search with filters and joins', () => {
        const qb = new QueryBuilder(mockConnection, 'articles', 'a');
        qb.select(['a.id', 'a.title'])
          .selectTextSearch('a.content', 'important topic', 'relevance')
          .innerJoin('authors', 'a.author_id = au.id', 'au')
          .where('a.published = true')
          .whereTextSearch('a.content', 'important topic', 0.5)
          .orderBy('relevance', 'desc')
          .limit(20);

        const sql = qb.toString();

        expect(sql).toContain('a.id, a.title');
        expect(sql).toContain('TEXT_SEARCH');
        expect(sql).toContain('"relevance"');
        expect(sql).toContain('INNER JOIN');
        expect(sql).toContain('> 0.5');
      });
    });

    describe('special characters in queries', () => {
      it('should handle special characters in where conditions', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select('*').where("name = 'O''Brien'"); // Escaped single quote

        const sql = qb.toString();

        expect(sql).toContain("O''Brien");
      });

      it('should handle unicode in where conditions', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select('*').where("name = '中文测试'");

        const sql = qb.toString();

        expect(sql).toContain('中文测试');
      });
    });

    describe('text search with all options', () => {
      it('should support text search with all parameters', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.selectTextSearch('content', 'search terms', 'score', 'phrase', 'AND', 'ik', {
          mode: 'smart',
        });

        const sql = qb.toString();

        expect(sql).toContain('TEXT_SEARCH');
      });

      it('should support tokenize with all parameters', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.selectTokenize('content', undefined, 'tokens', 'ik', { mode: 'smart' });

        const sql = qb.toString();

        expect(sql).toContain('TOKENIZE');
      });
    });

    describe('query execution edge cases', () => {
      it('should call connection.execute on submit', async () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select('*').where('id = 1');

        await qb.submit();

        expect(mockConnection.execute).toHaveBeenCalledWith(
          expect.stringContaining('WHERE id = 1'),
        );
      });

      it('should call connection.fetchone with generated SQL', async () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select(['id']).where('id = 1').limit(1);

        await qb.fetchone();

        expect(mockConnection.fetchone).toHaveBeenCalledWith(expect.stringContaining('LIMIT 1'));
      });

      it('should preserve result columns after fetchall', async () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select(['id', 'name']);

        await qb.fetchall();

        expect(qb.getResultColumns()).toEqual(['id', 'name']);
      });
    });

    describe('groupBy edge cases', () => {
      it('should support groupBy with aggregate functions', () => {
        const qb = new QueryBuilder(mockConnection, 'orders');
        qb.select(['customer_id', 'COUNT(*) as order_count', 'SUM(total) as total_spent']).groupBy(
          'customer_id',
        );

        const sql = qb.toString();

        expect(sql).toContain('COUNT(*)');
        expect(sql).toContain('SUM(total)');
        expect(sql).toContain('GROUP BY customer_id');
      });

      it('should override groupBy when called multiple times', () => {
        const qb = new QueryBuilder(mockConnection, 'test_table');
        qb.select(['category', 'COUNT(*)']).groupBy('category').groupBy('subcategory');

        const sql = qb.toString();

        // Second call should override first
        expect(sql).toContain('GROUP BY subcategory');
        expect(sql.match(/GROUP BY/g)?.length).toBe(1);
      });
    });
  });
});
