/**
 * Hologres backend implementation for Holo Search SDK.
 *
 * Provides database backend implementations and factory functions.
 */

import type { ConnectionConfig } from '../types';
import { ConnectionError, QueryError, TableError } from '../exceptions';
import { HoloConnect } from './connection';
import { QueryBuilder } from './query';
import { quoteIdentifier, quoteLiteral } from './utils/sql-utils';

// Forward declaration for HoloTable to avoid circular dependency
// HoloTable will be imported dynamically in openTable method
type HoloTable = import('./table').HoloTable;

/**
 * Hologres backend implementation.
 *
 * Provides database backend implementations and factory functions.
 */
export class HoloDB {
  private _connection: HoloConnect | null = null;
  private _config: ConnectionConfig;
  private _connected: boolean = false;
  private _name: string;
  private _tableCache: Map<string, HoloTable> = new Map();

  /**
   * Initialize the Hologres database backend.
   *
   * @param config - ConnectionConfig object with connection parameters
   */
  constructor(config: ConnectionConfig) {
    this._config = config;
    this._name = config.database;
  }

  /**
   * Ensure the database is connected and return the connection.
   * @throws ConnectionError if not connected
   */
  private _ensureConnected(): HoloConnect {
    if (!this._connected || !this._connection) {
      throw new ConnectionError('Database is not connected. Call connect() first.');
    }
    return this._connection;
  }

  /**
   * Get connection configuration.
   */
  getConfig(): ConnectionConfig {
    return this._config;
  }

  /**
   * Get database name.
   */
  getName(): string {
    return this._name;
  }

  /**
   * Check if database is connected.
   */
  isConnected(): boolean {
    return this._connected;
  }

  /**
   * Get the underlying connection.
   * @throws ConnectionError if not connected
   */
  getConnection(): HoloConnect {
    return this._ensureConnected();
  }

  /**
   * Establish connection to Hologres database.
   */
  async connect(): Promise<void> {
    this._connection = await new HoloConnect(this._config).connect();
    this._connected = true;
  }

  /**
   * Close connection to Hologres database.
   */
  async disconnect(): Promise<void> {
    if (this._connection) {
      await this._connection.close();
      this._connection = null;
    }
    this._connected = false;
    // Clear table cache on disconnect
    this._tableCache.clear();
  }

  /**
   * Execute a SQL query.
   *
   * @param sql - SQL query to execute
   * @param fetchResult - Whether to fetch the result of the query. Defaults to false.
   * @param useTransaction - Whether to execute query in a transaction. If undefined, use the connection's autocommit mode.
   * @returns Query results if fetchResult is true, otherwise void
   */
  async execute(
    sql: string,
    fetchResult: boolean = false,
    useTransaction?: boolean,
  ): Promise<Record<string, unknown>[] | void> {
    const conn = this._ensureConnected();
    if (fetchResult) {
      return conn.fetchall(sql);
    } else {
      return conn.execute(sql, undefined, useTransaction);
    }
  }

  /**
   * Check if the table exists.
   *
   * @param tableName - Name of the table
   * @returns True if table exists, false otherwise
   */
  async checkTableExist(tableName: string): Promise<boolean> {
    const conn = this._ensureConnected();
    const schema = this._config.schema ?? 'public';
    const sql = `
      SELECT EXISTS(
        SELECT 1
        FROM pg_tables
        WHERE schemaname = ${quoteLiteral(schema)}
        AND tablename = ${quoteLiteral(tableName)}
      );
    `;

    const res = await conn.fetchone(sql);
    if (!res) {
      throw new QueryError('Error executing SQL query');
    }

    const exists = res['exists'];
    if (exists === true) {
      return true;
    } else if (exists === false) {
      return false;
    } else {
      throw new QueryError('Unexpected result from query');
    }
  }

