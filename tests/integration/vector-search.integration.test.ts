/**
 * Integration tests for vector search functionality.
 *
 * Tests vector indexing and similarity search operations with a real Hologres database.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Client } from '../../src';
import type { HoloTable, DistanceType, BaseQuantizationType } from '../../src';
import {
  shouldSkipIntegrationTests,
  generateTableName,
  createTestClient,
  cleanupTable,
  TestUtils,
} from './setup';

describe.skipIf(shouldSkipIntegrationTests())('Vector Search Integration Tests', () => {
  let client: Client;
  let tableName: string;
  let table: HoloTable;
  const vectorDimension = 4;

  beforeAll(async () => {
    client = await createTestClient();
    tableName = generateTableName('vector_test');

    // Create table with vector columns
    const createTableSql = `
        CREATE TABLE IF NOT EXISTS ${tableName} (
          id BIGINT PRIMARY KEY,
          feature FLOAT4[] CHECK (array_ndims(feature) = 1 AND array_length(feature, 1) = ${vectorDimension}),
          name TEXT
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
    // Clear table and reset indexes before each test
    await table.truncate();
    try {
      await table.deleteVectorIndexes();
    } catch {
      // Ignore if no indexes exist
    }
  });

  describe('setVectorIndex()', () => {
    it('should create vector index with Cosine distance', async () => {
      await table.setVectorIndex('feature', 'Cosine', 'sq8_uniform');

      const indexInfo = await table.getVectorIndexInfo();

      expect(indexInfo).toBeDefined();
      expect(indexInfo).not.toBeNull();
      expect(typeof indexInfo).toBe('object');
      // indexInfo should contain 'feature' key
      expect(indexInfo).toHaveProperty('feature');
    });

    it('should create vector index with Euclidean distance', async () => {
      await table.setVectorIndex('feature', 'Euclidean', 'sq8');

      const indexInfo = await table.getVectorIndexInfo();

      expect(indexInfo).toBeDefined();
    });

    it('should create vector index with InnerProduct distance', async () => {
      await table.setVectorIndex('feature', 'InnerProduct', 'fp16');

      const indexInfo = await table.getVectorIndexInfo();

      expect(indexInfo).toBeDefined();
    });
  });

  describe('setVectorIndexes()', () => {
    it('should create multiple vector indexes with different configs', async () => {
      // First create another column for testing multiple indexes
      const multiColTableName = generateTableName('vector_multi_test');
      const createSql = `
          CREATE TABLE IF NOT EXISTS ${multiColTableName} (
            id BIGINT PRIMARY KEY,
            feature1 FLOAT4[] CHECK (array_ndims(feature1) = 1 AND array_length(feature1, 1) = ${vectorDimension}),
            feature2 FLOAT4[] CHECK (array_ndims(feature2) = 1 AND array_length(feature2, 1) = ${vectorDimension}),
            name TEXT
          );
        `;
      await client.execute(createSql, false);
      const multiTable = await client.openTable(multiColTableName);

      try {
        await multiTable.setVectorIndexes({
          feature1: {
            distanceMethod: 'Cosine',
            baseQuantizationType: 'sq8_uniform',
          },
          feature2: {
            distanceMethod: 'Euclidean',
            baseQuantizationType: 'sq8',
          },
        });

        const indexInfo = await multiTable.getVectorIndexInfo();
        expect(indexInfo).toBeDefined();
      } finally {
        await cleanupTable(client, multiColTableName);
      }
    });
  });

  describe('getVectorIndexInfo()', () => {
    it('should return index information after creating index', async () => {
      await table.setVectorIndex('feature', 'Cosine', 'sq8_uniform');

      const indexInfo = await table.getVectorIndexInfo();

      expect(indexInfo).toBeDefined();
      expect(indexInfo).not.toBeNull();
      expect(typeof indexInfo).toBe('object');
      expect(indexInfo).toHaveProperty('feature');
    });
  });

  describe('Vector data operations', () => {
    beforeEach(async () => {
      // Insert test data with vectors
      const vectors = TestUtils.generateVectors(5, vectorDimension);
      await table.insertMulti([
        [1, vectors[0], 'Alice'],
        [2, vectors[1], 'Bob'],
        [3, vectors[2], 'Charlie'],
        [4, vectors[3], 'David'],
        [5, vectors[4], 'Eve'],
      ]);
    });

    it('should insert and retrieve vector data', async () => {
      const result = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;

      expect(result).toBeDefined();
      expect(result.feature).toBeDefined();
      expect(Array.isArray(result.feature)).toBe(true);
      expect((result.feature as number[]).length).toBe(vectorDimension);
    });

    it('should retrieve vectors with select', async () => {
      const results = (await table.select(['id', 'feature']).fetchall()) as Record<
        string,
        unknown
      >[];

      expect(results).toHaveLength(5);
      results.forEach((r) => {
        expect(r.feature).toBeDefined();
        expect(Array.isArray(r.feature)).toBe(true);
      });
    });
  });

  describe('searchVector()', () => {
    beforeEach(async () => {
      // Create index and insert data
      await table.setVectorIndex('feature', 'Cosine', 'sq8_uniform');

      const vectors = TestUtils.generateVectors(5, vectorDimension);
      await table.insertMulti([
        [1, vectors[0], 'Alice'],
        [2, vectors[1], 'Bob'],
        [3, vectors[2], 'Charlie'],
        [4, vectors[3], 'David'],
        [5, vectors[4], 'Eve'],
      ]);

      // Vacuum to ensure index is built
      await table.vacuum();
    });

    it('should perform basic vector search', async () => {
      const queryVector = TestUtils.generateVector(vectorDimension, 0.1);

      const results = (await table
        .searchVector(queryVector, 'feature', undefined, 'Cosine')
        .limit(3)
        .fetchall()) as Record<string, unknown>[];

      expect(results).toBeDefined();
      expect(results.length).toBeLessThanOrEqual(3);
    });

    it('should return results with distance values', async () => {
      const queryVector = TestUtils.generateVector(vectorDimension, 0.1);

      const results = (await table
        .searchVector(queryVector, 'feature', 'approx_cosine_distance', 'Cosine')
        .limit(5)
        .fetchall()) as Record<string, unknown>[];

      expect(results).toBeDefined();
      // Distance column should be present
      results.forEach((r) => {
        expect(r).toHaveProperty('approx_cosine_distance');
      });
    });

    it('should limit search results', async () => {
      const queryVector = TestUtils.generateVector(vectorDimension, 0.5);

      const results = (await table
        .searchVector(queryVector, 'feature', undefined, 'Cosine')
        .limit(2)
        .fetchall()) as Record<string, unknown>[];

      expect(results.length).toBeLessThanOrEqual(2);
    });

    it('should combine vector search with where condition', async () => {
      const queryVector = TestUtils.generateVector(vectorDimension, 0.3);

      const results = (await table
        .searchVector(queryVector, 'feature', 'distance', 'Cosine')
        .select(['id', 'name', 'feature'])
        .andWhere('id > 2')
        .limit(10)
        .fetchall()) as Record<string, unknown>[];

      // Verify filter condition is applied
      results.forEach((r) => {
        expect(r).toHaveProperty('id');
        expect(Number(r.id)).toBeGreaterThan(2);
      });
    });

    it('should combine vector search with select columns', async () => {
      const queryVector = TestUtils.generateVector(vectorDimension, 0.2);

      const results = (await table
        .searchVector(queryVector, 'feature', 'distance', 'Cosine')
        .select(['id', 'name'])
        .limit(3)
        .fetchall()) as Record<string, unknown>[];

      expect(results).toBeDefined();
      results.forEach((r) => {
        expect(r).toHaveProperty('id');
        expect(r).toHaveProperty('name');
      });
    });
  });

  describe('Vector search with different distance types', () => {
    const testDistanceType = async (
      distanceType: DistanceType,
      quantization: BaseQuantizationType,
    ) => {
      const testTableName = generateTableName(`vector_${distanceType.toLowerCase()}`);
      const createSql = `
          CREATE TABLE IF NOT EXISTS ${testTableName} (
            id BIGINT PRIMARY KEY,
            feature FLOAT4[] CHECK (array_ndims(feature) = 1 AND array_length(feature, 1) = ${vectorDimension}),
            name TEXT
          );
        `;
      await client.execute(createSql, false);
      const testTable = await client.openTable(testTableName);

      try {
        await testTable.setVectorIndex('feature', distanceType, quantization);

        const vectors = TestUtils.generateVectors(3, vectorDimension);
        await testTable.insertMulti([
          [1, vectors[0], 'A'],
          [2, vectors[1], 'B'],
          [3, vectors[2], 'C'],
        ]);

        await testTable.vacuum();

        const queryVector = TestUtils.generateVector(vectorDimension, 0.1);
        const results = (await testTable
          .searchVector(queryVector, 'feature', 'distance', distanceType)
          .limit(3)
          .fetchall()) as Record<string, unknown>[];

        expect(results).toBeDefined();
        expect(results.length).toBeGreaterThan(0);
      } finally {
        await cleanupTable(client, testTableName);
      }
    };

    it('should search with Cosine distance', async () => {
      await testDistanceType('Cosine', 'sq8_uniform');
    });

    it('should search with Euclidean distance', async () => {
      await testDistanceType('Euclidean', 'sq8');
    });

    it('should search with InnerProduct distance', async () => {
      await testDistanceType('InnerProduct', 'fp16');
    });
  });

  describe('deleteVectorIndexes()', () => {
    it('should delete vector indexes', async () => {
      await table.setVectorIndex('feature', 'Cosine', 'sq8_uniform');

      // Verify index exists
      let indexInfo = await table.getVectorIndexInfo();
      expect(indexInfo).not.toBeNull();
      expect(indexInfo).toHaveProperty('feature');

      // Delete indexes
      await table.deleteVectorIndexes();

      // Verify index is deleted - returns null or empty object
      indexInfo = await table.getVectorIndexInfo();
      const isEmpty = indexInfo === null || Object.keys(indexInfo).length === 0;
      expect(isEmpty).toBe(true);
    });
  });

  describe('Vector index with custom parameters', () => {
    it('should create index with custom maxDegree and efConstruction', async () => {
      await table.setVectorIndex(
        'feature',
        'Cosine',
        'sq8_uniform',
        32, // maxDegree
        200, // efConstruction
      );

      const indexInfo = await table.getVectorIndexInfo();
      expect(indexInfo).toBeDefined();
    });

    it('should create index with useReorder enabled', async () => {
      await table.setVectorIndex(
        'feature',
        'Cosine',
        'sq8_uniform',
        64, // maxDegree
        400, // efConstruction
        true, // useReorder
      );

      const indexInfo = await table.getVectorIndexInfo();
      expect(indexInfo).toBeDefined();
    });
  });

  describe('searchVector() with custom outputName', () => {
    beforeEach(async () => {
      await table.setVectorIndex('feature', 'Cosine', 'sq8_uniform');

      const vectors = TestUtils.generateVectors(5, vectorDimension);
      await table.insertMulti([
        [1, vectors[0], 'Alice'],
        [2, vectors[1], 'Bob'],
        [3, vectors[2], 'Charlie'],
        [4, vectors[3], 'David'],
        [5, vectors[4], 'Eve'],
      ]);
      await table.vacuum();
    });

    it('should use custom outputName for distance column', async () => {
      const queryVector = TestUtils.generateVector(vectorDimension, 0.1);

      const results = (await table
        .searchVector(queryVector, 'feature', 'my_distance', 'Cosine')
        .limit(3)
        .fetchall()) as Record<string, unknown>[];

      expect(results).toBeDefined();
      expect(results.length).toBeGreaterThan(0);
      results.forEach((r) => {
        expect(r).toHaveProperty('my_distance');
      });
    });

    it('should use default function name when outputName is undefined', async () => {
      const queryVector = TestUtils.generateVector(vectorDimension, 0.1);

      // Pass undefined as outputName explicitly
      const results = (await table
        .searchVector(queryVector, 'feature', undefined, 'Cosine')
        .limit(3)
        .fetchall()) as Record<string, unknown>[];

      expect(results).toBeDefined();
      expect(results.length).toBeGreaterThan(0);
    });
  });

  describe('searchVector() Euclidean sort order', () => {
    it('should sort Euclidean distance in ascending order', async () => {
      const eucTableName = generateTableName('vector_euc_sort');
      const createSql = `
          CREATE TABLE IF NOT EXISTS ${eucTableName} (
            id BIGINT PRIMARY KEY,
            feature FLOAT4[] CHECK (array_ndims(feature) = 1 AND array_length(feature, 1) = ${vectorDimension}),
            name TEXT
          );
        `;
      await client.execute(createSql, false);
      const eucTable = await client.openTable(eucTableName);

      try {
        await eucTable.setVectorIndex('feature', 'Euclidean', 'sq8');

        const vectors = TestUtils.generateVectors(5, vectorDimension);
        await eucTable.insertMulti([
          [1, vectors[0], 'A'],
          [2, vectors[1], 'B'],
          [3, vectors[2], 'C'],
          [4, vectors[3], 'D'],
          [5, vectors[4], 'E'],
        ]);
        await eucTable.vacuum();

        const queryVector = TestUtils.generateVector(vectorDimension, 0.1);
        const results = (await eucTable
          .searchVector(queryVector, 'feature', 'euc_dist', 'Euclidean')
          .limit(5)
          .fetchall()) as Record<string, unknown>[];

        expect(results).toBeDefined();
        expect(results.length).toBeGreaterThan(0);
        // Euclidean distances should be in ascending order (smaller = closer)
        for (let i = 1; i < results.length; i++) {
          expect(Number(results[i - 1].euc_dist)).toBeLessThanOrEqual(
            Number(results[i].euc_dist),
          );
        }
      } finally {
        await cleanupTable(client, eucTableName);
      }
    });
  });

  describe('loadColumnDistanceMethod()', () => {
    it('should load and cache distance method from vector index', async () => {
      const loadTableName = generateTableName('vector_load_dm');
      const createSql = `
          CREATE TABLE IF NOT EXISTS ${loadTableName} (
            id BIGINT PRIMARY KEY,
            feature FLOAT4[] CHECK (array_ndims(feature) = 1 AND array_length(feature, 1) = ${vectorDimension}),
            name TEXT
          );
        `;
      await client.execute(createSql, false);
      const loadTable = await client.openTable(loadTableName);

      try {
        await loadTable.setVectorIndex('feature', 'Cosine', 'sq8_uniform');

        // Load distance method
        const distMethod = await loadTable.loadColumnDistanceMethod('feature');
        expect(distMethod).toBe('Cosine');

        // Now searchVector should work without explicit distanceMethod
        const vectors = TestUtils.generateVectors(3, vectorDimension);
        await loadTable.insertMulti([
          [1, vectors[0], 'A'],
          [2, vectors[1], 'B'],
          [3, vectors[2], 'C'],
        ]);
        await loadTable.vacuum();

        const queryVector = TestUtils.generateVector(vectorDimension, 0.1);
        // Use searchVector without explicit distanceMethod - relies on cached value
        const results = (await loadTable
          .searchVector(queryVector, 'feature', 'distance')
          .limit(3)
          .fetchall()) as Record<string, unknown>[];

        expect(results).toBeDefined();
        expect(results.length).toBeGreaterThan(0);
      } finally {
        await cleanupTable(client, loadTableName);
      }
    });

    it('should return null when no vector index exists', async () => {
      const noIdxTableName = generateTableName('vector_no_idx');
      const createSql = `
          CREATE TABLE IF NOT EXISTS ${noIdxTableName} (
            id BIGINT PRIMARY KEY,
            feature FLOAT4[] CHECK (array_ndims(feature) = 1 AND array_length(feature, 1) = ${vectorDimension}),
            name TEXT
          );
        `;
      await client.execute(createSql, false);
      const noIdxTable = await client.openTable(noIdxTableName);

      try {
        const distMethod = await noIdxTable.loadColumnDistanceMethod('feature');
        // When no index exists, should return null
        expect(distMethod).toBeNull();
      } finally {
        await cleanupTable(client, noIdxTableName);
      }
    });
  });
});
