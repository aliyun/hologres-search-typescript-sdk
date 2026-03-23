/**
 * Integration tests for QueryBuilder functionality.
 *
 * Tests query building with real database execution including joins,
 * complex conditions, aggregations, and subqueries.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Client, Filter, FilterExpression, AndFilter, OrFilter, NotFilter } from '../../src';
import type { HoloTable } from '../../src';
import {
  shouldSkipIntegrationTests,
  generateTableName,
  createTestClient,
  cleanupTable,
} from './setup';

describe.skipIf(shouldSkipIntegrationTests())('QueryBuilder Integration Tests', () => {
  let client: Client;
  let tableName: string;
  let table: HoloTable;

  beforeAll(async () => {
    client = await createTestClient();
    tableName = generateTableName('query_builder_test');

    // Create test table
    const createTableSql = `
        CREATE TABLE IF NOT EXISTS ${tableName} (
          id INT PRIMARY KEY,
          name TEXT,
          age INT,
          city TEXT,
          salary NUMERIC(10, 2)
        );
      `;
    await client.execute(createTableSql, false);
    table = await client.openTable(tableName);
  });

  afterAll(async () => {
    await cleanupTable(client, tableName);
    await client.disconnect();
  });

  beforeEach(async () => {
    // Clear and insert test data before each test
    await table.truncate();
    await table.insertMulti([
      [1, 'Alice', 25, 'New York', 50000],
      [2, 'Bob', 30, 'San Francisco', 75000],
      [3, 'Charlie', 22, 'Los Angeles', 45000],
      [4, 'David', 35, 'Chicago', 85000],
      [5, 'Eve', 28, 'Boston', 65000],
    ]);
  });

  describe('Method chaining', () => {
    it('should chain select().where().orderBy().limit()', async () => {
      const results = (await table
        .select(['name', 'age'])
        .where('age > 25')
        .orderBy('age', 'asc')
        .limit(2)
        .fetchall()) as Record<string, unknown>[];

      expect(results).toHaveLength(2);
      expect(results[0].name).toBe('Eve');
      expect(results[1].name).toBe('Bob');
    });

    it('should chain multiple conditions with andWhere', async () => {
      const results = (await table
        .select('*')
        .where('age > 25')
        .andWhere("city != 'Chicago'")
        .fetchall()) as Record<string, unknown>[];

      expect(results).toHaveLength(2);
      results.forEach((r) => {
        expect(r.age).toBeGreaterThan(25);
        expect(r.city).not.toBe('Chicago');
      });
    });

    it('should chain multiple conditions with orWhere', async () => {
      const results = (await table
        .select('*')
        .where("city = 'New York'")
        .orWhere("city = 'Boston'")
        .fetchall()) as Record<string, unknown>[];

      expect(results).toHaveLength(2);
      results.forEach((r) => {
        expect(['New York', 'Boston']).toContain(r.city);
      });
    });
  });

  describe('FilterExpression', () => {
    it('should use Filter helper for simple conditions', async () => {
      const filter = Filter('age > 25');
      const results = (await table.select('*').where(filter).fetchall()) as Record<
        string,
        unknown
      >[];

      expect(results).toHaveLength(3);
    });

    it('should use FilterExpression with AND', async () => {
      const filter1 = new FilterExpression('age > 25');
      const filter2 = new FilterExpression("city = 'Boston'");
      const combined = filter1.and(filter2);

      const results = (await table.select('*').where(combined).fetchall()) as Record<
        string,
        unknown
      >[];

      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('Eve');
    });

    it('should use FilterExpression with OR', async () => {
      const filter1 = new FilterExpression("name = 'Alice'");
      const filter2 = new FilterExpression("name = 'Bob'");
      const combined = filter1.or(filter2);

      const results = (await table.select('*').where(combined).fetchall()) as Record<
        string,
        unknown
      >[];

      expect(results).toHaveLength(2);
    });

    it('should use FilterExpression with NOT', async () => {
      const filter = new FilterExpression('age > 25').not();

      const results = (await table.select('*').where(filter).fetchall()) as Record<
        string,
        unknown
      >[];

      expect(results).toHaveLength(2);
      results.forEach((r) => {
        expect(r.age).toBeLessThanOrEqual(25);
      });
    });

    it('should handle complex nested conditions', async () => {
      // (age > 25 AND city = 'Chicago') OR name = 'Alice'
      const filter1 = new FilterExpression('age > 25');
      const filter2 = new FilterExpression("city = 'Chicago'");
      const filter3 = new FilterExpression("name = 'Alice'");
      const combined = filter1.and(filter2).or(filter3);

      const results = (await table.select('*').where(combined).fetchall()) as Record<
        string,
        unknown
      >[];

      expect(results.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Aggregation queries', () => {
    it('should execute COUNT aggregation', async () => {
      const result = (await table.select('COUNT(*) as count').fetchone()) as Record<
        string,
        unknown
      >;

      expect(Number(result.count)).toBe(5);
    });

    it('should execute COUNT with condition', async () => {
      const result = (await table
        .select('COUNT(*) as count')
        .where('age > 25')
        .fetchone()) as Record<string, unknown>;

      expect(Number(result.count)).toBe(3);
    });

    it('should execute SUM aggregation', async () => {
      const result = (await table.select('SUM(salary) as total').fetchone()) as Record<
        string,
        unknown
      >;

      expect(Number(result.total)).toBe(320000);
    });

    it('should execute AVG aggregation', async () => {
      const result = (await table.select('AVG(age) as avg_age').fetchone()) as Record<
        string,
        unknown
      >;

      expect(Number(result.avg_age)).toBe(28); // (25+30+22+35+28)/5 = 28
    });

    it('should execute MIN and MAX aggregations', async () => {
      const minResult = (await table.select('MIN(age) as min_age').fetchone()) as Record<
        string,
        unknown
      >;

      const maxResult = (await table.select('MAX(age) as max_age').fetchone()) as Record<
        string,
        unknown
      >;

      expect(Number(minResult.min_age)).toBe(22);
      expect(Number(maxResult.max_age)).toBe(35);
    });

    it('should group by with aggregation', async () => {
      // Add duplicate city for grouping test
      await table.insertMulti([[6, 'Frank', 32, 'New York', 70000]]);

      const results = (await table
        .select(['city', 'COUNT(*) as count'])
        .groupBy('city')
        .orderBy('count', 'desc')
        .fetchall()) as Record<string, unknown>[];

      expect(results.length).toBeGreaterThan(0);
      expect(Number(results[0].count)).toBe(2); // New York has 2 people
    });
  });

  describe('DISTINCT queries', () => {
    beforeEach(async () => {
      // Add duplicate city
      await table.insertMulti([[6, 'Frank', 32, 'New York', 70000]]);
    });

    it('should select distinct values', async () => {
      const results = (await table.select('DISTINCT city').fetchall()) as Record<string, unknown>[];

      expect(results).toHaveLength(5); // 5 unique cities
    });
  });

  describe('JOIN queries', () => {
    let ordersTableName: string;
    let ordersTable: HoloTable;

    beforeAll(async () => {
      // Create orders table for join tests
      ordersTableName = generateTableName('orders_test');
      const createOrdersSql = `
          CREATE TABLE IF NOT EXISTS ${ordersTableName} (
            order_id INT PRIMARY KEY,
            user_id INT,
            product TEXT,
            amount NUMERIC(10, 2)
          );
        `;
      await client.execute(createOrdersSql, false);
      ordersTable = await client.openTable(ordersTableName);
    });

    afterAll(async () => {
      await cleanupTable(client, ordersTableName);
    });

    beforeEach(async () => {
      await ordersTable.truncate();
      await ordersTable.insertMulti([
        [1, 1, 'Laptop', 1200],
        [2, 1, 'Mouse', 50],
        [3, 2, 'Keyboard', 100],
        [4, 3, 'Monitor', 300],
      ]);
    });

    it('should perform INNER JOIN', async () => {
      const results = (await table
        .setTableAlias('u')
        .select(['u.name', 'o.product', 'o.amount'])
        .join(ordersTableName, 'u.id = o.user_id', 'o') // table, condition, alias
        .orderBy('u.id', 'asc')
        .fetchall()) as Record<string, unknown>[];

      expect(results.length).toBeGreaterThan(0);
      expect(results[0]).toHaveProperty('name');
      expect(results[0]).toHaveProperty('product');
    });

    it('should perform LEFT JOIN', async () => {
      const results = (await table
        .setTableAlias('u')
        .select(['u.name', 'o.product'])
        .leftJoin(ordersTableName, 'u.id = o.user_id', 'o') // table, condition, alias
        .orderBy('u.id', 'asc')
        .fetchall()) as Record<string, unknown>[];

      // Should include users without orders
      expect(results.length).toBeGreaterThan(0);
    });

    it('should perform JOIN with GROUP BY', async () => {
      const results = (await table
        .setTableAlias('u')
        .select(['u.name', 'SUM(o.amount) as total_spent'])
        .join(ordersTableName, 'u.id = o.user_id', 'o') // table, condition, alias
        .groupBy('u.name')
        .fetchall()) as Record<string, unknown>[];

      expect(results.length).toBeGreaterThan(0);
    });
  });

  describe('Subqueries', () => {
    it('should handle subquery in WHERE clause', async () => {
      // Get users with above average salary
      const avgResult = (await table.select('AVG(salary) as avg_salary').fetchone()) as Record<
        string,
        unknown
      >;

      const avgSalary = Number(avgResult.avg_salary);

      const results = (await table.select('*').where(`salary > ${avgSalary}`).fetchall()) as Record<
        string,
        unknown
      >[];

      results.forEach((r) => {
        expect(Number(r.salary)).toBeGreaterThan(avgSalary);
      });
    });
  });

  describe('buildQuery() from client', () => {
    it('should build query from client', async () => {
      const qb = client.buildQuery(tableName);

      const results = (await qb.select(['name', 'age']).where('age > 25').fetchall()) as Record<
        string,
        unknown
      >[];

      expect(results).toHaveLength(3);
    });
  });

  describe('Query result methods', () => {
    it('should use fetchone() to get single result', async () => {
      const result = (await table.select('*').orderBy('id', 'asc').limit(1).fetchone()) as Record<
        string,
        unknown
      >;

      expect(result).toBeDefined();
      expect(result.id).toBe(1);
    });

    it('should use fetchall() to get all results', async () => {
      const results = (await table.select('*').fetchall()) as Record<string, unknown>[];

      expect(results).toHaveLength(5);
    });

    it('should use fetchmany() to get limited results', async () => {
      const results = (await table.select('*').orderBy('id', 'asc').fetchmany(3)) as Record<
        string,
        unknown
      >[];

      expect(results).toHaveLength(3);
    });
  });

  describe('Complex query scenarios', () => {
    it('should handle complex query with multiple features', async () => {
      const results = (await table
        .select(['name', 'age', 'city', 'salary'])
        .where('age >= 25')
        .andWhere('salary > 50000')
        .orderBy('salary', 'desc')
        .limit(3)
        .fetchall()) as Record<string, unknown>[];

      expect(results.length).toBeLessThanOrEqual(3);
      results.forEach((r) => {
        expect(r.age).toBeGreaterThanOrEqual(25);
        expect(Number(r.salary)).toBeGreaterThan(50000);
      });

      // Results should be sorted by salary desc
      for (let i = 1; i < results.length; i++) {
        expect(Number(results[i - 1].salary)).toBeGreaterThanOrEqual(Number(results[i].salary));
      }
    });
  });

  describe('AndFilter/OrFilter/NotFilter factory functions', () => {
    it('should use AndFilter with mixed string and FilterExpression args', async () => {
      const combined = AndFilter('age > 25', new FilterExpression("city = 'Boston'"));

      const results = (await table.select('*').where(combined).fetchall()) as Record<
        string,
        unknown
      >[];

      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('Eve');
    });

    it('should use OrFilter with mixed string and FilterExpression args', async () => {
      const combined = OrFilter("name = 'Alice'", new FilterExpression("name = 'Charlie'"));

      const results = (await table.select('*').where(combined).fetchall()) as Record<
        string,
        unknown
      >[];

      expect(results).toHaveLength(2);
      results.forEach((r) => {
        expect(['Alice', 'Charlie']).toContain(r.name);
      });
    });

    it('should use NotFilter with string and FilterExpression', async () => {
      // NotFilter with string
      const notStr = NotFilter('age > 30');
      const results1 = (await table.select('*').where(notStr).fetchall()) as Record<
        string,
        unknown
      >[];
      results1.forEach((r) => {
        expect(r.age).toBeLessThanOrEqual(30);
      });

      // NotFilter with FilterExpression
      const notExpr = NotFilter(new FilterExpression("city = 'Chicago'"));
      const results2 = (await table.select('*').where(notExpr).fetchall()) as Record<
        string,
        unknown
      >[];
      results2.forEach((r) => {
        expect(r.city).not.toBe('Chicago');
      });
    });
  });
});
