/**
 * Integration tests for upsert and overwrite operations.
 *
 * Covers all parameter combinations for upsertOne(), upsertMulti(),
 * and overwrite() including valuesExpression variants.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Client } from '../../src';
import type { HoloTable } from '../../src';
import { SqlError } from '../../src/exceptions';
import {
  shouldSkipIntegrationTests,
  generateTableName,
  createTestClient,
  cleanupTables,
} from './setup';

describe.skipIf(shouldSkipIntegrationTests())('Upsert & Overwrite Integration Tests', () => {
  let client: Client;
  let tableName: string;
  let srcTableName: string;
  let table: HoloTable;
  let srcTable: HoloTable;

  beforeAll(async () => {
    client = await createTestClient();
    tableName = generateTableName('upsert_test');
    srcTableName = generateTableName('upsert_src');

    // Create main test table
    await client.execute(
      `CREATE TABLE IF NOT EXISTS ${tableName} (
        id INT PRIMARY KEY,
        name TEXT,
        age INT,
        city TEXT
      );`,
      false,
    );

    // Create source table for overwrite valuesExpression tests
    await client.execute(
      `CREATE TABLE IF NOT EXISTS ${srcTableName} (
        id INT PRIMARY KEY,
        name TEXT,
        age INT,
        city TEXT
      );`,
      false,
    );

    table = await client.openTable(tableName);
    srcTable = await client.openTable(srcTableName);
  });

  afterAll(async () => {
    await cleanupTables(client, [tableName, srcTableName]);
    await client.disconnect();
  });

  beforeEach(async () => {
    await table.truncate();
    await srcTable.truncate();
  });

  // ===========================================================================
  // upsertOne() tests
  // ===========================================================================

  describe('upsertOne() - DO NOTHING', () => {
    it('should do nothing on conflict when update=false', async () => {
      await table.insertOne([1, 'Alice', 25, 'New York']);

      // Upsert with same id, update=false (default)
      await table.upsertOne('id', [1, 'Bob', 30, 'Boston']);

      const result = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(result.name).toBe('Alice');
      expect(result.age).toBe(25);
    });
  });

  describe('upsertOne() - DO UPDATE with updateAction', () => {
    it('should use custom updateAction on conflict', async () => {
      await table.insertOne([1, 'Alice', 25, 'New York']);

      await table.upsertOne(
        'id',
        [1, 'Bob', 30, 'Boston'],
        ['id', 'name', 'age', 'city'],
        true,
        undefined,
        '"name" = EXCLUDED."name", "age" = EXCLUDED."age"',
      );

      const result = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(result.name).toBe('Bob');
      expect(result.age).toBe(30);
      expect(result.city).toBe('New York'); // city not updated by action
    });
  });

  describe('upsertOne() - DO UPDATE with updateColumns', () => {
    it('should update only specified columns on conflict', async () => {
      await table.insertOne([1, 'Alice', 25, 'New York']);

      await table.upsertOne(
        'id',
        [1, 'Bob', 30, 'Boston'],
        ['id', 'name', 'age', 'city'],
        true,
        ['name', 'age'],
      );

      const result = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(result.name).toBe('Bob');
      expect(result.age).toBe(30);
      expect(result.city).toBe('New York'); // city not in updateColumns
    });
  });

  describe('upsertOne() - DO UPDATE with columnNames fallback', () => {
    it('should update all provided columnNames on conflict when no updateColumns', async () => {
      await table.insertOne([1, 'Alice', 25, 'New York']);

      await table.upsertOne(
        'id',
        [1, 'Bob', 30, 'Boston'],
        ['id', 'name', 'age', 'city'],
        true,
      );

      const result = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(result.name).toBe('Bob');
      expect(result.age).toBe(30);
      expect(result.city).toBe('Boston');
    });
  });

  describe('upsertOne() - DO UPDATE with all columns fallback', () => {
    it('should update all table columns on conflict when no columnNames or updateColumns', async () => {
      await table.insertOne([1, 'Alice', 25, 'New York']);

      // No columnNames, no updateColumns => getColumnNames() then update all
      await table.upsertOne('id', [1, 'Bob', 30, 'Boston'], undefined, true);

      const result = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(result.name).toBe('Bob');
      expect(result.age).toBe(30);
      expect(result.city).toBe('Boston');
    });
  });

  describe('upsertOne() - with updateCondition', () => {
    it('should apply updateCondition in upsert', async () => {
      await table.insertOne([1, 'Alice', 25, 'New York']);

      // Only update if new age is greater
      await table.upsertOne(
        'id',
        [1, 'Bob', 20, 'Boston'],
        ['id', 'name', 'age', 'city'],
        true,
        ['name', 'age', 'city'],
        undefined,
        'EXCLUDED."age" > "' + tableName + '"."age"',
      );

      // age 20 < 25, so condition fails, no update
      const result = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(result.name).toBe('Alice');
      expect(result.age).toBe(25);
    });
  });

  // ===========================================================================
  // upsertMulti() tests
  // ===========================================================================

  describe('upsertMulti() - empty values', () => {
    it('should return early for empty values array', async () => {
      const result = await table.upsertMulti('id', []);
      expect(result).toBe(table); // returns this
    });
  });

  describe('upsertMulti() - DO NOTHING', () => {
    it('should do nothing batch on conflict when update=false', async () => {
      await table.insertMulti([
        [1, 'Alice', 25, 'New York'],
        [2, 'Bob', 30, 'Boston'],
      ]);

      await table.upsertMulti('id', [
        [1, 'Charlie', 35, 'LA'],
        [2, 'David', 40, 'Chicago'],
        [3, 'Eve', 28, 'Seattle'],
      ]);

      const results = (await table.select('*').orderBy('id', 'asc').fetchall()) as Record<
        string,
        unknown
      >[];
      expect(results).toHaveLength(3);
      expect(results[0].name).toBe('Alice'); // not updated
      expect(results[1].name).toBe('Bob'); // not updated
      expect(results[2].name).toBe('Eve'); // new insert
    });
  });

  describe('upsertMulti() - DO UPDATE with updateAction', () => {
    it('should use custom updateAction for batch upsert', async () => {
      await table.insertOne([1, 'Alice', 25, 'New York']);

      await table.upsertMulti(
        'id',
        [
          [1, 'Bob', 30, 'Boston'],
          [2, 'Charlie', 35, 'LA'],
        ],
        ['id', 'name', 'age', 'city'],
        true,
        undefined,
        '"name" = EXCLUDED."name"',
      );

      const r1 = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(r1.name).toBe('Bob');
      expect(r1.age).toBe(25); // not updated by action
    });
  });

  describe('upsertMulti() - DO UPDATE with updateColumns', () => {
    it('should update only specified columns for batch upsert', async () => {
      await table.insertOne([1, 'Alice', 25, 'New York']);

      await table.upsertMulti(
        'id',
        [
          [1, 'Bob', 30, 'Boston'],
          [2, 'Charlie', 35, 'LA'],
        ],
        ['id', 'name', 'age', 'city'],
        true,
        ['name'],
      );

      const r1 = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(r1.name).toBe('Bob');
      expect(r1.age).toBe(25); // not in updateColumns
      expect(r1.city).toBe('New York'); // not in updateColumns
    });
  });

  describe('upsertMulti() - DO UPDATE with columnNames fallback', () => {
    it('should use columnNames for batch upsert update when no updateColumns', async () => {
      await table.insertOne([1, 'Alice', 25, 'New York']);

      await table.upsertMulti(
        'id',
        [
          [1, 'Bob', 30, 'Boston'],
          [2, 'Charlie', 35, 'LA'],
        ],
        ['id', 'name', 'age', 'city'],
        true,
      );

      const r1 = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(r1.name).toBe('Bob');
      expect(r1.age).toBe(30);
      expect(r1.city).toBe('Boston');
    });
  });

  describe('upsertMulti() - DO UPDATE with all columns fallback', () => {
    it('should use all table columns for batch upsert update', async () => {
      await table.insertOne([1, 'Alice', 25, 'New York']);

      // No columnNames, no updateColumns
      await table.upsertMulti(
        'id',
        [
          [1, 'Bob', 30, 'Boston'],
          [2, 'Charlie', 35, 'LA'],
        ],
        undefined,
        true,
      );

      const r1 = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(r1.name).toBe('Bob');
      expect(r1.age).toBe(30);
      expect(r1.city).toBe('Boston');
    });
  });

  describe('upsertMulti() - with updateCondition', () => {
    it('should apply updateCondition for batch upsert', async () => {
      await table.insertMulti([
        [1, 'Alice', 25, 'New York'],
        [2, 'Bob', 30, 'Boston'],
      ]);

      await table.upsertMulti(
        'id',
        [
          [1, 'X', 20, 'LA'], // age 20 < 25, won't update
          [2, 'Y', 40, 'Chicago'], // age 40 > 30, will update
        ],
        ['id', 'name', 'age', 'city'],
        true,
        ['name', 'age', 'city'],
        undefined,
        'EXCLUDED."age" > "' + tableName + '"."age"',
      );

      const r1 = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(r1.name).toBe('Alice'); // not updated

      const r2 = (await table.getByKey('id', 2).fetchone()) as Record<string, unknown>;
      expect(r2.name).toBe('Y'); // updated
      expect(r2.age).toBe(40);
    });
  });

  // ===========================================================================
  // overwrite() tests
  // ===========================================================================

  describe('overwrite() with valuesExpression as SQL string', () => {
    it('should overwrite data using a SQL string expression', async () => {
      // Insert initial data
      await table.insertMulti([
        [1, 'Alice', 25, 'New York'],
        [2, 'Bob', 30, 'Boston'],
      ]);

      // Insert source data
      await srcTable.insertMulti([
        [10, 'New1', 20, 'City1'],
        [11, 'New2', 21, 'City2'],
      ]);

      // Overwrite using SQL string expression
      await table.overwrite(
        undefined,
        `SELECT * FROM "${srcTableName}";`,
      );

      const results = (await table.select('*').orderBy('id', 'asc').fetchall()) as Record<
        string,
        unknown
      >[];
      expect(results).toHaveLength(2);
      expect(results[0].id).toBe(10);
      expect(results[1].id).toBe(11);
    });
  });

  describe('overwrite() with valuesExpression as QueryBuilder', () => {
    it('should overwrite data using a QueryBuilder expression', async () => {
      // Insert initial data
      await table.insertMulti([
        [1, 'Alice', 25, 'New York'],
        [2, 'Bob', 30, 'Boston'],
      ]);

      // Insert source data
      await srcTable.insertMulti([
        [20, 'X', 40, 'CityX'],
        [21, 'Y', 41, 'CityY'],
      ]);

      // Build query from source table
      const qb = client.buildQuery(srcTableName);
      qb.select('*');

      await table.overwrite(undefined, qb);

      const results = (await table.select('*').orderBy('id', 'asc').fetchall()) as Record<
        string,
        unknown
      >[];
      expect(results).toHaveLength(2);
      expect(results[0].id).toBe(20);
      expect(results[1].id).toBe(21);
    });
  });

  describe('overwrite() error cases', () => {
    it('should throw when neither values nor valuesExpression provided', async () => {
      await expect(table.overwrite()).rejects.toThrow(SqlError);
      await expect(table.overwrite()).rejects.toThrow(
        'Either values or valuesExpression must be provided',
      );
    });

    it('should throw when both values and valuesExpression provided', async () => {
      await expect(
        table.overwrite([[1, 'A', 20, 'X']], 'SELECT 1'),
      ).rejects.toThrow(SqlError);
      await expect(
        table.overwrite([[1, 'A', 20, 'X']], 'SELECT 1'),
      ).rejects.toThrow('Only one of values or valuesExpression can be provided');
    });
  });
});
