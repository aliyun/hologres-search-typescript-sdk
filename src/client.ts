/**
 * Client module for Holo Search SDK.
 *
 * Provides the main client interface for connecting to and managing database connections.
 */

import type {
  BaseQuantizationType,
  ConnectionConfig,
  DistanceType,
  PreciseIOType,
  PreciseQuantizationType,
} from './types';
import { ConnectionError } from './exceptions';
import { HoloDB } from './backend/database';
import { QueryBuilder } from './backend/query';
import type { HoloTable, VectorIndexConfig } from './backend/table';

/**
 * Main client class for Holo Search SDK.
 *
 * Provides methods to connect to databases, manage collections,
 * and perform database-level operations.
 *
 * @example
 * // Using factory function
 * const client = await connect({
 *   host: 'localhost',
 *   port: 5432,
 *   database: 'mydb',
 *   accessKeyId: 'xxx',
 *   accessKeySecret: 'xxx',
 * });
 *
 * // Using await using (auto-cleanup)
 * await using client = await connect(config);
 *
 * // Manual management
 * const client = new Client(config);
 * await client.connect();
 * // ... use client ...
 * await client.disconnect();
 */
export class Client {
  private _config: ConnectionConfig;
  private _backend: HoloDB | null = null;
  private _openedTables: Map<string, HoloTable> = new Map();

  /**
   * Initialize the client with connection configuration.
   *
   * @param config - Connection configuration object
   */
  constructor(config: ConnectionConfig) {
    this._config = config;
  }

  /**
   * Establish connection to the database.
   *
   * @returns This client instance for chaining
   * @throws ConnectionError if connection fails
   */
  async connect(): Promise<Client> {
    try {
      this._backend = new HoloDB(this._config);
      await this._backend.connect();
      return this;
    } catch (e) {
      throw new ConnectionError(`Failed to connect to database: ${String(e)}`);
    }
  }

  /**
   * Close the database connection.
   */
  async disconnect(): Promise<void> {
    if (this._backend) {
      await this._backend.disconnect();
      this._backend = null;
      this._openedTables.clear();
    }
  }

  /**
   * Support for "await using" syntax (ES2022+).
   * Automatically disconnects when the client goes out of scope.
   */
  async [Symbol.asyncDispose](): Promise<void> {
    await this.disconnect();
  }

  /**
   * Execute a SQL query.
   *
   * @param sql - SQL query to execute
   * @param fetchResult - Whether to fetch the result of the query. Default: false
   * @param useTransaction - Whether to execute query in a transaction. If undefined, use the connection's autocommit mode.
   * @returns Query results if fetchResult is true, otherwise void
   * @throws ConnectionError if client is not connected
   */
  async execute(
    sql: string,
    fetchResult: boolean = false,
    useTransaction?: boolean,
  ): Promise<Record<string, unknown>[] | void> {
    if (!this._backend) {
      throw new ConnectionError('Client not connected. Call connect() first.');
    }
    return this._backend.execute(sql, fetchResult, useTransaction);
  }

  /**
   * Check if the table exists.
   *
   * @param tableName - Name of the table
   * @returns True if table exists, false otherwise
   * @throws ConnectionError if client is not connected
   */
  async checkTableExist(tableName: string): Promise<boolean> {
    if (!this._backend) {
      throw new ConnectionError('Client not connected. Call connect() first.');
    }
    return this._backend.checkTableExist(tableName);
  }

  /**
   * Open an existing table in Hologres database.
   *
   * @param tableName - Table name
   * @param tableAlias - Alias for the table (optional)
   * @returns HoloTable instance
   * @throws ConnectionError if client is not connected
   */
  async openTable(tableName: string, tableAlias?: string): Promise<HoloTable> {
    if (!this._backend) {
      throw new ConnectionError('Client not connected. Call connect() first.');
    }
    const table = await this._backend.openTable(tableName, tableAlias);
    this._openedTables.set(tableName, table);
    return table;
  }

  /**
   * Drop a table if it exists.
   *
   * @param tableName - Table name
   * @throws ConnectionError if client is not connected
   */
  async dropTable(tableName: string): Promise<void> {
    if (!this._backend) {
      throw new ConnectionError('Client not connected. Call connect() first.');
    }
    if (this._openedTables.has(tableName)) {
      this._openedTables.delete(tableName);
    }
    await this._backend.dropTable(tableName);
  }

  /**
   * Insert one record into the table.
   *
   * @param tableName - Table name
   * @param values - Values to insert
   * @param columnNames - Column names (optional)
   * @returns HoloTable instance
   */
  async insertOne(
    tableName: string,
    values: unknown[],
    columnNames?: string[],
  ): Promise<HoloTable> {
    const table = await this._findTable(tableName);
    return table.insertOne(values, columnNames);
  }

  /**
   * Insert multiple records into the table.
   *
   * @param tableName - Table name
   * @param values - List of value arrays to insert
   * @param columnNames - Column names (optional)
   * @returns HoloTable instance
   */
  async insertMulti(
    tableName: string,
    values: unknown[][],
    columnNames?: string[],
  ): Promise<HoloTable> {
    const table = await this._findTable(tableName);
    return table.insertMulti(values, columnNames);
  }

