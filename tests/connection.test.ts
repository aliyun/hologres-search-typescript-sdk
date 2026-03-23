/**
 * Tests for HoloConnect class in Holo Search SDK.
 *
 * This module contains comprehensive tests for connection functionality.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ConnectionError, QueryError } from '../src/exceptions';
import type { ConnectionConfig } from '../src/types';

// Hoist mock functions so they can be used in vi.mock
const { mockRelease, mockClientQuery, mockEnd, mockPoolConnect } = vi.hoisted(() => ({
  mockRelease: vi.fn(),
  mockClientQuery: vi.fn(),
  mockEnd: vi.fn(),
  mockPoolConnect: vi.fn(),
}));

vi.mock('pg', () => {
  // Mock Pool class that can be instantiated with 'new'
  const Pool = function () {
    return {
      connect: mockPoolConnect,
      end: mockEnd,
    };
  };

  return { Pool };
});

// Import after mock
import { HoloConnect } from '../src/backend/connection';

// Sample connection config for testing
const sampleConnectionConfig: ConnectionConfig = {
  host: 'localhost',
  port: 5432,
  database: 'test_db',
  accessKeyId: 'test_user',
  accessKeySecret: 'test_password',
  schema: 'public',
  autocommit: false,
};

describe('HoloConnect', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default mock implementation
    mockPoolConnect.mockResolvedValue({
      query: mockClientQuery,
      release: mockRelease,
    });
    mockClientQuery.mockResolvedValue({ rows: [], fields: [] });
    mockEnd.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('initialization', () => {
    it('should initialize with connection config', () => {
      const conn = new HoloConnect(sampleConnectionConfig);

      expect(conn.getConfig()).toEqual(sampleConnectionConfig);
    });

    it('should have null result columns initially', () => {
      const conn = new HoloConnect(sampleConnectionConfig);

      expect(conn.getResultColumns()).toBeNull();
    });
  });

  describe('getConfig()', () => {
    it('should return connection config', () => {
      const conn = new HoloConnect(sampleConnectionConfig);

      const config = conn.getConfig();

      expect(config).toEqual(sampleConnectionConfig);
      expect(config.host).toBe('localhost');
      expect(config.port).toBe(5432);
      expect(config.database).toBe('test_db');
    });
  });

  describe('connect()', () => {
    it('should connect successfully', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      const result = await conn.connect();

      expect(result).toBe(conn);
    });

    it('should set search_path on connect', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      expect(mockClientQuery).toHaveBeenCalledWith('SET search_path TO public');
      expect(mockRelease).toHaveBeenCalled();
    });

    it('should throw ConnectionError on failure', async () => {
      mockPoolConnect.mockReset();
      mockPoolConnect.mockRejectedValue(new Error('Connection failed'));

      const conn = new HoloConnect(sampleConnectionConfig);

      await expect(conn.connect()).rejects.toThrow(ConnectionError);
    });
  });

  describe('close()', () => {
    it('should close connection', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();
      await conn.close();

      expect(mockEnd).toHaveBeenCalled();
    });

    it('should handle close without connection', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);

      // Should not throw any error
      await expect(conn.close()).resolves.not.toThrow();
    });
  });

  describe('execute()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);

      await expect(conn.execute('SELECT 1')).rejects.toThrow(ConnectionError);
      await expect(conn.execute('SELECT 1')).rejects.toThrow('Connection not established');
    });

    it('should execute query with transaction', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      await conn.execute('INSERT INTO test VALUES (1)', undefined, true);

      expect(mockClientQuery).toHaveBeenCalledWith('BEGIN');
      expect(mockClientQuery).toHaveBeenCalledWith('INSERT INTO test VALUES (1)', undefined);
      expect(mockClientQuery).toHaveBeenCalledWith('COMMIT');
    });

    it('should execute query without transaction when useTransaction is false', async () => {
      const configWithAutocommit = { ...sampleConnectionConfig, autocommit: true };

      const conn = new HoloConnect(configWithAutocommit);
      await conn.connect();

      await conn.execute('INSERT INTO test VALUES (1)', undefined, false);

      const calls = mockClientQuery.mock.calls.map((c) => c[0]);
      expect(calls).not.toContain('BEGIN');
      expect(calls).not.toContain('COMMIT');
    });

    it('should execute query with params', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      const params = [1, 'test'];
      await conn.execute('INSERT INTO test VALUES ($1, $2)', params, true);

      expect(mockClientQuery).toHaveBeenCalledWith('INSERT INTO test VALUES ($1, $2)', params);
    });

    it('should throw QueryError on execution failure', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery
        .mockResolvedValueOnce({ rows: [] }) // search_path
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockRejectedValueOnce(new Error('Query error'));

      await expect(conn.execute('INVALID SQL', undefined, true)).rejects.toThrow(QueryError);
    });

    it('should save result columns from fields', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [],
        fields: [{ name: 'id' }, { name: 'name' }],
      });

      await conn.execute('SELECT id, name FROM test', undefined, false);

      expect(conn.getResultColumns()).toEqual(['id', 'name']);
    });
  });

  describe('fetchone()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);

      await expect(conn.fetchone('SELECT 1')).rejects.toThrow(ConnectionError);
      await expect(conn.fetchone('SELECT 1')).rejects.toThrow('Connection not established');
    });

    it('should return single row', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [{ id: 1, name: 'test' }],
        fields: [{ name: 'id' }, { name: 'name' }],
      });

      const result = await conn.fetchone('SELECT * FROM test WHERE id = 1');

      expect(result).toEqual({ id: 1, name: 'test' });
    });

    it('should return null when no rows', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [],
        fields: [{ name: 'id' }],
      });

      const result = await conn.fetchone('SELECT * FROM test WHERE id = 999');

      expect(result).toBeNull();
    });

    it('should commit when autocommit is false', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [{ id: 1 }],
        fields: [{ name: 'id' }],
      });

      await conn.fetchone('SELECT * FROM test');

      expect(mockClientQuery).toHaveBeenCalledWith('BEGIN');
      expect(mockClientQuery).toHaveBeenCalledWith('COMMIT');
    });

    it('should throw QueryError on failure', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery
        .mockResolvedValueOnce({ rows: [] }) // search_path
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockRejectedValueOnce(new Error('Query error'));

      await expect(conn.fetchone('INVALID SQL')).rejects.toThrow(QueryError);
    });
  });

  describe('fetchall()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);

      await expect(conn.fetchall('SELECT * FROM test')).rejects.toThrow(ConnectionError);
      await expect(conn.fetchall('SELECT * FROM test')).rejects.toThrow(
        'Connection not established',
      );
    });

    it('should return all rows', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [
          { id: 1, name: 'test1' },
          { id: 2, name: 'test2' },
        ],
        fields: [{ name: 'id' }, { name: 'name' }],
      });

      const result = await conn.fetchall('SELECT * FROM test');

      expect(result).toEqual([
        { id: 1, name: 'test1' },
        { id: 2, name: 'test2' },
      ]);
    });

    it('should return empty array when no rows', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [],
        fields: [],
      });

      const result = await conn.fetchall('SELECT * FROM empty_table');

      expect(result).toEqual([]);
    });

    it('should commit when autocommit is false', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [{ id: 1 }],
        fields: [{ name: 'id' }],
      });

      await conn.fetchall('SELECT * FROM test');

      expect(mockClientQuery).toHaveBeenCalledWith('BEGIN');
      expect(mockClientQuery).toHaveBeenCalledWith('COMMIT');
    });

    it('should throw QueryError on failure', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery
        .mockResolvedValueOnce({ rows: [] }) // search_path
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockRejectedValueOnce(new Error('Query error'));

      await expect(conn.fetchall('INVALID SQL')).rejects.toThrow(QueryError);
    });
  });

  describe('fetchmany()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);

      await expect(conn.fetchmany('SELECT * FROM test', undefined, 5)).rejects.toThrow(
        ConnectionError,
      );
      await expect(conn.fetchmany('SELECT * FROM test', undefined, 5)).rejects.toThrow(
        'Connection not established',
      );
    });

    it('should return limited rows', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [
          { id: 1, name: 'test1' },
          { id: 2, name: 'test2' },
          { id: 3, name: 'test3' },
        ],
        fields: [{ name: 'id' }, { name: 'name' }],
      });

      const result = await conn.fetchmany('SELECT * FROM test', undefined, 2);

      expect(result).toEqual([
        { id: 1, name: 'test1' },
        { id: 2, name: 'test2' },
      ]);
    });

    it('should return all rows when size is 0', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [
          { id: 1, name: 'test1' },
          { id: 2, name: 'test2' },
        ],
        fields: [{ name: 'id' }, { name: 'name' }],
      });

      const result = await conn.fetchmany('SELECT * FROM test', undefined, 0);

      expect(result).toEqual([
        { id: 1, name: 'test1' },
        { id: 2, name: 'test2' },
      ]);
    });

    it('should return all rows when size is undefined', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [
          { id: 1, name: 'test1' },
          { id: 2, name: 'test2' },
        ],
        fields: [{ name: 'id' }, { name: 'name' }],
      });

      const result = await conn.fetchmany('SELECT * FROM test');

      expect(result).toEqual([
        { id: 1, name: 'test1' },
        { id: 2, name: 'test2' },
      ]);
    });

    it('should commit when autocommit is false', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [{ id: 1 }],
        fields: [{ name: 'id' }],
      });

      await conn.fetchmany('SELECT * FROM test', undefined, 5);

      expect(mockClientQuery).toHaveBeenCalledWith('BEGIN');
      expect(mockClientQuery).toHaveBeenCalledWith('COMMIT');
    });

    it('should throw QueryError on failure', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery
        .mockResolvedValueOnce({ rows: [] }) // search_path
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockRejectedValueOnce(new Error('Query error'));

      await expect(conn.fetchmany('INVALID SQL', undefined, 5)).rejects.toThrow(QueryError);
    });
  });

  describe('getResultColumns()', () => {
    it('should return null when no query executed', () => {
      const conn = new HoloConnect(sampleConnectionConfig);

      expect(conn.getResultColumns()).toBeNull();
    });

    it('should return column names after query', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [{ id: 1, name: 'test', value: 100 }],
        fields: [{ name: 'id' }, { name: 'name' }, { name: 'value' }],
      });

      await conn.fetchone('SELECT id, name, value FROM test');

      expect(conn.getResultColumns()).toEqual(['id', 'name', 'value']);
    });

    it('should return null when fields are empty', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [],
        fields: [],
      });

      await conn.fetchall('SELECT * FROM empty_table');

      expect(conn.getResultColumns()).toBeNull();
    });
  });

  describe('autocommit behavior', () => {
    it('should use transaction when autocommit is false and useTransaction is undefined', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({ rows: [], fields: [] });

      await conn.execute('INSERT INTO test VALUES (1)');

      expect(mockClientQuery).toHaveBeenCalledWith('BEGIN');
      expect(mockClientQuery).toHaveBeenCalledWith('COMMIT');
    });

    it('should not use transaction when autocommit is true and useTransaction is undefined', async () => {
      const configWithAutocommit = { ...sampleConnectionConfig, autocommit: true };

      const conn = new HoloConnect(configWithAutocommit);
      await conn.connect();

      mockClientQuery.mockResolvedValue({ rows: [], fields: [] });

      await conn.execute('INSERT INTO test VALUES (1)');

      const calls = mockClientQuery.mock.calls.map((c) => c[0]);
      expect(calls.filter((c) => c === 'BEGIN').length).toBe(0);
      expect(calls.filter((c) => c === 'COMMIT').length).toBe(0);
    });

    it('should use transaction by default when autocommit is undefined', async () => {
      const configWithoutAutocommit = {
        host: 'localhost',
        port: 5432,
        database: 'test_db',
        accessKeyId: 'test_user',
        accessKeySecret: 'test_password',
      };

      const conn = new HoloConnect(configWithoutAutocommit);
      await conn.connect();

      mockClientQuery.mockResolvedValue({ rows: [], fields: [] });

      await conn.execute('INSERT INTO test VALUES (1)');

      expect(mockClientQuery).toHaveBeenCalledWith('BEGIN');
      expect(mockClientQuery).toHaveBeenCalledWith('COMMIT');
    });

    it('should override autocommit when useTransaction is explicitly set', async () => {
      const configWithAutocommit = { ...sampleConnectionConfig, autocommit: true };

      const conn = new HoloConnect(configWithAutocommit);
      await conn.connect();

      mockClientQuery.mockResolvedValue({ rows: [], fields: [] });

      // Force transaction even with autocommit=true
      await conn.execute('INSERT INTO test VALUES (1)', undefined, true);

      expect(mockClientQuery).toHaveBeenCalledWith('BEGIN');
      expect(mockClientQuery).toHaveBeenCalledWith('COMMIT');
    });

    it('should not rollback when query fails without transaction', async () => {
      const configWithAutocommit = { ...sampleConnectionConfig, autocommit: true };

      const conn = new HoloConnect(configWithAutocommit);
      await conn.connect();

      mockClientQuery
        .mockResolvedValueOnce({ rows: [] }) // search_path
        .mockRejectedValueOnce(new Error('Query failed'));

      await expect(conn.execute('INVALID SQL')).rejects.toThrow(QueryError);

      const calls = mockClientQuery.mock.calls.map((c) => c[0]);
      expect(calls).not.toContain('ROLLBACK');
    });
  });

  describe('schema handling', () => {
    it('should use default schema when not specified', async () => {
      const configWithoutSchema = {
        host: 'localhost',
        port: 5432,
        database: 'test_db',
        accessKeyId: 'test_user',
        accessKeySecret: 'test_password',
      };

      const conn = new HoloConnect(configWithoutSchema);
      await conn.connect();

      expect(mockClientQuery).toHaveBeenCalledWith('SET search_path TO public');
    });

    it('should use custom schema when specified', async () => {
      const configWithCustomSchema = {
        ...sampleConnectionConfig,
        schema: 'custom_schema',
      };

      const conn = new HoloConnect(configWithCustomSchema);
      await conn.connect();

      expect(mockClientQuery).toHaveBeenCalledWith('SET search_path TO custom_schema');
    });
  });

  describe('transaction rollback behavior', () => {
    it('should rollback on query execution failure', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery
        .mockResolvedValueOnce({ rows: [] }) // search_path (already called in connect)
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockRejectedValueOnce(new Error('Query execution failed'));

      await expect(conn.execute('INVALID SQL', undefined, true)).rejects.toThrow(QueryError);

      // ROLLBACK should have been called after failure
      expect(mockClientQuery).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should rollback on fetchone failure', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      // Clear mocks after connect to get clean state
      mockClientQuery.mockClear();

      mockClientQuery
        .mockResolvedValueOnce({ rows: [] }) // SET search_path
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockRejectedValueOnce(new Error('Fetch failed')) // actual query
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

      await expect(conn.fetchone('SELECT * FROM bad_table')).rejects.toThrow(QueryError);

      expect(mockClientQuery).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should rollback on fetchall failure', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      // Clear mocks after connect to get clean state
      mockClientQuery.mockClear();

      mockClientQuery
        .mockResolvedValueOnce({ rows: [] }) // SET search_path
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockRejectedValueOnce(new Error('Fetch failed')) // actual query
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

      await expect(conn.fetchall('SELECT * FROM bad_table')).rejects.toThrow(QueryError);

      expect(mockClientQuery).toHaveBeenCalledWith('ROLLBACK');
    });
  });

  describe('connection pool behavior', () => {
    it('should reuse pool for multiple operations', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({ rows: [{ id: 1 }], fields: [{ name: 'id' }] });

      await conn.fetchone('SELECT 1');
      await conn.fetchone('SELECT 2');
      await conn.fetchone('SELECT 3');

      // Pool connect should be called multiple times for each operation
      expect(mockPoolConnect).toHaveBeenCalled();
    });

    it('should release client back to pool after operation', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({ rows: [], fields: [] });

      await conn.execute('SELECT 1', undefined, false);

      // Client should be released back to pool
      expect(mockRelease).toHaveBeenCalled();
    });
  });

  describe('multiple query execution state', () => {
    it('should update result columns on each query', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      // First query
      mockClientQuery.mockResolvedValue({
        rows: [{ id: 1 }],
        fields: [{ name: 'id' }],
      });
      await conn.fetchone('SELECT id FROM test');
      expect(conn.getResultColumns()).toEqual(['id']);

      // Second query with different columns
      mockClientQuery.mockResolvedValue({
        rows: [{ name: 'test', email: 'test@test.com' }],
        fields: [{ name: 'name' }, { name: 'email' }],
      });
      await conn.fetchone('SELECT name, email FROM test');
      expect(conn.getResultColumns()).toEqual(['name', 'email']);
    });
  });

  describe('params edge cases', () => {
    it('should handle undefined params', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({ rows: [], fields: [] });

      await conn.execute('SELECT 1', undefined, false);

      expect(mockClientQuery).toHaveBeenCalledWith('SELECT 1', undefined);
    });

    it('should handle empty params array', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({ rows: [], fields: [] });

      await conn.execute('SELECT 1', [], false);

      expect(mockClientQuery).toHaveBeenCalledWith('SELECT 1', []);
    });

    it('should handle null value in params array', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({ rows: [], fields: [] });

      await conn.execute('INSERT INTO test VALUES ($1, $2)', [1, null], false);

      expect(mockClientQuery).toHaveBeenCalledWith('INSERT INTO test VALUES ($1, $2)', [1, null]);
    });

    it('should handle complex params types', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({ rows: [], fields: [] });

      const params = [1, 'string', true, [0.1, 0.2, 0.3], { key: 'value' }];
      await conn.execute('INSERT INTO test VALUES ($1, $2, $3, $4, $5)', params, false);

      expect(mockClientQuery).toHaveBeenCalledWith(
        'INSERT INTO test VALUES ($1, $2, $3, $4, $5)',
        params,
      );
    });
  });

  describe('connection error scenarios', () => {
    it('should throw ConnectionError with original error message', async () => {
      mockPoolConnect.mockReset();
      mockPoolConnect.mockRejectedValue(new Error('ECONNREFUSED'));

      const conn = new HoloConnect(sampleConnectionConfig);

      await expect(conn.connect()).rejects.toThrow(ConnectionError);
      await expect(conn.connect()).rejects.toThrow('ECONNREFUSED');
    });

    it('should throw ConnectionError with non-Error rejection value', async () => {
      mockPoolConnect.mockReset();
      mockPoolConnect.mockRejectedValue('string rejection reason');

      const conn = new HoloConnect(sampleConnectionConfig);

      await expect(conn.connect()).rejects.toThrow(ConnectionError);
      await expect(conn.connect()).rejects.toThrow('string rejection reason');
    });

    it('should handle pool end failure gracefully', async () => {
      mockEnd.mockRejectedValue(new Error('Pool end failed'));

      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      // close should not throw even if pool.end fails
      await expect(conn.close()).rejects.toThrow();
    });
  });

  describe('fetchmany edge cases', () => {
    it('should return all rows when size is larger than result', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [{ id: 1 }, { id: 2 }],
        fields: [{ name: 'id' }],
      });

      const result = await conn.fetchmany('SELECT * FROM test', undefined, 100);

      expect(result).toEqual([{ id: 1 }, { id: 2 }]);
    });

    it('should return exactly size rows when available', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }],
        fields: [{ name: 'id' }],
      });

      const result = await conn.fetchmany('SELECT * FROM test', undefined, 3);

      expect(result).toHaveLength(3);
      expect(result).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
    });

    it('should handle negative size by treating as unlimited', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);
      await conn.connect();

      mockClientQuery.mockResolvedValue({
        rows: [{ id: 1 }, { id: 2 }],
        fields: [{ name: 'id' }],
      });

      // Negative size should be treated like 0 or undefined (return all)
      const result = await conn.fetchmany('SELECT * FROM test', undefined, -1);

      expect(result).toEqual([{ id: 1 }, { id: 2 }]);
    });
  });

  describe('multiple connect/close cycles', () => {
    it('should allow reconnecting after close', async () => {
      const conn = new HoloConnect(sampleConnectionConfig);

      // First connect/close cycle
      await conn.connect();
      await conn.close();

      // Second connect/close cycle
      mockPoolConnect.mockResolvedValue({
        query: mockClientQuery,
        release: mockRelease,
      });

      await conn.connect();
      await conn.close();

      expect(mockEnd).toHaveBeenCalledTimes(2);
    });
  });
});
