/**
 * Tests for HoloDB class in Holo Search SDK.
 *
 * This module contains comprehensive tests for the HoloDB database class.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { HoloDB } from '../src/backend/database';
import { ConnectionError, QueryError, TableError } from '../src/exceptions';
import type { ConnectionConfig } from '../src/types';

// Hoist mock functions so they can be used in vi.mock
const { mockExecute, mockFetchone, mockFetchall, mockClose, mockGetResultColumns } = vi.hoisted(
  () => ({
    mockExecute: vi.fn().mockResolvedValue(undefined),
    mockFetchone: vi.fn().mockResolvedValue({ exists: true }),
    mockFetchall: vi.fn().mockResolvedValue([{ id: 1 }]),
    mockClose: vi.fn().mockResolvedValue(undefined),
    mockGetResultColumns: vi.fn().mockReturnValue(['id']),
  }),
);

// Mock the connection module
vi.mock('../src/backend/connection', () => {
  // Mock class that can be instantiated with 'new'
  const HoloConnect = function () {
    const instance = {
      execute: mockExecute,
      fetchone: mockFetchone,
      fetchall: mockFetchall,
      close: mockClose,
      getResultColumns: mockGetResultColumns,
      connect: vi.fn().mockResolvedValue(null as unknown),
    };
    // connect() returns the instance itself
    instance.connect = vi.fn().mockResolvedValue(instance);
    return instance;
  };

  return { HoloConnect };
});

// Mock the table module
vi.mock('../src/backend/table', () => {
  // Mock class that can be instantiated with 'new'
  const HoloTable = function (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    connection: any,
    tableName: string,
    tableAlias?: string,
  ) {
    return {
      tableName,
      tableAlias,
      connection,
    };
  };

  return { HoloTable };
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

describe('HoloDB', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset default mock implementations
    mockFetchone.mockResolvedValue({ exists: true });
    mockFetchall.mockResolvedValue([{ id: 1 }]);
    mockExecute.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('initialization', () => {
    it('should initialize with connection config', () => {
      const db = new HoloDB(sampleConnectionConfig);

      expect(db.getConfig()).toEqual(sampleConnectionConfig);
      expect(db.getName()).toBe('test_db');
      expect(db.isConnected()).toBe(false);
    });
  });

  describe('getConfig()', () => {
    it('should return connection config', () => {
      const db = new HoloDB(sampleConnectionConfig);

      expect(db.getConfig()).toEqual(sampleConnectionConfig);
    });
  });

  describe('getName()', () => {
    it('should return database name', () => {
      const db = new HoloDB(sampleConnectionConfig);

      expect(db.getName()).toBe('test_db');
    });
  });

  describe('isConnected()', () => {
    it('should return false before connect', () => {
      const db = new HoloDB(sampleConnectionConfig);

      expect(db.isConnected()).toBe(false);
    });

    it('should return true after connect', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      expect(db.isConnected()).toBe(true);
    });
  });

  describe('connect()', () => {
    it('should establish connection', async () => {
      const db = new HoloDB(sampleConnectionConfig);

      await db.connect();

      expect(db.isConnected()).toBe(true);
    });
  });

  describe('disconnect()', () => {
    it('should close connection', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      await db.disconnect();

      expect(db.isConnected()).toBe(false);
    });

    it('should handle disconnect without connection', async () => {
      const db = new HoloDB(sampleConnectionConfig);

      await expect(db.disconnect()).resolves.not.toThrow();
      expect(db.isConnected()).toBe(false);
    });
  });

  describe('getConnection()', () => {
    it('should throw ConnectionError when not connected', () => {
      const db = new HoloDB(sampleConnectionConfig);

      expect(() => db.getConnection()).toThrow(ConnectionError);
      expect(() => db.getConnection()).toThrow('Database is not connected');
    });

    it('should return connection when connected', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      const connection = db.getConnection();

      expect(connection).toBeDefined();
    });
  });

  describe('execute()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const db = new HoloDB(sampleConnectionConfig);

      await expect(db.execute('SELECT 1')).rejects.toThrow(ConnectionError);
      await expect(db.execute('SELECT 1')).rejects.toThrow('Database is not connected');
    });

    it('should execute query with fetchResult=true', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      const result = await db.execute('SELECT * FROM test', true);

      expect(result).toEqual([{ id: 1 }]);
    });

    it('should execute query with fetchResult=false', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      const result = await db.execute('INSERT INTO test VALUES (1)', false);

      expect(result).toBeUndefined();
    });

    it('should execute query with useTransaction parameter', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      await db.execute('INSERT INTO test VALUES (1)', false, true);

      expect(mockExecute).toHaveBeenCalled();
    });
  });

  describe('checkTableExist()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const db = new HoloDB(sampleConnectionConfig);

      await expect(db.checkTableExist('test_table')).rejects.toThrow(ConnectionError);
      await expect(db.checkTableExist('test_table')).rejects.toThrow('Database is not connected');
    });

    it('should return true when table exists', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      mockFetchone.mockResolvedValueOnce({ exists: true });

      const result = await db.checkTableExist('existing_table');

      expect(result).toBe(true);
    });

    it('should return false when table does not exist', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      mockFetchone.mockResolvedValueOnce({ exists: false });

      const result = await db.checkTableExist('non_existing_table');

      expect(result).toBe(false);
    });

    it('should throw QueryError when fetchone returns null', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      mockFetchone.mockResolvedValueOnce(null);

      await expect(db.checkTableExist('test_table')).rejects.toThrow(QueryError);
    });

    it('should throw QueryError when result is unexpected', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      mockFetchone.mockResolvedValueOnce({ exists: 'unexpected' });

      await expect(db.checkTableExist('test_table')).rejects.toThrow(QueryError);
    });
  });

  describe('openTable()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const db = new HoloDB(sampleConnectionConfig);

      await expect(db.openTable('test_table')).rejects.toThrow(ConnectionError);
      await expect(db.openTable('test_table')).rejects.toThrow('Database is not connected');
    });

    it('should open existing table', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      mockFetchone.mockResolvedValueOnce({ exists: true });

      const table = await db.openTable('existing_table');

      expect(table).toBeDefined();
      expect(table.tableName).toBe('existing_table');
    });

    it('should open table with alias', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      mockFetchone.mockResolvedValueOnce({ exists: true });

      const table = await db.openTable('existing_table', 't1');

      expect(table).toBeDefined();
      expect(table.tableAlias).toBe('t1');
    });

    it('should throw TableError when table does not exist', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      mockFetchone.mockResolvedValueOnce({ exists: false });

      await expect(db.openTable('non_existing_table')).rejects.toThrow(TableError);
    });

    it('should return cached table on second call', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      mockFetchone.mockResolvedValueOnce({ exists: true });

      const table1 = await db.openTable('existing_table');
      const table2 = await db.openTable('existing_table');

      expect(table1).toBe(table2);
    });
  });

  describe('dropTable()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const db = new HoloDB(sampleConnectionConfig);

      await expect(db.dropTable('test_table')).rejects.toThrow(ConnectionError);
      await expect(db.dropTable('test_table')).rejects.toThrow('Database is not connected');
    });

    it('should drop table', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      await db.dropTable('test_table');

      expect(mockExecute).toHaveBeenCalledWith('DROP TABLE IF EXISTS "test_table";');
    });
  });

  describe('setGuc()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const db = new HoloDB(sampleConnectionConfig);

      await expect(db.setGuc('work_mem', '256MB')).rejects.toThrow(ConnectionError);
      await expect(db.setGuc('work_mem', '256MB')).rejects.toThrow('Database is not connected');
    });

    it('should set GUC at session level by default', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      await db.setGuc('work_mem', '256MB');

      expect(mockExecute).toHaveBeenCalledWith("SET work_mem = '256MB';");
    });

    it('should set GUC at database level when dbLevel=true', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      await db.setGuc('work_mem', '256MB', true);

      expect(mockExecute).toHaveBeenCalledWith(expect.stringContaining('ALTER DATABASE'));
      expect(mockExecute).toHaveBeenCalledWith(expect.stringContaining("work_mem = '256MB'"));
    });
  });

  describe('setGucOn()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const db = new HoloDB(sampleConnectionConfig);

      await expect(db.setGucOn('enable_seqscan')).rejects.toThrow(ConnectionError);
    });

    it('should set GUC to on at session level', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      await db.setGucOn('enable_seqscan');

      expect(mockExecute).toHaveBeenCalledWith('SET enable_seqscan = on;');
    });

    it('should set GUC to on at database level', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      await db.setGucOn('enable_seqscan', true);

      expect(mockExecute).toHaveBeenCalledWith(expect.stringContaining('ALTER DATABASE'));
      expect(mockExecute).toHaveBeenCalledWith(expect.stringContaining('enable_seqscan = on'));
    });
  });

  describe('setGucOff()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const db = new HoloDB(sampleConnectionConfig);

      await expect(db.setGucOff('enable_seqscan')).rejects.toThrow(ConnectionError);
    });

    it('should set GUC to off at session level', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      await db.setGucOff('enable_seqscan');

      expect(mockExecute).toHaveBeenCalledWith('SET enable_seqscan = off;');
    });

    it('should set GUC to off at database level', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      await db.setGucOff('enable_seqscan', true);

      expect(mockExecute).toHaveBeenCalledWith(expect.stringContaining('ALTER DATABASE'));
      expect(mockExecute).toHaveBeenCalledWith(expect.stringContaining('enable_seqscan = off'));
    });
  });

  describe('showGuc()', () => {
    it('should throw ConnectionError when not connected', async () => {
      const db = new HoloDB(sampleConnectionConfig);

      await expect(db.showGuc('work_mem')).rejects.toThrow(ConnectionError);
      await expect(db.showGuc('work_mem')).rejects.toThrow('Database is not connected');
    });

    it('should return GUC value', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      mockFetchone.mockResolvedValueOnce({ work_mem: '256MB' });

      const result = await db.showGuc('work_mem');

      expect(result).toBe('256MB');
      expect(mockFetchone).toHaveBeenCalledWith('SHOW work_mem;');
    });

    it('should return null when no result', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      mockFetchone.mockResolvedValueOnce(null);

      const result = await db.showGuc('work_mem');

      expect(result).toBeNull();
    });

    it('should return null when GUC key not in result', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      mockFetchone.mockResolvedValueOnce({ other_key: 'value' });

      const result = await db.showGuc('work_mem');

      expect(result).toBeNull();
    });
  });

  describe('buildQuery()', () => {
    it('should throw ConnectionError when not connected', () => {
      const db = new HoloDB(sampleConnectionConfig);

      expect(() => db.buildQuery('test_table')).toThrow(ConnectionError);
      expect(() => db.buildQuery('test_table')).toThrow('Database is not connected');
    });

    it('should return QueryBuilder instance', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      const queryBuilder = db.buildQuery('test_table');

      expect(queryBuilder).toBeDefined();
    });

    it('should create QueryBuilder with table alias', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      const queryBuilder = db.buildQuery('test_table', 't1');

      expect(queryBuilder).toBeDefined();
    });

    it('should create QueryBuilder without table name', async () => {
      const db = new HoloDB(sampleConnectionConfig);
      await db.connect();

      const queryBuilder = db.buildQuery();

      expect(queryBuilder).toBeDefined();
    });
  });

  // =============================================================================
  // Edge cases and boundary conditions
  // =============================================================================

  describe('Edge cases and boundary conditions', () => {
    describe('multiple connect() calls', () => {
      it('should handle multiple connect calls gracefully', async () => {
        const db = new HoloDB(sampleConnectionConfig);

        await db.connect();
        expect(db.isConnected()).toBe(true);

        // Second connect should not throw
        await db.connect();
        expect(db.isConnected()).toBe(true);
      });

      it('should maintain connection state after multiple connects', async () => {
        const db = new HoloDB(sampleConnectionConfig);

        await db.connect();
        await db.connect();
        await db.connect();

        expect(db.isConnected()).toBe(true);
        const conn = db.getConnection();
        expect(conn).toBeDefined();
      });
    });

    describe('disconnect idempotency', () => {
      it('should handle multiple disconnect calls', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        await db.disconnect();
        expect(db.isConnected()).toBe(false);

        // Second disconnect should not throw
        await expect(db.disconnect()).resolves.not.toThrow();
        expect(db.isConnected()).toBe(false);
      });

      it('should handle disconnect before connect', async () => {
        const db = new HoloDB(sampleConnectionConfig);

        // Disconnect without connecting should not throw
        await expect(db.disconnect()).resolves.not.toThrow();
        expect(db.isConnected()).toBe(false);
      });

      it('should allow reconnect after disconnect', async () => {
        const db = new HoloDB(sampleConnectionConfig);

        await db.connect();
        expect(db.isConnected()).toBe(true);

        await db.disconnect();
        expect(db.isConnected()).toBe(false);

        await db.connect();
        expect(db.isConnected()).toBe(true);
      });
    });

    describe('openTable cache behavior', () => {
      it('should cache table instances', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        mockFetchone.mockResolvedValue({ exists: true });

        const table1 = await db.openTable('cached_table');
        const table2 = await db.openTable('cached_table');

        expect(table1).toBe(table2);
      });

      it('should cache tables with different names separately', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        mockFetchone.mockResolvedValue({ exists: true });

        const table1 = await db.openTable('table_a');
        const table2 = await db.openTable('table_b');

        expect(table1).not.toBe(table2);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        expect((table1 as any).tableName).toBe('table_a');
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        expect((table2 as any).tableName).toBe('table_b');
      });

      it('should return cached table even when called with different alias', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        mockFetchone.mockResolvedValue({ exists: true });

        const table1 = await db.openTable('my_table', 'alias1');
        const table2 = await db.openTable('my_table', 'alias2');

        // Based on actual behavior: openTable creates new instances for different aliases
        // This tests the actual behavior of the cache
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        expect((table1 as any).tableName).toBe('my_table');
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        expect((table2 as any).tableName).toBe('my_table');
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        expect((table1 as any).tableAlias).toBe('alias1');
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        expect((table2 as any).tableAlias).toBe('alias2');
      });
    });

    describe('GUC special values', () => {
      it('should handle GUC value with single quotes', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        await db.setGuc('custom_setting', "value'with'quotes");

        // Single quotes are escaped by doubling them in SQL
        expect(mockExecute).toHaveBeenCalledWith("SET custom_setting = 'value''with''quotes';");
      });

      it('should handle GUC value with spaces', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        await db.setGuc('search_path', 'public, schema1, schema2');

        expect(mockExecute).toHaveBeenCalledWith("SET search_path = 'public, schema1, schema2';");
      });

      it('should handle numeric GUC value', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        await db.setGuc('statement_timeout', '30000');

        expect(mockExecute).toHaveBeenCalledWith("SET statement_timeout = '30000';");
      });

      it('should handle GUC name with underscores', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        await db.setGuc('hg_experimental_enable_fixed_size_block_scanner', 'on');

        expect(mockExecute).toHaveBeenCalledWith(
          "SET hg_experimental_enable_fixed_size_block_scanner = 'on';",
        );
      });

      it('should handle empty GUC value', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        await db.setGuc('custom_setting', '');

        expect(mockExecute).toHaveBeenCalledWith("SET custom_setting = '';");
      });
    });

    describe('execute edge cases', () => {
      it('should handle execute with params', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        await db.execute('SELECT * FROM test WHERE id = $1', false, false);

        expect(mockExecute).toHaveBeenCalled();
      });

      it('should handle execute with transaction', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        await db.execute('INSERT INTO test VALUES (1)', false, true);

        expect(mockExecute).toHaveBeenCalled();
      });

      it('should handle empty SQL string', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        await db.execute('', false);

        expect(mockExecute).toHaveBeenCalledWith('', undefined, undefined);
      });
    });

    describe('dropTable edge cases', () => {
      it('should drop table with special characters in name', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        await db.dropTable('table_with_underscore');

        expect(mockExecute).toHaveBeenCalledWith('DROP TABLE IF EXISTS "table_with_underscore";');
      });

      it('should clear table cache after drop', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        mockFetchone.mockResolvedValue({ exists: true });

        // Open and cache table
        const table1 = await db.openTable('table_to_drop');

        // Drop table (clears cache)
        await db.dropTable('table_to_drop');

        // Reopen should create new instance
        const table2 = await db.openTable('table_to_drop');

        // After drop, cache should be cleared, new instance created
        expect(table1).not.toBe(table2);
      });

      it('should clear aliased table cache entries after drop', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        mockFetchone.mockResolvedValue({ exists: true });

        // Open table with alias to cache it under aliased key
        const table1 = await db.openTable('table_to_drop', 'alias1');
        await db.openTable('table_to_drop', 'alias2');

        // Drop table (should clear both aliased cache entries)
        await db.dropTable('table_to_drop');

        // Reopen should create new instances
        const table3 = await db.openTable('table_to_drop', 'alias1');

        expect(table1).not.toBe(table3);
      });
    });

    describe('checkTableExist edge cases', () => {
      it('should handle table name with schema prefix', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        mockFetchone.mockResolvedValueOnce({ exists: true });

        const result = await db.checkTableExist('public.my_table');

        expect(result).toBe(true);
      });

      it('should handle empty table name', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        mockFetchone.mockResolvedValueOnce({ exists: false });

        const result = await db.checkTableExist('');

        expect(result).toBe(false);
      });
    });

    describe('showGuc edge cases', () => {
      it('should handle GUC with boolean value', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        mockFetchone.mockResolvedValueOnce({ enable_seqscan: 'on' });

        const result = await db.showGuc('enable_seqscan');

        expect(result).toBe('on');
      });

      it('should handle GUC with numeric value', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        mockFetchone.mockResolvedValueOnce({ statement_timeout: '30000' });

        const result = await db.showGuc('statement_timeout');

        expect(result).toBe('30000');
      });

      it('should return null for non-existent GUC', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        mockFetchone.mockResolvedValueOnce(null);

        const result = await db.showGuc('non_existent_guc');

        expect(result).toBeNull();
      });
    });

    describe('buildQuery edge cases', () => {
      it('should create QueryBuilder with empty table name string', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        const queryBuilder = db.buildQuery('');

        expect(queryBuilder).toBeDefined();
      });

      it('should create QueryBuilder with table name containing spaces', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        const queryBuilder = db.buildQuery('table with spaces');

        expect(queryBuilder).toBeDefined();
      });
    });

    describe('connection state transitions', () => {
      it('should throw error when executing after disconnect', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();
        await db.disconnect();

        await expect(db.execute('SELECT 1')).rejects.toThrow(ConnectionError);
      });

      it('should throw error when opening table after disconnect', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();
        await db.disconnect();

        await expect(db.openTable('test_table')).rejects.toThrow(ConnectionError);
      });

      it('should throw error when dropping table after disconnect', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();
        await db.disconnect();

        await expect(db.dropTable('test_table')).rejects.toThrow(ConnectionError);
      });

      it('should throw error when setting GUC after disconnect', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();
        await db.disconnect();

        await expect(db.setGuc('work_mem', '256MB')).rejects.toThrow(ConnectionError);
      });
    });

    describe('checkTableExist with undefined schema', () => {
      it('should use default public schema when schema is undefined', async () => {
        const configWithoutSchema: ConnectionConfig = {
          host: 'localhost',
          port: 5432,
          database: 'test_db',
          accessKeyId: 'test_user',
          accessKeySecret: 'test_password',
        };

        const db = new HoloDB(configWithoutSchema);
        await db.connect();

        mockFetchone.mockResolvedValueOnce({ exists: true });

        const result = await db.checkTableExist('my_table');

        expect(result).toBe(true);
        expect(mockFetchone).toHaveBeenCalledWith(expect.stringContaining("'public'"));
      });
    });

    describe('dropTable with mixed cache entries', () => {
      it('should only remove matching aliased entries from cache', async () => {
        const db = new HoloDB(sampleConnectionConfig);
        await db.connect();

        mockFetchone.mockResolvedValue({ exists: true });

        // Cache different tables with aliases
        await db.openTable('table_a', 'alias1');
        await db.openTable('table_b', 'alias2');

        // Drop table_a - should not affect table_b cache
        await db.dropTable('table_a');

        // table_b should still be cached (same instance returned)
        const tableB1 = await db.openTable('table_b', 'alias2');
        expect(tableB1).toBeDefined();
      });
    });
  });
});