  /**
   * Set a vector index for a column.
   *
   * @param tableName - Table name
   * @param column - Column name
   * @param distanceMethod - Distance method ("Euclidean", "InnerProduct", "Cosine")
   * @param baseQuantizationType - Base quantization type
   * @param maxDegree - Max connections per vertex during construction. Default: 64
   * @param efConstruction - Search depth during construction. Default: 400
   * @param useReorder - Use HGraph high-precision index. Default: false
   * @param preciseQuantizationType - Precise quantization type. Default: "fp32"
   * @param preciseIoType - Precise IO type. Default: "block_memory_io"
   * @param maxTotalSizeToMergeMb - Max merge file size (MB). Default: 4096
   * @param buildThreadCount - Thread count for building. Default: 16
   * @returns HoloTable instance
   */
  async setVectorIndex(
    tableName: string,
    column: string,
    distanceMethod: DistanceType,
    baseQuantizationType: BaseQuantizationType,
    maxDegree: number = 64,
    efConstruction: number = 400,
    useReorder: boolean = false,
    preciseQuantizationType: PreciseQuantizationType = 'fp32',
    preciseIoType: PreciseIOType = 'block_memory_io',
    maxTotalSizeToMergeMb: number = 4096,
    buildThreadCount: number = 16,
  ): Promise<HoloTable> {
    const table = await this._findTable(tableName);
    return table.setVectorIndex(
      column,
      distanceMethod,
      baseQuantizationType,
      maxDegree,
      efConstruction,
      useReorder,
      preciseQuantizationType,
      preciseIoType,
      maxTotalSizeToMergeMb,
      buildThreadCount,
    );
  }

  /**
   * Set multiple vector indexes with different configurations.
   *
   * @param tableName - Table name
   * @param columnConfigs - Dictionary mapping column names to their index configurations.
   *                        Each config should contain 'distanceMethod' and 'baseQuantizationType'.
   * @returns HoloTable instance
   *
   * @example
   * await client.setVectorIndexes('my_table', {
   *   embedding: {
   *     distanceMethod: 'Cosine',
   *     baseQuantizationType: 'rabitq',
   *     maxDegree: 64,
   *     efConstruction: 400,
   *   }
   * });
   */
  async setVectorIndexes(
    tableName: string,
    columnConfigs: Record<string, VectorIndexConfig>,
  ): Promise<HoloTable> {
    const table = await this._findTable(tableName);
    return table.setVectorIndexes(columnConfigs);
  }

  /**
   * Delete all vector indexes.
   *
   * @param tableName - Table name
   * @returns HoloTable instance
   */
  async deleteVectorIndexes(tableName: string): Promise<HoloTable> {
    const table = await this._findTable(tableName);
    return table.deleteVectorIndexes();
  }

  /**
   * Set GUC (Global User Configuration) for the database.
   *
   * @param guc - GUC name
   * @param value - GUC value
   * @param dbLevel - Whether to set the GUC at the database level. Default: false
   * @throws ConnectionError if client is not connected
   */
  async setGuc(guc: string, value: string, dbLevel: boolean = false): Promise<void> {
    if (!this._backend) {
      throw new ConnectionError('Client not connected. Call connect() first.');
    }
    await this._backend.setGuc(guc, value, dbLevel);
  }

  /**
   * Set GUC (Global User Configuration) "on" for the database.
   *
   * @param guc - GUC name
   * @param dbLevel - Whether to set the GUC at the database level. Default: false
   * @throws ConnectionError if client is not connected
   */
  async setGucOn(guc: string, dbLevel: boolean = false): Promise<void> {
    if (!this._backend) {
      throw new ConnectionError('Client not connected. Call connect() first.');
    }
    await this._backend.setGucOn(guc, dbLevel);
  }

  /**
   * Set GUC (Global User Configuration) "off" for the database.
   *
   * @param guc - GUC name
   * @param dbLevel - Whether to set the GUC at the database level. Default: false
   * @throws ConnectionError if client is not connected
   */
  async setGucOff(guc: string, dbLevel: boolean = false): Promise<void> {
    if (!this._backend) {
      throw new ConnectionError('Client not connected. Call connect() first.');
    }
    await this._backend.setGucOff(guc, dbLevel);
  }

  /**
   * Show GUC (Global User Configuration) for the database.
   *
   * @param guc - GUC name
   * @returns GUC value
   * @throws ConnectionError if client is not connected
   */
  async showGuc(guc: string): Promise<unknown> {
    if (!this._backend) {
      throw new ConnectionError('Client not connected. Call connect() first.');
    }
    return this._backend.showGuc(guc);
  }

  /**
   * Build a query for the database.
   *
   * @param tableName - Table name (optional)
   * @param tableAlias - Alias for the table (optional)
   * @returns QueryBuilder instance
   * @throws ConnectionError if client is not connected
   */
  buildQuery(tableName?: string, tableAlias?: string): QueryBuilder {
    if (!this._backend) {
      throw new ConnectionError('Client not connected. Call connect() first.');
    }
    return this._backend.buildQuery(tableName, tableAlias);
  }

  /**
   * Find or open a table by name.
   *
   * @param tableName - Table name
   * @returns HoloTable instance
   * @throws ConnectionError if client is not connected
   */
  private async _findTable(tableName: string): Promise<HoloTable> {
    if (!this._backend) {
      throw new ConnectionError('Client not connected. Call connect() first.');
    }
    if (!this._openedTables.has(tableName)) {
      const table = await this._backend.openTable(tableName);
      this._openedTables.set(tableName, table);
    }
    return this._openedTables.get(tableName)!;
  }
}

/**
 * Create and return a connected client instance.
 *
 * This is a convenience factory function that creates a Client,
 * connects it to the database, and returns the connected client.
 *
 * @param config - Connection configuration object
 * @returns Connected Client instance
 *
 * @example
 * const client = await connect({
 *   host: 'localhost',
 *   port: 5432,
 *   database: 'mydb',
 *   accessKeyId: 'xxx',
 *   accessKeySecret: 'xxx',
 * });
 *
 * // Use the client
 * const exists = await client.checkTableExist('my_table');
 *
 * // Don't forget to disconnect when done
 * await client.disconnect();
 */
export async function connect(config: ConnectionConfig): Promise<Client> {
  return new Client(config).connect();
}
