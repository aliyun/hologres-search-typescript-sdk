/**
 * Tests for exception classes in Holo Search SDK.
 *
 * This module contains tests for custom exception handling and error reporting.
 */

import { describe, it, expect } from 'vitest';
import {
  HoloSearchError,
  ConnectionError,
  QueryError,
  SqlError,
  TableError,
} from '../src/exceptions';
import type { ConnectionConfig } from '../src/types';

describe('HoloSearchError', () => {
  describe('Basic error creation', () => {
    it('should create a basic error', () => {
      const message = 'Something went wrong';
      const error = new HoloSearchError(message);

      expect(error.message).toBe(message);
      expect(error.errorCode).toBeUndefined();
      expect(error.details).toEqual({});
      expect(error.name).toBe('HoloSearchError');
    });

    it('should create error with error code', () => {
      const message = 'Database connection failed';
      const errorCode = 'DB_CONN_001';
      const error = new HoloSearchError(message, errorCode);

      expect(error.message).toBe(message);
      expect(error.errorCode).toBe(errorCode);
      expect(error.details).toEqual({});
    });

    it('should create error with details', () => {
      const message = 'Query execution failed';
      const details = { query: 'SELECT * FROM users', timeout: 30 };
      const error = new HoloSearchError(message, undefined, details);

      expect(error.message).toBe(message);
      expect(error.errorCode).toBeUndefined();
      expect(error.details).toEqual(details);
    });

    it('should create error with all parameters', () => {
      const message = 'Complex error occurred';
      const errorCode = 'COMPLEX_001';
      const details = { component: 'client', operation: 'connect' };
      const error = new HoloSearchError(message, errorCode, details);

      expect(error.message).toBe(message);
      expect(error.errorCode).toBe(errorCode);
      expect(error.details).toEqual(details);
    });
  });

  describe('Inheritance', () => {
    it('should be an instance of Error', () => {
      const error = new HoloSearchError('Test error');
      expect(error instanceof Error).toBe(true);
      expect(error instanceof HoloSearchError).toBe(true);
    });
  });

  describe('toString method', () => {
    it('should return message without error code', () => {
      const message = 'Simple error';
      const error = new HoloSearchError(message);

      expect(error.toString()).toBe(message);
    });

    it('should return formatted string with error code', () => {
      const message = 'Error with code';
      const errorCode = 'ERR_001';
      const error = new HoloSearchError(message, errorCode);

      expect(error.toString()).toBe(`[${errorCode}] ${message}`);
    });
  });

  describe('Details default behavior', () => {
    it('should default to empty object when details is undefined', () => {
      const error = new HoloSearchError('Test', undefined, undefined);
      expect(error.details).toEqual({});
    });
  });
});

describe('ConnectionError', () => {
  it('should create a connection error', () => {
    const message = 'Failed to connect to database';
    const error = new ConnectionError(message);

    expect(error.message).toBe(message);
    expect(error.errorCode).toBe('CONNECTION_ERROR');
    expect(error.name).toBe('ConnectionError');
    expect(error.config).toBeUndefined();
  });

  it('should create connection error with config', () => {
    const message = 'Connection timeout';
    const config: ConnectionConfig = {
      host: 'localhost',
      port: 5432,
      database: 'test_db',
      accessKeyId: 'test_key',
      accessKeySecret: 'test_secret',
    };
    const error = new ConnectionError(message, config);

    expect(error.message).toBe(message);
    expect(error.errorCode).toBe('CONNECTION_ERROR');
    expect(error.config).toEqual(config);
  });

  it('should be an instance of HoloSearchError', () => {
    const error = new ConnectionError('Test error');
    expect(error instanceof HoloSearchError).toBe(true);
    expect(error instanceof ConnectionError).toBe(true);
  });

  it('should format toString correctly', () => {
    const message = 'Connection failed';
    const error = new ConnectionError(message);

    expect(error.toString()).toBe(`[CONNECTION_ERROR] ${message}`);
  });
});

describe('QueryError', () => {
  it('should create a query error', () => {
    const message = 'Invalid query syntax';
    const error = new QueryError(message);

    expect(error.message).toBe(message);
    expect(error.errorCode).toBe('QUERY_ERROR');
    expect(error.name).toBe('QueryError');
    expect(error.query).toBeUndefined();
  });

  it('should create query error with query', () => {
    const message = 'Query execution failed';
    const query = 'SELECT * FROM non_existent_table';
    const error = new QueryError(message, query);

    expect(error.message).toBe(message);
    expect(error.errorCode).toBe('QUERY_ERROR');
    expect(error.query).toBe(query);
  });

  it('should be an instance of HoloSearchError', () => {
    const error = new QueryError('Test error');
    expect(error instanceof HoloSearchError).toBe(true);
    expect(error instanceof QueryError).toBe(true);
  });

  it('should format toString correctly', () => {
    const message = 'Query failed';
    const error = new QueryError(message);

    expect(error.toString()).toBe(`[QUERY_ERROR] ${message}`);
  });
});

