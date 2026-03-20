/**
 * Hologres backend implementation for Holo Search SDK.
 *
 * Provides connection backend implementations using pg library.
 */

import { Pool } from 'pg';

import type { ConnectionConfig } from '../types';
import { ConnectionError, QueryError } from '../exceptions';

// SDK version from package.json
const SDK_VERSION = '0.4.1';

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
        const schema = this._config.schema ?? 'public';
        await client.query(`SET search_path TO ${schema}`);
      } finally {
        client.release();
      }

      return this;
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : String(e);
      throw new ConnectionError(
        `Failed to connect to Hologres database: ${errorMessage}`,
        this._config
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
  async execute(
    query: string,
    params?: unknown[],
    useTransaction?: boolean
  ): Promise<void> {
    if (!this._pool) {
      throw new ConnectionError('Connection not established. Call connect() first.');
    }

    const client = await this._pool.connect();
    const autocommit = this._config.autocommit ?? false;

    // Determine if we should use transaction
    const shouldUseTransaction = useTransaction ?? !autocommit;

    try {
      // Set search_path for this client
      const schema = this._config.schema ?? 'public';
      await client.query(`SET search_path TO ${schema}`);

      if (shouldUseTransaction) {
        await client.query('BEGIN');
      }

      try {
        const result = await client.query(query, params);

        // Save column names from result fields
        if (result.fields && result.fields.length > 0) {
          this._resColumns = result.fields.map((field) => field.name);
        } else {
          this._resColumns = null;
        }

        if (shouldUseTransaction) {
          await client.query('COMMIT');
        }
      } catch (e) {
        if (shouldUseTransaction) {
          await client.query('ROLLBACK');
        }
        throw e;
      }
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : String(e);
      throw new QueryError(`Error executing SQL query: ${errorMessage}`, query);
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
  async fetchone(
    query: string,
    params?: unknown[]
  ): Promise<Record<string, unknown> | null> {
    if (!this._pool) {
      throw new ConnectionError('Connection not established. Call connect() first.');
    }

    const client = await this._pool.connect();
    const autocommit = this._config.autocommit ?? false;

    try {
      // Set search_path for this client
      const schema = this._config.schema ?? 'public';
      await client.query(`SET search_path TO ${schema}`);

      if (!autocommit) {
        await client.query('BEGIN');
      }

      try {
        const result = await client.query(query, params);

        // Save column names from result fields
        if (result.fields && result.fields.length > 0) {
          this._resColumns = result.fields.map((field) => field.name);
        } else {
          this._resColumns = null;
        }

        if (!autocommit) {
          await client.query('COMMIT');
        }

        return result.rows.length > 0 ? (result.rows[0] as Record<string, unknown>) : null;
      } catch (e) {
        if (!autocommit) {
          await client.query('ROLLBACK');
        }
        throw e;
      }
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : String(e);
      throw new QueryError(`Error executing SQL query: ${errorMessage}`, query);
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
  async fetchall(
    query: string,
    params?: unknown[]
  ): Promise<Record<string, unknown>[]> {
    if (!this._pool) {
      throw new ConnectionError('Connection not established. Call connect() first.');
    }

    const client = await this._pool.connect();
    const autocommit = this._config.autocommit ?? false;

    try {
      // Set search_path for this client
      const schema = this._config.schema ?? 'public';
      await client.query(`SET search_path TO ${schema}`);

      if (!autocommit) {
        await client.query('BEGIN');
      }

      try {
        const result = await client.query(query, params);

        // Save column names from result fields
        if (result.fields && result.fields.length > 0) {
          this._resColumns = result.fields.map((field) => field.name);
        } else {
          this._resColumns = null;
        }

        if (!autocommit) {
          await client.query('COMMIT');
        }

        return result.rows as Record<string, unknown>[];
      } catch (e) {
        if (!autocommit) {
          await client.query('ROLLBACK');
        }
        throw e;
      }
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : String(e);
      throw new QueryError(`Error executing SQL query: ${errorMessage}`, query);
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
    size?: number
  ): Promise<Record<string, unknown>[]> {
    if (!this._pool) {
      throw new ConnectionError('Connection not established. Call connect() first.');
    }

    const client = await this._pool.connect();
    const autocommit = this._config.autocommit ?? false;

    try {
      // Set search_path for this client
      const schema = this._config.schema ?? 'public';
      await client.query(`SET search_path TO ${schema}`);

      if (!autocommit) {
        await client.query('BEGIN');
      }

      try {
        const result = await client.query(query, params);

        // Save column names from result fields
        if (result.fields && result.fields.length > 0) {
          this._resColumns = result.fields.map((field) => field.name);
        } else {
          this._resColumns = null;
        }

        if (!autocommit) {
          await client.query('COMMIT');
        }

        // If size is specified and greater than 0, limit the results
        if (size && size > 0) {
          return result.rows.slice(0, size) as Record<string, unknown>[];
        }

        return result.rows as Record<string, unknown>[];
      } catch (e) {
        if (!autocommit) {
          await client.query('ROLLBACK');
        }
        throw e;
      }
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : String(e);
      throw new QueryError(`Error executing SQL query: ${errorMessage}`, query);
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
