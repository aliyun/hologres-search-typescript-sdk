/**
 * Integration tests for error handling.
 *
 * Tests exception handling with real database errors including SQL errors,
 * table errors, connection errors, and validation errors.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  Client,
  ConnectionError,
  SqlError,
  TableError,
} from '../../src';
import type { HoloTable } from '../../src';
import {
  shouldSkipIntegrationTests,
  generateTableName,
  createTestClient,
  cleanupTable,
} from './setup';

describe.skipIf(shouldSkipIntegrationTests())(
  'Error Handling Integration Tests',
  () => {
    let client: Client;
    let tableName: string;
    let table: HoloTable;

    beforeAll(async () => {
      client = await createTestClient();
      tableName = generateTableName('error_test');

      // Create test table
      const createTableSql = `
        CREATE TABLE IF NOT EXISTS ${tableName} (
          id INT PRIMARY KEY,
          name TEXT NOT NULL,
          age INT CHECK (age >= 0),
          data FLOAT4[] CHECK (array_ndims(data) = 1 AND array_length(data, 1) = 3)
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
      await table.truncate();
    });

    describe('SQL Errors', () => {
      it('should throw SqlError for invalid SQL syntax', async () => {
        await expect(
          client.execute('SELEC * FORM invalid_syntax', true)
        ).rejects.toThrow();
      });

      it('should throw error for non-existent column', async () => {
        await expect(
          client.execute(`SELECT nonexistent_column FROM ${tableName}`, true)
        ).rejects.toThrow();
      });

      it('should throw error for invalid table name in query', async () => {
        await expect(
          client.execute('SELECT * FROM nonexistent_table_12345', true)
        ).rejects.toThrow();
      });

      it('should throw error for division by zero', async () => {
        await expect(
          client.execute('SELECT 1/0 as result', true)
        ).rejects.toThrow();
      });
    });

    describe('Table Errors', () => {
      it('should throw error when opening non-existent table', async () => {
        await expect(
          client.openTable('nonexistent_table_12345')
        ).rejects.toThrow();
      });

      it('should throw error when dropping non-existent table', async () => {
        // Note: Some databases might not throw for DROP IF EXISTS
        // This test checks the behavior of dropTable without IF EXISTS
        await expect(
          client.execute('DROP TABLE nonexistent_table_12345', false)
        ).rejects.toThrow();
      });
    });

    describe('Constraint Violations', () => {
      it('should throw error for NOT NULL constraint violation', async () => {
        await expect(
          table.insertOne([1, null, 25, [0.1, 0.2, 0.3]])
        ).rejects.toThrow();
      });

      it('should throw error for CHECK constraint violation (negative age)', async () => {
        await expect(
          table.insertOne([1, 'Test', -5, [0.1, 0.2, 0.3]])
        ).rejects.toThrow();
      });

      it('should throw error for primary key violation', async () => {
        await table.insertOne([1, 'First', 25, [0.1, 0.2, 0.3]]);

        await expect(
          table.insertOne([1, 'Duplicate', 30, [0.4, 0.5, 0.6]])
        ).rejects.toThrow();
      });

      it('should throw error for array dimension constraint', async () => {
        // Wrong array length (2 instead of 3)
        await expect(
          table.insertOne([1, 'Test', 25, [0.1, 0.2]])
        ).rejects.toThrow();
      });
    });

    describe('Connection Errors', () => {
      it('should throw ConnectionError when executing without connection', async () => {
        const disconnectedClient = new Client({
          host: 'localhost',
          port: 80,
          database: 'test',
          accessKeyId: 'test',
          accessKeySecret: 'test',
        });

        await expect(
          disconnectedClient.execute('SELECT 1', true)
        ).rejects.toThrow(ConnectionError);
      });

      it('should throw ConnectionError when opening table without connection', async () => {
        const disconnectedClient = new Client({
          host: 'localhost',
          port: 80,
          database: 'test',
          accessKeyId: 'test',
          accessKeySecret: 'test',
        });

        await expect(
          disconnectedClient.openTable('any_table')
        ).rejects.toThrow(ConnectionError);
      });

      it('should throw ConnectionError after disconnection', async () => {
        const tempClient = await createTestClient();
        await tempClient.disconnect();

        await expect(
          tempClient.execute('SELECT 1', true)
        ).rejects.toThrow(ConnectionError);
      });
    });

    describe('Type Mismatch Errors', () => {
      it('should throw error for invalid integer value', async () => {
        await expect(
          table.insertOne(['not_an_int', 'Test', 25, [0.1, 0.2, 0.3]])
        ).rejects.toThrow();
      });

      it('should throw error for invalid array type', async () => {
        await expect(
          table.insertOne([1, 'Test', 25, 'not_an_array'])
        ).rejects.toThrow();
      });
    });

    describe('Query Errors', () => {
      beforeEach(async () => {
        await table.insertMulti([
          [1, 'Alice', 25, [0.1, 0.2, 0.3]],
          [2, 'Bob', 30, [0.4, 0.5, 0.6]],
        ]);
      });

      it('should throw error for invalid WHERE clause', async () => {
        await expect(
          table.select('*').where('invalid_column = 1').fetchall()
        ).rejects.toThrow();
      });

      it('should throw error for invalid ORDER BY column', async () => {
        await expect(
          table.select('*').orderBy('nonexistent_column', 'asc').fetchall()
        ).rejects.toThrow();
      });

      it('should throw error for invalid GROUP BY usage', async () => {
        // SELECT name without GROUP BY when using aggregate
        await expect(
          client.execute(`SELECT name, COUNT(*) FROM ${tableName}`, true)
        ).rejects.toThrow();
      });
    });

    describe('Index Errors', () => {
      it('should throw error when creating index on non-existent column', async () => {
        await expect(
          table.createTextIndex('test_idx', 'nonexistent_column', 'jieba')
        ).rejects.toThrow();
      });
    });

    describe('Error Recovery', () => {
      it('should continue working after recoverable error', async () => {
        // First, cause an error
        try {
          await table.insertOne([1, null, 25, [0.1, 0.2, 0.3]]);
        } catch {
          // Expected to fail
        }

        // Should still be able to execute valid operations
        await table.insertOne([1, 'Valid', 25, [0.1, 0.2, 0.3]]);

        const result = await table.getByKey('id', 1).fetchone() as Record<string, unknown>;
        expect(result).toBeDefined();
        expect(result.name).toBe('Valid');
      });

      it('should rollback transaction on error', async () => {
        // Insert initial data
        await table.insertOne([1, 'Initial', 25, [0.1, 0.2, 0.3]]);

        // Try to insert duplicate - should fail
        try {
          await table.insertOne([1, 'Duplicate', 30, [0.4, 0.5, 0.6]]);
        } catch {
          // Expected to fail
        }

        // Original data should still be intact
        const result = await table.getByKey('id', 1).fetchone() as Record<string, unknown>;
        expect(result.name).toBe('Initial');
      });
    });

    describe('Concurrent Error Handling', () => {
      it('should handle concurrent errors gracefully', async () => {
        // Try multiple invalid operations concurrently
        const promises = [
          table.insertOne([1, null, 25, [0.1, 0.2, 0.3]]).catch(() => 'error1'),
          table.insertOne([2, 'Test', -5, [0.1, 0.2, 0.3]]).catch(() => 'error2'),
          client.execute('INVALID SQL', true).catch(() => 'error3'),
        ];

        const results = await Promise.all(promises);

        // All should have caught errors
        expect(results).toEqual(['error1', 'error2', 'error3']);

        // Connection should still work
        const validResult = await client.execute('SELECT 1 as test', true) as Record<string, unknown>[];
        expect(validResult[0].test).toBe(1);
      });
    });
  }
);
