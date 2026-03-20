/**
 * Exception classes for Holo Search SDK.
 *
 * Defines custom exceptions used throughout the SDK.
 */

import type { ConnectionConfig } from './types';

/**
 * Additional error details type.
 */
export type ErrorDetails = Record<string, unknown>;

/**
 * Base exception class for all Holo Search SDK errors.
 */
export class HoloSearchError extends Error {
  /** Error code for identifying error type */
  public readonly errorCode?: string;
  /** Additional error details */
  public readonly details: ErrorDetails;

  /**
   * Initialize the exception.
   *
   * @param message - Error message
   * @param errorCode - Optional error code
   * @param details - Optional additional error details
   */
  constructor(message: string, errorCode?: string, details?: ErrorDetails) {
    super(message);
    this.name = 'HoloSearchError';
    this.errorCode = errorCode;
    this.details = details ?? {};

    // Ensure proper prototype chain for instanceof checks
    Object.setPrototypeOf(this, new.target.prototype);
  }

  /**
   * Returns a string representation of the error.
   */
  override toString(): string {
    if (this.errorCode) {
      return `[${this.errorCode}] ${this.message}`;
    }
    return this.message;
  }
}

/**
 * Raised when there are issues with database connections.
 */
export class ConnectionError extends HoloSearchError {
  /** Connection configuration that caused the error */
  public readonly config?: ConnectionConfig;

  /**
   * Initialize the connection error.
   *
   * @param message - Error message
   * @param config - Optional connection configuration
   * @param details - Optional additional error details
   */
  constructor(message: string, config?: ConnectionConfig, details?: ErrorDetails) {
    super(message, 'CONNECTION_ERROR', details);
    this.name = 'ConnectionError';
    this.config = config;

    // Ensure proper prototype chain for instanceof checks
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Raised when there are issues with query execution.
 */
export class QueryError extends HoloSearchError {
  /** The query that caused the error */
  public readonly query?: string;

  /**
   * Initialize the query error.
   *
   * @param message - Error message
   * @param query - Optional query string that caused the error
   * @param details - Optional additional error details
   */
  constructor(message: string, query?: string, details?: ErrorDetails) {
    super(message, 'QUERY_ERROR', details);
    this.name = 'QueryError';
    this.query = query;

    // Ensure proper prototype chain for instanceof checks
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Raised when there are issues when generating SQL.
 */
export class SqlError extends HoloSearchError {
  /** The SQL statement that caused the error */
  public readonly sql?: string;

  /**
   * Initialize the SQL error.
   *
   * @param message - Error message
   * @param sql - Optional SQL statement that caused the error
   * @param details - Optional additional error details
   */
  constructor(message: string, sql?: string, details?: ErrorDetails) {
    super(message, 'SQL_ERROR', details);
    this.name = 'SqlError';
    this.sql = sql;

    // Ensure proper prototype chain for instanceof checks
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Raised when there are issues with table operations.
 */
export class TableError extends HoloSearchError {
  /** The table name that caused the error */
  public readonly tableName?: string;

  /**
   * Initialize the table error.
   *
   * @param message - Error message
   * @param tableName - Optional table name that caused the error
   * @param details - Optional additional error details
   */
  constructor(message: string, tableName?: string, details?: ErrorDetails) {
    super(message, 'TABLE_ERROR', details);
    this.name = 'TableError';
    this.tableName = tableName;

    // Ensure proper prototype chain for instanceof checks
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
