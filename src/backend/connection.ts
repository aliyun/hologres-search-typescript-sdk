/**
 * Hologres backend implementation for Holo Search SDK.
 *
 * Provides connection backend implementations using pg library.
 */

import { Pool, PoolClient } from 'pg';

import type { ConnectionConfig } from '../types';
import { ConnectionError, QueryError } from '../exceptions';

// SDK version from package.json
const SDK_VERSION = '0.4.1';

/** Default schema for PostgreSQL/Hologres */
const DEFAULT_SCHEMA = 'public';

/** Get error message from unknown error */
function getErrorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * Connection class that wraps pg.Pool with additional functionality.
 * Provides a similar interface to psycopg.connect for Hologres database operations.
 */
export class HoloConnect {
  private _pool: Pool | null = null;
  private _config: ConnectionConfig;
  private _resColumns: string[] | null = null;

  /**
   * Initialize HoloConnect.
   *
   * @param config - ConnectionConfig object with connection parameters
   */
  constructor(config: ConnectionConfig) {
    this._config = config;
  }

  /**
   * Get connection configuration.
   */
  getConfig(): ConnectionConfig {
    return this._config;
  }

  /**
   * Get the schema to use for queries.
   */
  private _getSchema(): string {
    return this._config.schema ?? DEFAULT_SCHEMA;
  }

  /**
   * Ensure the pool is connected.
   * @throws ConnectionError if not connected
   */
  private _ensurePool(): Pool {
    if (!this._pool) {
      throw new ConnectionError('Connection not established. Call connect() first.');
    }
    return this._pool;
  }

  /**
   * Execute a query with transaction handling.
   * This is the core method that handles all query execution.
   *
   * @param client - Pool client to use
   * @param query - SQL query to execute
   * @param params - Variables to bind to the query
   * @param useTransaction - Whether to use transaction
   * @returns Query result
   */
  private async _executeQuery(
    client: PoolClient,
    query: string,
    params?: unknown[],
    useTransaction?: boolean,
  ): Promise<{ rows: Record<string, unknown>[]; fields: { name: string }[] }> {
    // Set search_path for this client
    await client.query(`SET search_path TO ${this._getSchema()}`);

    const autocommit = this._config.autocommit ?? false;
    const shouldUseTransaction = useTransaction ?? !autocommit;

    if (shouldUseTransaction) {
      await client.query('BEGIN');
    }

    try {
      const result = await client.query(query, params);

      if (shouldUseTransaction) {
        await client.query('COMMIT');
      }

      return result;
    } catch (e) {
      if (shouldUseTransaction) {
        await client.query('ROLLBACK');
      }
      throw e;
    }
  }

  /**
   * Update result columns from query fields.
   */
  private _updateResColumns(fields: { name: string }[] | undefined): void {
    if (fields && fields.length > 0) {
      this._resColumns = fields.map((field) => field.name);
    } else {
      this._resColumns = null;
    }
  }

  /**
   * Establish connection to Hologres database.
   *
   * @returns This instance for chaining
   */
  async connect(): Promise<HoloConnect> {
    try {
      this._pool = new Pool({
        host: this._config.host,
        port: this._config.port,
        database: this._config.database,
        user: this._config.accessKeyId,
        password: this._config.accessKeySecret,
        application_name: `holo_search_sdk_${SDK_VERSION}`,
      });

      // Test the connection and set search_path if schema is specified
      const client = await this._pool.connect();
      try {
        await client.query(`SET search_path TO ${this._getSchema()}`);
      } finally {
        client.release();
      }

      return this;
    } catch (e) {
      throw new ConnectionError(
        `Failed to connect to Hologres database: ${getErrorMessage(e)}`,
        this._config,
      );
    }
  }

  /**
   * Close connection to Hologres database.
   */
  async close(): Promise<void> {
    if (this._pool) {
      await this._pool.end();
      this._pool = null;
    }
  }

  /**
   * Execute a query without returning rows.
   *
   * @param query - SQL query to execute
   * @param params - Variables to bind to the query
   * @param useTransaction - Whether to execute query in a transaction
   */
  async execute(query: string, params?: unknown[], useTransaction?: boolean): Promise<void> {
    const pool = this._ensurePool();
    const client = await pool.connect();

    try {
      const result = await this._executeQuery(client, query, params, useTransaction);
      this._updateResColumns(result.fields);
    } catch (e) {
      throw new QueryError(`Error executing SQL query: ${getErrorMessage(e)}`, query);
    } finally {
      client.release();
    }
  }

  /**
   * Execute a query and fetch one row.
   *
   * @param query - SQL query to execute
   * @param params - Variables to bind to the query
   * @returns Single row as object or null
   */
  async fetchone(query: string, params?: unknown[]): Promise<Record<string, unknown> | null> {
    const pool = this._ensurePool();
    const client = await pool.connect();

    try {
      const result = await this._executeQuery(client, query, params);
      this._updateResColumns(result.fields);
      return result.rows.length > 0 ? (result.rows[0] as Record<string, unknown>) : null;
    } catch (e) {
      throw new QueryError(`Error executing SQL query: ${getErrorMessage(e)}`, query);
    } finally {
      client.release();
    }
  }

  /**
   * Execute a query and fetch all rows.
   *
   * @param query - SQL query to execute
   * @param params - Variables to bind to the query
   * @returns List of all rows as objects
   */
  async fetchall(query: string, params?: unknown[]): Promise<Record<string, unknown>[]> {
    const pool = this._ensurePool();
    const client = await pool.connect();

    try {
      const result = await this._executeQuery(client, query, params);
      this._updateResColumns(result.fields);
      return result.rows as Record<string, unknown>[];
    } catch (e) {
      throw new QueryError(`Error executing SQL query: ${getErrorMessage(e)}`, query);
    } finally {
      client.release();
    }
  }

  /**
   * Execute a query and fetch multiple rows.
   *
   * @param query - SQL query to execute
   * @param params - Variables to bind to the query
   * @param size - Number of rows to fetch (0 or undefined means all rows)
   * @returns List of rows as objects
   */
  async fetchmany(
    query: string,
    params?: unknown[],
    size?: number,
  ): Promise<Record<string, unknown>[]> {
    const pool = this._ensurePool();
    const client = await pool.connect();

    try {
      const result = await this._executeQuery(client, query, params);
      this._updateResColumns(result.fields);

      // If size is specified and greater than 0, limit the results
      if (size && size > 0) {
        return result.rows.slice(0, size) as Record<string, unknown>[];
      }

      return result.rows as Record<string, unknown>[];
    } catch (e) {
      throw new QueryError(`Error executing SQL query: ${getErrorMessage(e)}`, query);
    } finally {
      client.release();
    }
  }

  /**
   * Get the result columns from the last query.
   *
   * @returns Array of column names or null if no query has been executed
   */
  getResultColumns(): string[] | null {
    return this._resColumns;
  }
}
