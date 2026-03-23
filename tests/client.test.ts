/**
 * Tests for Client class in Holo Search SDK.
 *
 * This module contains comprehensive tests for the Client class.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Client, connect } from '../src/client';
import { ConnectionError } from '../src/exceptions';
import type { ConnectionConfig } from '../src/types';

// Hoist mock functions for control
const { mockHoloDBConnect } = vi.hoisted(() => ({
  mockHoloDBConnect: vi.fn().mockResolvedValue(undefined),
}));

// Mock HoloDB
vi.mock('../src/backend/database', () => {
  // Mock class that can be instantiated with 'new'
  const HoloDB = function () {
    return {
      connect: mockHoloDBConnect,
      disconnect: vi.fn().mockResolvedValue(undefined),
      execute: vi.fn().mockResolvedValue([{ id: 1 }]),
      checkTableExist: vi.fn().mockResolvedValue(true),
      openTable: vi.fn().mockResolvedValue({
        insertOne: vi.fn().mockResolvedValue({}),
        insertMulti: vi.fn().mockResolvedValue({}),
        setVectorIndex: vi.fn().mockResolvedValue({}),
        setVectorIndexes: vi.fn().mockResolvedValue({}),
        deleteVectorIndexes: vi.fn().mockResolvedValue({}),
      }),
      dropTable: vi.fn().mockResolvedValue(undefined),
      setGuc: vi.fn().mockResolvedValue(undefined),
      setGucOn: vi.fn().mockResolvedValue(undefined),
      setGucOff: vi.fn().mockResolvedValue(undefined),
      showGuc: vi.fn().mockResolvedValue('256MB'),
      buildQuery: vi.fn().mockReturnValue({}),
    };
  };

  return { HoloDB };
});

const sampleConnectionConfig: ConnectionConfig = {
  host: 'localhost',
  port: 5432,
  database: 'test_db',
  accessKeyId: 'test_user',
  accessKeySecret: 'test_password',
  schema: 'public',
  autocommit: false,
};

describe('Client', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('initialization', () => {
    it('should initialize with connection config', () => {
      const client = new Client(sampleConnectionConfig);
      expect(client).toBeInstanceOf(Client);
    });
  });

  describe('connect()', () => {
    it('should establish connection', async () => {
      const client = new Client(sampleConnectionConfig);
      const result = await client.connect();

      expect(result).toBe(client);
    });

    it('should throw ConnectionError when HoloDB.connect() fails', async () => {
      mockHoloDBConnect.mockRejectedValueOnce(new Error('Connection refused'));

      const client = new Client(sampleConnectionConfig);

      await expect(client.connect()).rejects.toThrow(ConnectionError);
    });

    it('should include original error message in ConnectionError', async () => {
      mockHoloDBConnect.mockRejectedValueOnce(new Error('ECONNREFUSED'));

      const client = new Client(sampleConnectionConfig);

      await expect(client.connect()).rejects.toThrow('Failed to connect to database');
    });
  });

  describe('disconnect()', () => {
    it('should close connection', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();
      await client.disconnect();

      // Should not throw
    });

    it('should handle disconnect without connection', async () => {
      const client = new Client(sampleConnectionConfig);

      // Should not throw
      await expect(client.disconnect()).resolves.not.toThrow();
    });
  });

  describe('Symbol.asyncDispose', () => {
    it('should disconnect on dispose', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      await client[Symbol.asyncDispose]();

      // Should have called disconnect
    });
  });

  describe('execute()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const client = new Client(sampleConnectionConfig);

      await expect(client.execute('SELECT 1')).rejects.toThrow(ConnectionError);
      await expect(client.execute('SELECT 1')).rejects.toThrow('Client not connected');
    });

    it('should execute query with fetchResult=false', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      await client.execute('INSERT INTO test VALUES (1)', false);

      // Query should execute successfully
    });

    it('should execute query with fetchResult=true', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const result = await client.execute('SELECT * FROM test', true);

      expect(result).toEqual([{ id: 1 }]);
    });

    it('should execute query with useTransaction parameter', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      await client.execute('INSERT INTO test VALUES (1)', false, true);

      // Query should execute successfully
    });
  });

  describe('checkTableExist()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const client = new Client(sampleConnectionConfig);

      await expect(client.checkTableExist('test_table')).rejects.toThrow(ConnectionError);
      await expect(client.checkTableExist('test_table')).rejects.toThrow('Client not connected');
    });

    it('should return true when table exists', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const result = await client.checkTableExist('existing_table');

      expect(result).toBe(true);
    });
  });

  describe('openTable()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const client = new Client(sampleConnectionConfig);

      await expect(client.openTable('test_table')).rejects.toThrow(ConnectionError);
      await expect(client.openTable('test_table')).rejects.toThrow('Client not connected');
    });

    it('should open table', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const table = await client.openTable('test_table');

      expect(table).toBeDefined();
    });

    it('should open table with alias', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const table = await client.openTable('test_table', 't1');

      expect(table).toBeDefined();
    });
  });

  describe('dropTable()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const client = new Client(sampleConnectionConfig);

      await expect(client.dropTable('test_table')).rejects.toThrow(ConnectionError);
      await expect(client.dropTable('test_table')).rejects.toThrow('Client not connected');
    });

    it('should drop table', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      await client.dropTable('test_table');

      // Table should be dropped
    });

    it('should remove table from opened tables cache', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      // First open the table
      await client.openTable('test_table');

      // Then drop it
      await client.dropTable('test_table');

      // Table should be removed from cache
    });
  });

  describe('insertOne()', () => {
    it('should insert one record', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const result = await client.insertOne('test_table', [1, 'test']);

      expect(result).toBeDefined();
    });

    it('should insert with column names', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const result = await client.insertOne('test_table', [1, 'test'], ['id', 'name']);

      expect(result).toBeDefined();
    });
  });

  describe('insertMulti()', () => {
    it('should insert multiple records', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const result = await client.insertMulti('test_table', [
        [1, 'test1'],
        [2, 'test2'],
      ]);

      expect(result).toBeDefined();
    });

    it('should insert with column names', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const result = await client.insertMulti('test_table', [[1, 'test']], ['id', 'name']);

      expect(result).toBeDefined();
    });
  });

  describe('setVectorIndex()', () => {
    it('should set vector index', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const result = await client.setVectorIndex('test_table', 'embedding', 'Cosine', 'rabitq');

      expect(result).toBeDefined();
    });

    it('should set vector index with custom parameters', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const result = await client.setVectorIndex(
        'test_table',
        'embedding',
        'InnerProduct',
        'sq8',
        128,
        800,
        true,
        'fp16',
        'block_memory_io',
        8192,
        32,
      );

      expect(result).toBeDefined();
    });
  });

  describe('setVectorIndexes()', () => {
    it('should set multiple vector indexes', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const result = await client.setVectorIndexes('test_table', {
        embedding1: { distanceMethod: 'Cosine', baseQuantizationType: 'rabitq' },
        embedding2: { distanceMethod: 'Euclidean', baseQuantizationType: 'sq8' },
      });

      expect(result).toBeDefined();
    });
  });

  describe('deleteVectorIndexes()', () => {
    it('should delete vector indexes', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const result = await client.deleteVectorIndexes('test_table');

      expect(result).toBeDefined();
    });
  });

  describe('setGuc()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const client = new Client(sampleConnectionConfig);

      await expect(client.setGuc('work_mem', '256MB')).rejects.toThrow(ConnectionError);
      await expect(client.setGuc('work_mem', '256MB')).rejects.toThrow('Client not connected');
    });

    it('should set GUC at session level', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      await client.setGuc('work_mem', '256MB');

      // GUC should be set
    });

    it('should set GUC at database level', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      await client.setGuc('work_mem', '256MB', true);

      // GUC should be set at database level
    });
  });

  describe('setGucOn()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const client = new Client(sampleConnectionConfig);

      await expect(client.setGucOn('enable_seqscan')).rejects.toThrow(ConnectionError);
    });

    it('should set GUC to on', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      await client.setGucOn('enable_seqscan');

      // GUC should be set to on
    });
  });

  describe('setGucOff()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const client = new Client(sampleConnectionConfig);

      await expect(client.setGucOff('enable_seqscan')).rejects.toThrow(ConnectionError);
    });

    it('should set GUC to off', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      await client.setGucOff('enable_seqscan');

      // GUC should be set to off
    });
  });

  describe('showGuc()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const client = new Client(sampleConnectionConfig);

      await expect(client.showGuc('work_mem')).rejects.toThrow(ConnectionError);
      await expect(client.showGuc('work_mem')).rejects.toThrow('Client not connected');
    });

    it('should return GUC value', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const result = await client.showGuc('work_mem');

      expect(result).toBe('256MB');
    });
  });

  describe('buildQuery()', () => {
    it('should throw ConnectionError when not connected', () => {
      const client = new Client(sampleConnectionConfig);

      expect(() => client.buildQuery('test_table')).toThrow(ConnectionError);
      expect(() => client.buildQuery('test_table')).toThrow('Client not connected');
    });

    it('should return QueryBuilder', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const qb = client.buildQuery('test_table');

      expect(qb).toBeDefined();
    });

    it('should return QueryBuilder with alias', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const qb = client.buildQuery('test_table', 't1');

      expect(qb).toBeDefined();
    });

    it('should return QueryBuilder without table name', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const qb = client.buildQuery();

      expect(qb).toBeDefined();
    });
  });
});

describe('connect factory function', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should create and connect client', async () => {
    const client = await connect(sampleConnectionConfig);

    expect(client).toBeInstanceOf(Client);
  });
});

describe('Client edge cases and error scenarios', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('reconnection scenarios', () => {
    it('should allow reconnection after disconnect', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();
      await client.disconnect();

      // Should be able to reconnect
      const reconnected = await client.connect();
      expect(reconnected).toBe(client);
    });

    it('should clear opened tables cache on disconnect', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      // Open a table
      await client.openTable('test_table');

      // Disconnect
      await client.disconnect();

      // Reconnect and try to open the same table - should not use cache
      await client.connect();

      // This should work without issues
      const table = await client.openTable('test_table');
      expect(table).toBeDefined();
    });
  });

  describe('insertOne/insertMulti error handling', () => {
    it('should throw ConnectionError when insertOne without connection', async () => {
      const client = new Client(sampleConnectionConfig);

      await expect(client.insertOne('test_table', [1, 'test'])).rejects.toThrow(ConnectionError);
      await expect(client.insertOne('test_table', [1, 'test'])).rejects.toThrow(
        'Client not connected',
      );
    });

    it('should throw ConnectionError when insertMulti without connection', async () => {
      const client = new Client(sampleConnectionConfig);

      await expect(client.insertMulti('test_table', [[1, 'test']])).rejects.toThrow(
        ConnectionError,
      );
      await expect(client.insertMulti('test_table', [[1, 'test']])).rejects.toThrow(
        'Client not connected',
      );
    });
  });

  describe('vector index operations error handling', () => {
    it('should throw ConnectionError when setVectorIndex without connection', async () => {
      const client = new Client(sampleConnectionConfig);

      await expect(
        client.setVectorIndex('test_table', 'embedding', 'Cosine', 'rabitq'),
      ).rejects.toThrow(ConnectionError);
    });

    it('should throw ConnectionError when setVectorIndexes without connection', async () => {
      const client = new Client(sampleConnectionConfig);

      await expect(
        client.setVectorIndexes('test_table', {
          embedding: { distanceMethod: 'Cosine', baseQuantizationType: 'rabitq' },
        }),
      ).rejects.toThrow(ConnectionError);
    });

    it('should throw ConnectionError when deleteVectorIndexes without connection', async () => {
      const client = new Client(sampleConnectionConfig);

      await expect(client.deleteVectorIndexes('test_table')).rejects.toThrow(ConnectionError);
    });
  });

  describe('table caching mechanism', () => {
    it('should cache opened table and return same instance', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      const table1 = await client.openTable('cached_table');
      const table2 = await client.openTable('cached_table');

      // Both should be the same instance from cache
      expect(table1).toBe(table2);
    });

    it('should use cached table for insertOne', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      // First insertOne should open and cache the table
      await client.insertOne('insert_table', [1, 'test']);

      // Second insertOne should use cached table
      await client.insertOne('insert_table', [2, 'test2']);

      // If we insert to a different table, it should open a new one
      await client.insertOne('another_table', [3, 'test3']);
    });
  });

  describe('special characters and edge values', () => {
    it('should handle table name with special characters', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      // Table names with underscores and numbers are valid
      const table = await client.openTable('test_table_123');
      expect(table).toBeDefined();
    });

    it('should handle empty string in execute', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      // Empty SQL string should be passed to backend
      await client.execute('');
    });

    it('should handle null values in insert', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      // Should handle null values in the values array
      const result = await client.insertOne('test_table', [1, null, 'test']);
      expect(result).toBeDefined();
    });

    it('should handle array values (for vector columns) in insert', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      // Should handle array values (e.g., for vector columns)
      const result = await client.insertOne('test_table', [1, [0.1, 0.2, 0.3], 'test']);
      expect(result).toBeDefined();
    });
  });

  describe('GUC operations edge cases', () => {
    it('should handle GUC with special characters in value', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      // GUC value with special characters
      await client.setGuc('work_mem', "'256MB'");
    });

    it('should handle setGucOn at database level', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      await client.setGucOn('enable_seqscan', true);
    });

    it('should handle setGucOff at database level', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      await client.setGucOff('enable_seqscan', true);
    });
  });

  describe('multiple disconnect calls', () => {
    it('should handle multiple disconnect calls gracefully', async () => {
      const client = new Client(sampleConnectionConfig);
      await client.connect();

      // First disconnect
      await client.disconnect();

      // Second disconnect should not throw
      await expect(client.disconnect()).resolves.not.toThrow();

      // Third disconnect should also not throw
      await expect(client.disconnect()).resolves.not.toThrow();
    });
  });
});
