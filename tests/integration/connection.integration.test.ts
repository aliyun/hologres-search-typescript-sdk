/**
 * Integration tests for connection management.
 *
 * Tests the database connection lifecycle including connect, disconnect,
 * and error handling with a real Hologres database.
 */

import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { Client, connect, ConnectionError } from '../../src';
import {
  getConnectionConfig,
  shouldSkipIntegrationTests,
  getSkipReason,
} from './setup';

describe.skipIf(shouldSkipIntegrationTests())(
  'Connection Integration Tests',
  () => {
    let client: Client | null = null;

    afterEach(async () => {
      // Clean up any open connections after each test
      if (client) {
        try {
          await client.disconnect();
        } catch {
          // Ignore disconnect errors in cleanup
        }
        client = null;
      }
    });

    describe('connect()', () => {
      it('should successfully connect with valid configuration', async () => {
        const config = getConnectionConfig()!;
        client = new Client(config);

        const result = await client.connect();

        expect(result).toBe(client);
      });

      it('should allow executing queries after connection', async () => {
        const config = getConnectionConfig()!;
        client = new Client(config);
        await client.connect();

        // Simple query to verify connection is working
        const result = await client.execute('SELECT 1 as value', true) as Record<string, unknown>[];

        expect(result).toBeDefined();
        expect(Array.isArray(result)).toBe(true);
        expect(result).toHaveLength(1);
        expect(result[0]).toHaveProperty('value', 1);
      });
    });

    describe('connect() factory function', () => {
      it('should create and connect client using factory function', async () => {
        const config = getConnectionConfig()!;

        client = await connect(config);

        expect(client).toBeInstanceOf(Client);

        // Verify connection is working
        const result = await client.execute('SELECT 1 as test', true);
        expect(result).toBeDefined();
      });
    });

    describe('disconnect()', () => {
      it('should successfully disconnect from database', async () => {
        const config = getConnectionConfig()!;
        client = await connect(config);

        await client.disconnect();

        // Verify client is disconnected by checking that operations fail
        await expect(
          client.execute('SELECT 1', true)
        ).rejects.toThrow(ConnectionError);
        client = null; // Prevent cleanup from trying to disconnect again
      });

      it('should handle multiple disconnect calls gracefully', async () => {
        const config = getConnectionConfig()!;
        client = await connect(config);

        await client.disconnect();
        // Second disconnect should not throw
        await expect(client.disconnect()).resolves.not.toThrow();
        client = null;
      });

      it('should handle disconnect without prior connection', async () => {
        const config = getConnectionConfig()!;
        client = new Client(config);

        // Should not throw when disconnecting without connecting
        await expect(client.disconnect()).resolves.not.toThrow();
        client = null;
      });
    });

    describe('Symbol.asyncDispose', () => {
      it('should support async disposal', async () => {
        const config = getConnectionConfig()!;
        client = await connect(config);

        // Call asyncDispose directly
        await client[Symbol.asyncDispose]();

        // Verify client is disconnected
        await expect(
          client.execute('SELECT 1', true)
        ).rejects.toThrow(ConnectionError);
        client = null;
      });
    });

    describe('Connection with invalid configuration', () => {
      it('should throw ConnectionError for invalid host', async () => {
        const config = getConnectionConfig()!;
        const invalidConfig = {
          ...config,
          host: 'invalid-host-that-does-not-exist.example.com',
        };

        client = new Client(invalidConfig);

        await expect(client.connect()).rejects.toThrow(ConnectionError);
        client = null;
      });

      it('should throw ConnectionError for invalid credentials', async () => {
        const config = getConnectionConfig()!;
        const invalidConfig = {
          ...config,
          accessKeyId: 'invalid_key',
          accessKeySecret: 'invalid_secret',
        };

        client = new Client(invalidConfig);

        await expect(client.connect()).rejects.toThrow(ConnectionError);
        client = null;
      });

      it('should throw ConnectionError for invalid database', async () => {
        const config = getConnectionConfig()!;
        const invalidConfig = {
          ...config,
          database: 'nonexistent_database_name_12345',
        };

        client = new Client(invalidConfig);

        await expect(client.connect()).rejects.toThrow(ConnectionError);
        client = null;
      });
    });

    describe('Connection state', () => {
      it('should maintain connection state across multiple queries', async () => {
        const config = getConnectionConfig()!;
        client = await connect(config);

        // Execute multiple queries sequentially
        const result1 = await client.execute('SELECT 1 as num', true) as Record<string, unknown>[];
        const result2 = await client.execute('SELECT 2 as num', true) as Record<string, unknown>[];
        const result3 = await client.execute('SELECT 3 as num', true) as Record<string, unknown>[];

        expect(result1[0].num).toBe(1);
        expect(result2[0].num).toBe(2);
        expect(result3[0].num).toBe(3);
      });

      it('should handle concurrent queries on same connection', async () => {
        const config = getConnectionConfig()!;
        client = await connect(config);

        // Execute multiple queries concurrently
        const promises = [
          client.execute('SELECT 1 as val', true),
          client.execute('SELECT 2 as val', true),
          client.execute('SELECT 3 as val', true),
        ];

        const results = await Promise.all(promises) as Record<string, unknown>[][];

        expect(results).toHaveLength(3);
        expect(results.map((r) => r[0].val).sort()).toEqual([1, 2, 3]);
      });
    });

    describe('Reconnection', () => {
      it('should allow reconnecting after disconnect', async () => {
        const config = getConnectionConfig()!;
        client = new Client(config);

        // First connection
        await client.connect();
        const result1 = await client.execute('SELECT 1 as test', true) as Record<string, unknown>[];
        expect(result1[0].test).toBe(1);

        // Disconnect
        await client.disconnect();

        // Reconnect
        await client.connect();
        const result2 = await client.execute('SELECT 2 as test', true) as Record<string, unknown>[];
        expect(result2[0].test).toBe(2);
      });
    });
  }
);