  /**
   * Open an existing table in Hologres database.
   *
   * @param tableName - Table name
   * @param tableAlias - Alias for the table. Defaults to undefined.
   * @returns HoloTable instance
   * @throws TableError if table does not exist
   */
  async openTable(tableName: string, tableAlias?: string): Promise<HoloTable> {
    // Generate cache key
    const cacheKey = tableAlias ? `${tableName}:${tableAlias}` : tableName;

    // Check cache first
    const cachedTable = this._tableCache.get(cacheKey);
    if (cachedTable) {
      return cachedTable;
    }

    // Check if table exists
    const isExist = await this.checkTableExist(tableName);
    if (!isExist) {
      throw new TableError(`Table ${tableName} does not exist`, tableName);
    }

    // Dynamic import to avoid circular dependency
    const { HoloTable } = await import('./table');
    const table = new HoloTable(this._ensureConnected(), tableName, tableAlias);

    // Cache the table instance
    this._tableCache.set(cacheKey, table);

    return table;
  }

  /**
   * Drop a table if it exists.
   *
   * @param tableName - Table name
   */
  async dropTable(tableName: string): Promise<void> {
    const conn = this._ensureConnected();
    const sql = `DROP TABLE IF EXISTS ${quoteIdentifier(tableName)};`;
    await conn.execute(sql);

    // Remove from cache if exists
    this._tableCache.delete(tableName);
    // Also remove any aliased versions
    for (const key of this._tableCache.keys()) {
      if (key.startsWith(`${tableName}:`)) {
        this._tableCache.delete(key);
      }
    }
  }

  /**
   * Internal method to execute GUC SQL.
   */
  private async _executeGucSql(guc: string, value: string, dbLevel: boolean): Promise<void> {
    const conn = this._ensureConnected();
    let sql: string;
    if (dbLevel) {
      sql = `ALTER DATABASE ${quoteIdentifier(this._name)} SET ${guc} = ${value};`;
    } else {
      sql = `SET ${guc} = ${value};`;
    }
    await conn.execute(sql);
  }

  /**
   * Set GUC (Global User Configuration) for the database.
   *
   * @param guc - GUC name
   * @param value - GUC value
   * @param dbLevel - Whether to set the GUC at the database level. Defaults to false.
   */
  async setGuc(guc: string, value: string, dbLevel: boolean = false): Promise<void> {
    await this._executeGucSql(guc, quoteLiteral(value), dbLevel);
  }

  /**
   * Set GUC (Global User Configuration) "on" for the database.
   *
   * @param guc - GUC name
   * @param dbLevel - Whether to set the GUC at the database level. Defaults to false.
   */
  async setGucOn(guc: string, dbLevel: boolean = false): Promise<void> {
    await this._executeGucSql(guc, 'on', dbLevel);
  }

  /**
   * Set GUC (Global User Configuration) "off" for the database.
   *
   * @param guc - GUC name
   * @param dbLevel - Whether to set the GUC at the database level. Defaults to false.
   */
  async setGucOff(guc: string, dbLevel: boolean = false): Promise<void> {
    await this._executeGucSql(guc, 'off', dbLevel);
  }

  /**
   * Show GUC (Global User Configuration) for the database.
   *
   * @param guc - GUC name
   * @returns GUC value
   */
  async showGuc(guc: string): Promise<unknown> {
    const conn = this._ensureConnected();
    const sql = `SHOW ${guc};`;
    const res = await conn.fetchone(sql);
    if (res) {
      // The result column name is the GUC name
      return res[guc] ?? null;
    }
    return null;
  }

  /**
   * Build a query for the database.
   *
   * @param tableName - Table name. Defaults to undefined.
   * @param tableAlias - Alias for the table. Defaults to undefined.
   * @returns QueryBuilder instance
   */
  buildQuery(tableName?: string, tableAlias?: string): QueryBuilder {
    return new QueryBuilder(this._ensureConnected(), tableName, tableAlias);
  }
}