describe('SqlError', () => {
  it('should create a SQL error', () => {
    const message = 'SQL generation failed';
    const error = new SqlError(message);

    expect(error.message).toBe(message);
    expect(error.errorCode).toBe('SQL_ERROR');
    expect(error.name).toBe('SqlError');
    expect(error.sql).toBeUndefined();
  });

  it('should create SQL error with sql statement', () => {
    const message = 'Invalid SQL syntax';
    const sql = 'SELCT * FROM users'; // Intentional typo
    const error = new SqlError(message, sql);

    expect(error.message).toBe(message);
    expect(error.errorCode).toBe('SQL_ERROR');
    expect(error.sql).toBe(sql);
  });

  it('should be an instance of HoloSearchError', () => {
    const error = new SqlError('Test error');
    expect(error instanceof HoloSearchError).toBe(true);
    expect(error instanceof SqlError).toBe(true);
  });

  it('should format toString correctly', () => {
    const message = 'SQL failed';
    const error = new SqlError(message);

    expect(error.toString()).toBe(`[SQL_ERROR] ${message}`);
  });
});

describe('TableError', () => {
  it('should create a table error', () => {
    const message = 'Table operation failed';
    const error = new TableError(message);

    expect(error.message).toBe(message);
    expect(error.errorCode).toBe('TABLE_ERROR');
    expect(error.name).toBe('TableError');
    expect(error.tableName).toBeUndefined();
  });

  it('should create table error with table name', () => {
    const message = 'Table not found';
    const tableName = 'users';
    const error = new TableError(message, tableName);

    expect(error.message).toBe(message);
    expect(error.errorCode).toBe('TABLE_ERROR');
    expect(error.tableName).toBe(tableName);
  });

  it('should be an instance of HoloSearchError', () => {
    const error = new TableError('Test error');
    expect(error instanceof HoloSearchError).toBe(true);
    expect(error instanceof TableError).toBe(true);
  });

  it('should format toString correctly', () => {
    const message = 'Table failed';
    const error = new TableError(message);

    expect(error.toString()).toBe(`[TABLE_ERROR] ${message}`);
  });
});

describe('Exception Integration', () => {
  it('should handle all exception types with correct error codes', () => {
    const connectionError = new ConnectionError('test');
    const queryError = new QueryError('test');
    const sqlError = new SqlError('test');
    const tableError = new TableError('test');

    expect(connectionError.errorCode).toBe('CONNECTION_ERROR');
    expect(queryError.errorCode).toBe('QUERY_ERROR');
    expect(sqlError.errorCode).toBe('SQL_ERROR');
    expect(tableError.errorCode).toBe('TABLE_ERROR');
  });

  it('should format consistently across all exception types', () => {
    const exceptions = [
      new ConnectionError('Connection failed'),
      new QueryError('Query failed'),
      new SqlError('SQL failed'),
      new TableError('Table failed'),
    ];

    for (const exc of exceptions) {
      const strRepr = exc.toString();
      expect(strRepr.startsWith('[')).toBe(true);
      expect(strRepr.includes('] ')).toBe(true);
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      expect(strRepr.includes(exc.errorCode!)).toBe(true);
      expect(strRepr.includes(exc.message)).toBe(true);
    }
  });

  it('should catch specific exceptions as base HoloSearchError', () => {
    const exceptionsToTest = [
      new ConnectionError('Connection error'),
      new QueryError('Query error'),
      new SqlError('SQL error'),
      new TableError('Table error'),
    ];

    for (const exc of exceptionsToTest) {
      expect(exc instanceof HoloSearchError).toBe(true);
    }
  });

  it('should handle complex details dictionary', () => {
    const details = {
      host: 'localhost',
      port: 5432,
      timeout: 30,
      retry_count: 3,
      last_error: 'Connection refused',
      metadata: { client_version: '1.0.0', protocol: 'postgresql' },
    };

    const error = new HoloSearchError('Complex error', 'COMPLEX', details);

    expect(error.details).toEqual(details);
    expect(error.details['host']).toBe('localhost');
    expect((error.details['metadata'] as Record<string, string>)['client_version']).toBe('1.0.0');
  });

  it('should throw and catch exceptions correctly', () => {
    expect(() => {
      throw new ConnectionError('Connection test');
    }).toThrow(ConnectionError);

    expect(() => {
      throw new QueryError('Query test');
    }).toThrow(QueryError);

    expect(() => {
      throw new SqlError('SQL test');
    }).toThrow(SqlError);

    expect(() => {
      throw new TableError('Table test');
    }).toThrow(TableError);
  });
});
