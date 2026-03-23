/**
 * Integration tests for Client wrapper methods.
 *
 * Covers client.ts wrapper methods that delegate to _findTable + table methods,
 * and the _findTable() cache behavior.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Client } from '../../src';
import {
  shouldSkipIntegrationTests,
  generateTableName,
  createTestClient,
  cleanupTables,
} from './setup';

describe.skipIf(shouldSkipIntegrationTests())('Client Wrapper Integration Tests', () => {
  let client: Client;
  let crudTableName: string;
  let vecTableName: string;
  const allTableNames: string[] = [];

  beforeAll(async () => {
    client = await createTestClient();
    crudTableName = generateTableName('cw_crud');
    vecTableName = generateTableName('cw_vec');
    allTableNames.push(crudTableName, vecTableName);

    await client.execute(
      `CREATE TABLE IF NOT EXISTS ${crudTableName} (
        id INT PRIMARY KEY,
        name TEXT,
        age INT
      );`,
      false,
    );

    await client.execute(
      `CREATE TABLE IF NOT EXISTS ${vecTableName} (
        id BIGINT PRIMARY KEY,
        feature FLOAT4[] CHECK (array_ndims(feature) = 1 AND array_length(feature, 1) = 4),
        name TEXT
      );`,
      false,
    );
  });

  afterAll(async () => {
    await cleanupTables(client, allTableNames);
    await client.disconnect();
  });

  // ===========================================================================
  // Client.insertOne() wrapper
  // ===========================================================================

  describe('Client.insertOne() wrapper', () => {
    beforeEach(async () => {
      const table = await client.openTable(crudTableName);
      await table.truncate();
    });

    it('should insert one record via client wrapper', async () => {
      await client.insertOne(crudTableName, [1, 'Alice', 25]);

      const table = await client.openTable(crudTableName);
      const result = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(result.name).toBe('Alice');
      expect(result.age).toBe(25);
    });

    it('should insert with column names via client wrapper', async () => {
      await client.insertOne(crudTableName, [1, 'Bob'], ['id', 'name']);

      const table = await client.openTable(crudTableName);
      const result = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(result.name).toBe('Bob');
      expect(result.age).toBeNull();
    });
  });

  // ===========================================================================
  // Client.insertMulti() wrapper
  // ===========================================================================

  describe('Client.insertMulti() wrapper', () => {
    beforeEach(async () => {
      const table = await client.openTable(crudTableName);
      await table.truncate();
    });

    it('should insert multiple records via client wrapper', async () => {
      await client.insertMulti(crudTableName, [
        [1, 'Alice', 25],
        [2, 'Bob', 30],
      ]);

      const table = await client.openTable(crudTableName);
      const results = (await table.select('*').orderBy('id', 'asc').fetchall()) as Record<
        string,
        unknown
      >[];
      expect(results).toHaveLength(2);
      expect(results[0].name).toBe('Alice');
      expect(results[1].name).toBe('Bob');
    });

    it('should insert multiple with column names via client wrapper', async () => {
      await client.insertMulti(
        crudTableName,
        [
          [1, 'Alice'],
          [2, 'Bob'],
        ],
        ['id', 'name'],
      );

      const table = await client.openTable(crudTableName);
      const results = (await table.select('*').orderBy('id', 'asc').fetchall()) as Record<
        string,
        unknown
      >[];
      expect(results).toHaveLength(2);
      expect(results[0].age).toBeNull();
    });
  });

  // ===========================================================================
  // Client._findTable() cache
  // ===========================================================================

  describe('Client._findTable() cache', () => {
    it('should cache table after first insertOne call', async () => {
      // Create a fresh client to ensure clean cache
      const freshClient = await createTestClient();
      const freshTable = generateTableName('cw_cache');
      allTableNames.push(freshTable);

      await freshClient.execute(
        `CREATE TABLE IF NOT EXISTS ${freshTable} (id INT PRIMARY KEY, name TEXT);`,
        false,
      );

      // First call should open and cache
      await freshClient.insertOne(freshTable, [1, 'Test']);
      // Second call should use cache (no error = success)
      await freshClient.insertOne(freshTable, [2, 'Test2']);

      const table = await freshClient.openTable(freshTable);
      const results = await table.select('*').fetchall();
      expect(results).toHaveLength(2);

      await freshClient.disconnect();
    });

    it('should hit cache on second insertOne call to same table', async () => {
      const table = await client.openTable(crudTableName);
      await table.truncate();

      // First call through client wrapper
      await client.insertOne(crudTableName, [1, 'First']);
      // Second call should use cached table
      await client.insertOne(crudTableName, [2, 'Second']);

      const results = (await table.select('*').fetchall()) as Record<string, unknown>[];
      expect(results).toHaveLength(2);
    });
  });

  // ===========================================================================
  // Client.setVectorIndex() wrapper
  // ===========================================================================

  describe('Client.setVectorIndex() wrapper', () => {
    it('should set vector index with default params via client', async () => {
      await client.setVectorIndex(vecTableName, 'feature', 'Cosine', 'rabitq', 64, 400, true);

      // Verify by getting index info
      const table = await client.openTable(vecTableName);
      const info = await table.getVectorIndexInfo();
      expect(info).toBeDefined();
    });

    it('should set vector index with custom params via client', async () => {
      await client.setVectorIndex(
        vecTableName,
        'feature',
        'Euclidean',
        'rabitq',
        32, // maxDegree
        200, // efConstruction
        true, // useReorder
        'fp32', // preciseQuantizationType
        'block_memory_io', // preciseIoType
        2048, // maxTotalSizeToMergeMb
        8, // buildThreadCount
      );

      const table = await client.openTable(vecTableName);
      const info = await table.getVectorIndexInfo();
      expect(info).toBeDefined();
    });
  });

  // ===========================================================================
  // Client.setVectorIndexes() wrapper
  // ===========================================================================

  describe('Client.setVectorIndexes() wrapper', () => {
    it('should set multiple vector indexes via client', async () => {
      await client.setVectorIndexes(vecTableName, {
        feature: {
          distanceMethod: 'Cosine',
          baseQuantizationType: 'rabitq',
          maxDegree: 32,
          efConstruction: 200,
          useReorder: true,
        },
      });

      const table = await client.openTable(vecTableName);
      const info = await table.getVectorIndexInfo();
      expect(info).toBeDefined();
    });
  });

  // ===========================================================================
  // Client.deleteVectorIndexes() wrapper
  // ===========================================================================

  describe('Client.deleteVectorIndexes() wrapper', () => {
    it('should delete vector indexes via client', async () => {
      // First set an index
      await client.setVectorIndex(vecTableName, 'feature', 'Cosine', 'rabitq', 64, 400, true);
      // Then delete it
      await client.deleteVectorIndexes(vecTableName);

      // No error = success
    });
  });

  // ===========================================================================
  // Client.buildQuery() with alias
  // ===========================================================================

  describe('Client.buildQuery() with alias', () => {
    it('should build query with tableName and tableAlias', async () => {
      const table = await client.openTable(crudTableName);
      await table.truncate();
      await table.insertOne([1, 'Alice', 25]);

      const qb = client.buildQuery(crudTableName, 'tb');
      const results = await qb.select('*').fetchall();
      expect(results).toHaveLength(1);
      expect((results[0] as Record<string, unknown>).name).toBe('Alice');
    });
  });

  // ===========================================================================
  // Client.dropTable() cache cleanup
  // ===========================================================================

  describe('Client.dropTable() cache cleanup', () => {
    it('should clear opened table from cache when dropping', async () => {
      const dropTableName = generateTableName('cw_drop');

      await client.execute(
        `CREATE TABLE IF NOT EXISTS ${dropTableName} (id INT PRIMARY KEY);`,
        false,
      );

      // Open table to put it in cache
      await client.openTable(dropTableName);

      // Drop should clear from cache
      await client.dropTable(dropTableName);

      const exists = await client.checkTableExist(dropTableName);
      expect(exists).toBe(false);
    });
  });
});
