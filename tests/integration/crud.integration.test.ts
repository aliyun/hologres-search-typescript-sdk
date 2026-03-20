/**
 * Integration tests for CRUD (Create, Read, Update, Delete) operations.
 *
 * Tests database operations with a real Hologres database including
 * insert, select, update, delete, truncate, and upsert.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Client } from '../../src';
import type { HoloTable } from '../../src';
import {
  shouldSkipIntegrationTests,
  generateTableName,
  createTestClient,
  cleanupTable,
  SampleData,
} from './setup';

describe.skipIf(shouldSkipIntegrationTests())(
  'CRUD Integration Tests',
  () => {
    let client: Client;
    let tableName: string;
    let table: HoloTable;

    beforeAll(async () => {
      client = await createTestClient();
      tableName = generateTableName('crud_test');

      // Create test table
      const createTableSql = `
        CREATE TABLE IF NOT EXISTS ${tableName} (
          id INT PRIMARY KEY,
          name TEXT,
          age INT,
          city TEXT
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
      // Clear table before each test
      await table.truncate();
    });

    describe('insertOne()', () => {
      it('should insert a single record', async () => {
        await table.insertOne([1, 'Alice', 25, 'New York']);

        const result = await table.getByKey('id', 1).fetchone() as Record<string, unknown>;

        expect(result).toBeDefined();
        expect(result.id).toBe(1);
        expect(result.name).toBe('Alice');
        expect(result.age).toBe(25);
        expect(result.city).toBe('New York');
      });

      it('should insert with specified column names', async () => {
        await table.insertOne([1, 'Bob'], ['id', 'name']);

        const result = await table.getByKey('id', 1).fetchone() as Record<string, unknown>;

        expect(result.id).toBe(1);
        expect(result.name).toBe('Bob');
        expect(result.age).toBeNull();
        expect(result.city).toBeNull();
      });
    });

    describe('insertMulti()', () => {
      it('should insert multiple records', async () => {
        const data = SampleData.users.map((u) => [u.id, u.name, u.age, u.city]);
        await table.insertMulti(data);

        const results = await table.select('*').orderBy('id', 'asc').fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(5);
        expect(results[0].name).toBe('Alice');
        expect(results[4].name).toBe('Eve');
      });

      it('should insert with specified column names', async () => {
        await table.insertMulti(
          [
            [1, 'User1'],
            [2, 'User2'],
          ],
          ['id', 'name']
        );

        const results = await table.select('*').orderBy('id').fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(2);
        expect(results[0].age).toBeNull();
        expect(results[1].age).toBeNull();
      });
    });

    describe('getByKey()', () => {
      beforeEach(async () => {
        const data = SampleData.users.map((u) => [u.id, u.name, u.age, u.city]);
        await table.insertMulti(data);
      });

      it('should retrieve record by primary key', async () => {
        const result = await table.getByKey('id', 1).fetchone() as Record<string, unknown>;

        expect(result).toBeDefined();
        expect(result.name).toBe('Alice');
      });

      it('should return null for non-existent key', async () => {
        const result = await table.getByKey('id', 999).fetchone();

        expect(result).toBeNull();
      });
    });

    describe('getMultiByKeys()', () => {
      beforeEach(async () => {
        const data = SampleData.users.map((u) => [u.id, u.name, u.age, u.city]);
        await table.insertMulti(data);
      });

      it('should retrieve multiple records by keys', async () => {
        const results = await table.getMultiByKeys('id', [1, 3, 5]).fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(3);
        const names = results.map((r) => r.name).sort();
        expect(names).toEqual(['Alice', 'Charlie', 'Eve']);
      });

      it('should return only existing records for mixed keys', async () => {
        const results = await table.getMultiByKeys('id', [1, 999, 2]).fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(2);
      });
    });

    describe('select() with conditions', () => {
      beforeEach(async () => {
        const data = SampleData.users.map((u) => [u.id, u.name, u.age, u.city]);
        await table.insertMulti(data);
      });

      it('should select all records', async () => {
        const results = await table.select('*').fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(5);
      });

      it('should select specific columns', async () => {
        const results = await table.select(['name', 'age']).fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(5);
        expect(results[0]).toHaveProperty('name');
        expect(results[0]).toHaveProperty('age');
        expect(results[0]).not.toHaveProperty('city');
      });

      it('should filter with where clause', async () => {
        const results = await table.select('*').where('age > 25').fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(3);
        results.forEach((r) => expect(r.age).toBeGreaterThan(25));
      });

      it('should support multiple conditions with andWhere', async () => {
        const results = await table
          .select('*')
          .where('age > 25')
          .andWhere("city != 'Chicago'")
          .fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(2);
      });

      it('should support orWhere conditions', async () => {
        const results = await table
          .select('*')
          .where("city = 'New York'")
          .orWhere("city = 'Boston'")
          .fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(2);
      });
    });

    describe('orderBy()', () => {
      beforeEach(async () => {
        const data = SampleData.users.map((u) => [u.id, u.name, u.age, u.city]);
        await table.insertMulti(data);
      });

      it('should order by column ascending', async () => {
        const results = await table.select('*').orderBy('age', 'asc').fetchall() as Record<string, unknown>[];

        expect(results[0].age).toBe(22);
        expect(results[4].age).toBe(35);
      });

      it('should order by column descending', async () => {
        const results = await table.select('*').orderBy('age', 'desc').fetchall() as Record<string, unknown>[];

        expect(results[0].age).toBe(35);
        expect(results[4].age).toBe(22);
      });
    });

    describe('limit() and offset()', () => {
      beforeEach(async () => {
        const data = SampleData.users.map((u) => [u.id, u.name, u.age, u.city]);
        await table.insertMulti(data);
      });

      it('should limit results', async () => {
        const results = await table.select('*').limit(2).fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(2);
      });

      it('should offset results', async () => {
        const results = await table
          .select('*')
          .orderBy('id', 'asc')
          .offset(2)
          .fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(3);
        expect(results[0].id).toBe(3);
      });

      it('should combine limit and offset', async () => {
        const results = await table
          .select('*')
          .orderBy('id', 'asc')
          .limit(2)
          .offset(1)
          .fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(2);
        expect(results[0].id).toBe(2);
        expect(results[1].id).toBe(3);
      });
    });

    describe('update()', () => {
      beforeEach(async () => {
        const data = SampleData.users.map((u) => [u.id, u.name, u.age, u.city]);
        await table.insertMulti(data);
      });

      it('should update records matching condition', async () => {
        await table.update(['age'], [26], undefined, undefined, undefined, 'id = 1');

        const result = await table.getByKey('id', 1).fetchone() as Record<string, unknown>;

        expect(result.age).toBe(26);
      });

      it('should update multiple columns', async () => {
        await table.update(['age', 'city'], [30, 'Seattle'], undefined, undefined, undefined, 'id = 1');

        const result = await table.getByKey('id', 1).fetchone() as Record<string, unknown>;

        expect(result.age).toBe(30);
        expect(result.city).toBe('Seattle');
      });
    });

    describe('upsertOne()', () => {
      beforeEach(async () => {
        await table.insertOne([1, 'Alice', 25, 'New York']);
      });

      it('should insert new record on upsert', async () => {
        await table.upsertOne('id', [2, 'Bob', 30, 'San Francisco'], ['id', 'name', 'age', 'city'], true);

        const result = await table.getByKey('id', 2).fetchone() as Record<string, unknown>;

        expect(result).toBeDefined();
        expect(result.name).toBe('Bob');
      });

      it('should update existing record on upsert', async () => {
        await table.upsertOne('id', [1, 'Alice Updated', 26, 'Boston'], ['id', 'name', 'age', 'city'], true);

        const result = await table.getByKey('id', 1).fetchone() as Record<string, unknown>;

        expect(result.name).toBe('Alice Updated');
        expect(result.age).toBe(26);
        expect(result.city).toBe('Boston');
      });
    });

    describe('delete()', () => {
      beforeEach(async () => {
        const data = SampleData.users.map((u) => [u.id, u.name, u.age, u.city]);
        await table.insertMulti(data);
      });

      it('should delete records matching condition', async () => {
        await table.delete('id = 1');

        const result = await table.getByKey('id', 1).fetchone();
        const count = await table.select('count(*)').fetchone() as Record<string, unknown>;

        expect(result).toBeNull();
        expect(Number(count['count'])).toBe(4);
      });

      it('should delete multiple records', async () => {
        await table.delete('age < 30');

        const results = await table.select('*').fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(2);
        results.forEach((r) => expect(r.age).toBeGreaterThanOrEqual(30));
      });
    });

    describe('truncate()', () => {
      beforeEach(async () => {
        const data = SampleData.users.map((u) => [u.id, u.name, u.age, u.city]);
        await table.insertMulti(data);
      });

      it('should remove all records from table', async () => {
        await table.truncate();

        const count = await table.select('count(*)').fetchone() as Record<string, unknown>;

        expect(Number(count['count'])).toBe(0);
      });
    });

    describe('overwrite()', () => {
      beforeEach(async () => {
        const data = SampleData.users.slice(0, 3).map((u) => [u.id, u.name, u.age, u.city]);
        await table.insertMulti(data);
      });

      it('should replace all data with new values', async () => {
        await table.overwrite([[10, 'New1', 20, 'City1'], [11, 'New2', 21, 'City2']]);

        const results = await table.select('*').orderBy('id', 'asc').fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(2);
        expect(results[0].id).toBe(10);
        expect(results[1].id).toBe(11);
      });
    });

    describe('fetchone() and fetchall()', () => {
      beforeEach(async () => {
        const data = SampleData.users.map((u) => [u.id, u.name, u.age, u.city]);
        await table.insertMulti(data);
      });

      it('should fetchone return single record', async () => {
        const result = await table.select('*').orderBy('id', 'asc').limit(1).fetchone() as Record<string, unknown>;

        expect(result).toBeDefined();
        expect(result.id).toBe(1);
      });

      it('should fetchall return all matching records', async () => {
        const results = await table.select('*').fetchall() as Record<string, unknown>[];

        expect(results).toHaveLength(5);
      });
    });

    describe('checkTableExist()', () => {
      it('should return true for existing table', async () => {
        const exists = await client.checkTableExist(tableName);

        expect(exists).toBe(true);
      });

      it('should return false for non-existing table', async () => {
        const exists = await client.checkTableExist('nonexistent_table_12345');

        expect(exists).toBe(false);
      });
    });

    describe('dropTable()', () => {
      it('should drop an existing table', async () => {
        const tempTableName = generateTableName('drop_test');
        await client.execute(
          `CREATE TABLE ${tempTableName} (id INT PRIMARY KEY);`,
          false
        );

        // Verify table exists
        let exists = await client.checkTableExist(tempTableName);
        expect(exists).toBe(true);

        // Drop the table
        await client.dropTable(tempTableName);

        // Verify table no longer exists
        exists = await client.checkTableExist(tempTableName);
        expect(exists).toBe(false);
      });
    });
  }
);
