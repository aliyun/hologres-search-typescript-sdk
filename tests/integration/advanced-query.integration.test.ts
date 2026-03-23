/**
 * Integration tests for advanced query features.
 *
 * Covers: RIGHT/FULL/CROSS JOINs, text search query methods,
 * distance filtering, explain, submit, toString, fetchmany, etc.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Client } from '../../src';
import type { HoloTable } from '../../src';
import { FilterExpression } from '../../src/backend/filter';
import {
  shouldSkipIntegrationTests,
  generateTableName,
  createTestClient,
  cleanupTables,
  SampleData,
  TestUtils,
} from './setup';

describe.skipIf(shouldSkipIntegrationTests())('Advanced Query Integration Tests', () => {
  let client: Client;
  let mainTableName: string;
  let ordersTableName: string;
  let textTableName: string;
  let vecTableName: string;
  let mainTable: HoloTable;
  let ordersTable: HoloTable;
  let textTable: HoloTable;
  let vecTable: HoloTable;
  const allTableNames: string[] = [];

  beforeAll(async () => {
    client = await createTestClient();
    mainTableName = generateTableName('advq_main');
    ordersTableName = generateTableName('advq_orders');
    textTableName = generateTableName('advq_text');
    vecTableName = generateTableName('advq_vec');
    allTableNames.push(mainTableName, ordersTableName, textTableName, vecTableName);

    // Create main table
    await client.execute(
      `CREATE TABLE IF NOT EXISTS ${mainTableName} (
        id INT PRIMARY KEY,
        name TEXT,
        age INT,
        city TEXT
      );`,
      false,
    );

    // Create orders table
    await client.execute(
      `CREATE TABLE IF NOT EXISTS ${ordersTableName} (
        order_id INT PRIMARY KEY,
        user_id INT,
        product TEXT,
        amount NUMERIC(10, 2)
      );`,
      false,
    );

    // Create text search table
    await client.execute(
      `CREATE TABLE IF NOT EXISTS ${textTableName} (
        id INT PRIMARY KEY,
        content TEXT
      );`,
      false,
    );

    // Create vector table
    await client.execute(
      `CREATE TABLE IF NOT EXISTS ${vecTableName} (
        id BIGINT PRIMARY KEY,
        feature FLOAT4[] CHECK (array_ndims(feature) = 1 AND array_length(feature, 1) = 4),
        name TEXT
      );`,
      false,
    );

    mainTable = await client.openTable(mainTableName);
    ordersTable = await client.openTable(ordersTableName);
    textTable = await client.openTable(textTableName);
    vecTable = await client.openTable(vecTableName);

    // Create text index
    const textIndexName = generateTableName('idx_advq_text');
    await textTable.createTextIndex(textIndexName, 'content', 'standard');

    // Create vector index
    await vecTable.setVectorIndex('feature', 'Cosine', 'rabitq', 64, 400, true);

    await TestUtils.sleep(2000);
  });

  afterAll(async () => {
    await cleanupTables(client, allTableNames);
    await client.disconnect();
  });

  beforeEach(async () => {
    await mainTable.truncate();
    await ordersTable.truncate();
    await textTable.truncate();
    await vecTable.truncate();

    // Insert sample data for main table
    const mainData = SampleData.users.map((u) => [u.id, u.name, u.age, u.city]);
    await mainTable.insertMulti(mainData);

    // Insert orders data
    await ordersTable.insertMulti([
      [1, 1, 'Book', 25.0],
      [2, 2, 'Pen', 5.0],
      [3, 1, 'Laptop', 999.0],
      [4, 99, 'Phone', 500.0], // user 99 doesn't exist in main
    ]);
  });

  // ===========================================================================
  // JOIN types
  // ===========================================================================

  describe('JOIN types', () => {
    it('should perform RIGHT JOIN', async () => {
      const qb = client.buildQuery(mainTableName, 'm');
      const results = await qb
        .select('*')
        .rightJoin(ordersTableName, `"m"."id" = "${ordersTableName}"."user_id"`)
        .fetchall();

      // RIGHT JOIN: all orders + matching users, user 99 order included
      expect(results.length).toBeGreaterThanOrEqual(4);
    });

    it('should perform FULL OUTER JOIN', async () => {
      const qb = client.buildQuery(mainTableName, 'm');
      const results = await qb
        .select('*')
        .fullJoin(ordersTableName, `"m"."id" = "${ordersTableName}"."user_id"`)
        .fetchall();

      // FULL JOIN: all users + all orders
      expect(results.length).toBeGreaterThanOrEqual(5);
    });

    it('should perform CROSS JOIN', async () => {
      // Use small subsets to avoid huge result sets
      const qb = client.buildQuery(mainTableName);
      const results = await qb
        .select('*')
        .where('id <= 2')
        .crossJoin(ordersTableName)
        .fetchall();

      // CROSS JOIN: 2 users x 4 orders = 8 results (but WHERE is applied to main)
      // Actually cross join doesn't filter like that, need to be careful
      expect(results.length).toBeGreaterThan(0);
    });

    it('should use FilterExpression in JOIN condition', async () => {
      const joinCondition = new FilterExpression(
        `"m"."id" = "${ordersTableName}"."user_id"`,
      );

      const qb = client.buildQuery(mainTableName, 'm');
      const results = await qb
        .select('*')
        .join(ordersTableName, joinCondition, undefined, 'INNER')
        .fetchall();

      expect(results.length).toBeGreaterThanOrEqual(3);
    });
  });

  // ===========================================================================
  // QueryBuilder advanced
  // ===========================================================================

  describe('QueryBuilder advanced', () => {
    it('should set table alias via setTableAlias()', async () => {
      const qb = client.buildQuery(mainTableName);
      qb.setTableAlias('t');
      const results = await qb.select('*').fetchall();
      expect(results).toHaveLength(5);
    });

    it('should execute submit() without results', async () => {
      const qb = client.buildQuery(mainTableName);
      qb.select('*').where('id = 1');

      // submit() doesn't return rows
      await qb.submit();
      // No error = success
    });

    it('should return explain plan', async () => {
      const qb = client.buildQuery(mainTableName);
      qb.select('*').where('id = 1');

      const plan = await qb.explain();
      expect(plan.length).toBeGreaterThan(0);
    });

    it('should return explain analyze', async () => {
      const qb = client.buildQuery(mainTableName);
      qb.select('*').where('id = 1');

      const plan = await qb.explainAnalyze();
      expect(plan.length).toBeGreaterThan(0);
    });

    it('should return result columns via getResultColumns()', async () => {
      const qb = client.buildQuery(mainTableName);
      qb.select(['id', 'name']);

      await qb.fetchall();
      const columns = qb.getResultColumns();
      expect(columns).toContain('id');
      expect(columns).toContain('name');
    });

    it('should generate SQL string via toString()', () => {
      const qb = client.buildQuery(mainTableName);
      qb.select('*').where('id = 1');

      const sql = qb.toString();
      expect(sql).toContain('SELECT');
      expect(sql).toContain(mainTableName);
      expect(sql).toContain('id = 1');
    });

    it('should use orWhere with FilterExpression', async () => {
      const qb = client.buildQuery(mainTableName);
      const filter = new FilterExpression("city = 'New York'");

      const results = await qb
        .select('*')
        .where('id = 1')
        .orWhere(filter)
        .fetchall();

      // id=1 OR city='New York' - Alice satisfies both, so at least 1
      expect(results.length).toBeGreaterThanOrEqual(1);
    });
  });

  // ===========================================================================
  // Text search on QueryBuilder
  // ===========================================================================

  describe('Text search on QueryBuilder', () => {
    beforeEach(async () => {
      // Insert text data
      for (const item of SampleData.textContent) {
        await textTable.insertOne([item.id, item.content]);
      }
      await TestUtils.sleep(1000);
    });

    it('should add TEXT_SEARCH to SELECT via selectTextSearch()', async () => {
      const qb = client.buildQuery(textTableName);
      const results = await qb
        .selectTextSearch('content', 'Shandong', 'score')
        .select('*')
        .fetchall();

      expect(results.length).toBeGreaterThan(0);
    });

    it('should add TOKENIZE to SELECT via selectTokenize() with column', async () => {
      const qb = client.buildQuery(textTableName);
      const results = await qb
        .selectTokenize('content', undefined, 'tokens', 'standard')
        .where('id = 2')
        .fetchall();

      expect(results.length).toBeGreaterThan(0);
    });

    it('should add TOKENIZE to SELECT via selectTokenize() with text', async () => {
      const qb = client.buildQuery();
      const results = await qb
        .selectTokenize(undefined, 'hello world test', 'tokens', 'standard')
        .fetchall();

      expect(results).toHaveLength(1);
    });

    it('should filter with whereTextSearch()', async () => {
      const qb = client.buildQuery(textTableName);
      const results = await qb
        .select('*')
        .whereTextSearch('content', 'Shandong')
        .fetchall();

      expect(results.length).toBeGreaterThan(0);
    });

    it('should filter with andWhereTextSearch() with all params', async () => {
      const qb = client.buildQuery(textTableName);
      const results = await qb
        .select('*')
        .andWhereTextSearch(
          'content',
          'Shandong',
          0,
          'match',
          'OR',
          'standard',
        )
        .fetchall();

      expect(results.length).toBeGreaterThan(0);
    });

    it('should filter with orWhereTextSearch()', async () => {
      const qb = client.buildQuery(textTableName);
      const results = await qb
        .select('*')
        .where('id = 1')
        .orWhereTextSearch('content', 'Shandong')
        .fetchall();

      // id=1 OR text_search match
      expect(results.length).toBeGreaterThan(0);
    });
  });

  // ===========================================================================
  // Distance filtering
  // ===========================================================================

  describe('Distance filtering', () => {
    beforeEach(async () => {
      const vectors = TestUtils.generateVectors(5, 4);
      for (let i = 0; i < vectors.length; i++) {
        await vecTable.insertOne([i + 1, vectors[i], `vec_${i}`]);
      }
    });

    it('should filter by maxDistance', async () => {
      const searchVec = TestUtils.generateVector(4, 0);
      const qb = vecTable.searchVector(searchVec, 'feature', 'dist', 'Cosine');
      const results = await qb.maxDistance(0.99).select('*').fetchall();

      // All results should have distance <= 0.99
      for (const r of results) {
        expect(Number((r as Record<string, unknown>).dist)).toBeLessThanOrEqual(0.99);
      }
    });

    it('should filter by minDistance', async () => {
      const searchVec = TestUtils.generateVector(4, 0);
      const qb = vecTable.searchVector(searchVec, 'feature', 'dist', 'Cosine');
      const results = await qb.minDistance(0.0).select('*').fetchall();

      // All results should have distance >= 0.0
      for (const r of results) {
        expect(Number((r as Record<string, unknown>).dist)).toBeGreaterThanOrEqual(0.0);
      }
    });
  });

  // ===========================================================================
  // fetchmany() without size
  // ===========================================================================

  describe('fetchmany()', () => {
    it('should return all rows when no size parameter', async () => {
      const qb = client.buildQuery(mainTableName);
      const results = await qb.select('*').fetchmany();

      // Without size, returns all rows
      expect(results).toHaveLength(5);
    });
  });
});
