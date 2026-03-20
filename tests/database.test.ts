/**
 * Tests for HoloDB class in Holo Search SDK.
 *
 * This module contains comprehensive tests for the HoloDB database class.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { HoloDB } from '../src/backend/database';
import { ConnectionError, QueryError, TableError } from '../src/exceptions';
import type { ConnectionConfig } from '../src/types';

// Mock functions for connection
const mockExecute = vi.fn().mockResolvedValue(undefined);
const mockFetchone = vi.fn().mockResolvedValue({ exists: true });
const mockFetchall = vi.fn().mockResolvedValue([{ id: 1 }]);
const mockClose = vi.fn().mockResolvedValue(undefined);
const mockGetResultColumns = vi.fn().mockReturnValue(['id']);

const mockConnect = vi.fn().mockImplementation(function(this: any) {
  this.execute = mockExecute;
  this.fetchone = mockFetchone;
  this.fetchall = mockFetchall;
  this.close = mockClose;
  this.getResultColumns = mockGetResultColumns;
  return Promise.resolve(this);
});

// Mock the connection module
vi.mock('../src/backend/connection', () => ({
  HoloConnect: vi.fn().mockImplementation(() => ({
    connect: mockConnect,
    execute: mockExecute,
    fetchone: mockFetchone,
    fetchall: mockFetchall,
    close: mockClose,
    getResultColumns: mockGetResultColumns,
  })),
}));

// Mock the table module
vi.mock('../src/backend/table', () => ({
  HoloTable: vi.fn().mockImplementation((connection, tableName, tableAlias) => ({
    tableName,
    tableAlias,
    connection,
  })),
}));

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
      await expect(db.checkTableExist('test_table')).rejects.toThrow('Database not connected');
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
      await expect(db.openTable('test_table')).rejects.toThrow('Database not connected');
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
      await expect(db.dropTable('test_table')).rejects.toThrow('Database not connected');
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
      await expect(db.setGuc('work_mem', '256MB')).rejects.toThrow('Database not connected');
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
      await expect(db.showGuc('work_mem')).rejects.toThrow('Database not connected');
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
      expect(() => db.buildQuery('test_table')).toThrow('Database not connected');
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
});
