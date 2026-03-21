/**
 * Hologres table implementation for Holo Search SDK.
 *
 * Provides table operations including CRUD, vector search, and text search.
 */

import { SqlError } from '../exceptions';
import type {
  BaseQuantizationType,
  DistanceType,
  PreciseIOType,
  PreciseQuantizationType,
  TextSearchModeType,
  TextSearchOperatorType,
  TokenizerType,
} from '../types';
import { VectorSearchFunction } from '../types';
import type { HoloConnect } from './connection';
import { FilterExpression } from './filter';
import { QueryBuilder } from './query';
import {
  buildAnalyzerParamsSql,
  buildTextSearchSql,
  buildTokenizeSql,
  quoteIdentifier,
  quoteLiteral,
  type FilterParams,
  type TokenizerParams,
  type TextSearchOptions,
} from './utils/sql-utils';

// =============================================================================
// Vector Index Configuration Types
// =============================================================================

/**
 * Configuration for a vector index.
 */
export interface VectorIndexConfig {
  /** Distance method for the index */
  distanceMethod: DistanceType;
  /** Base quantization type */
  baseQuantizationType: BaseQuantizationType;
  /** Maximum degree for graph construction. Default: 64 */
  maxDegree?: number;
  /** Construction search depth. Default: 400 */
  efConstruction?: number;
  /** Whether to use HGraph high-precision index. Default: false */
  useReorder?: boolean;
  /** Precise quantization type. Default: "fp32" */
  preciseQuantizationType?: PreciseQuantizationType;
  /** Precise IO type. Default: "block_memory_io" */
  preciseIOType?: PreciseIOType;
  /** Maximum file size to merge on disk (MB). Default: 4096 */
  maxTotalSizeToMergeMb?: number;
  /** Number of threads for index building. Default: 16 */
  buildThreadCount?: number;
}

// =============================================================================
// HoloTable Class
// =============================================================================

/**
 * Hologres table implementation.
 *
 * Provides table operations for Hologres database including:
 * - Basic CRUD operations (insert, update, delete, etc.)
 * - Vector index management and vector search
 * - Full-text index management and text search
 * - Table metadata operations
 *
 * @example
 * const table = await db.openTable('my_table');
 * await table.insertOne([1, 'hello', [0.1, 0.2, 0.3]]);
 * const results = await table.searchVector([0.1, 0.2, 0.3], 'embedding')
 *   .select(['id', 'content'])
 *   .limit(10)
 *   .fetchall();
 */
export class HoloTable {
  private _connection: HoloConnect;
  private _tableName: string;
  private _tableAlias: string | null;
  private _columnDistanceMethods: Map<string, DistanceType> = new Map();
  private _columns: string[] = [];

  /**
   * Initialize the Hologres table.
   *
   * @param connection - HoloConnect instance
   * @param tableName - Name of the table
   * @param tableAlias - Optional alias for the table
   */
  constructor(connection: HoloConnect, tableName: string, tableAlias?: string) {
    this._connection = connection;
    this._tableName = tableName;
    this._tableAlias = tableAlias ?? null;
  }

  // ===========================================================================
  // Basic Properties
  // ===========================================================================

  /**
   * Get the table name.
   */
  getName(): string {
    return this._tableName;
  }

  /**
   * Get the table alias.
   */
  getAlias(): string | null {
    return this._tableAlias;
  }

  /**
   * Get the connection.
   */
  getConnection(): HoloConnect {
    return this._connection;
  }

  /**
   * Set the table alias and return a new QueryBuilder.
   *
   * @param alias - Table alias
   * @returns QueryBuilder instance
   */
  setTableAlias(alias: string): QueryBuilder {
    this._tableAlias = alias;
    return new QueryBuilder(this._connection, this._tableName, alias);
  }

  /**
   * Build a new QueryBuilder for this table.
   *
   * @returns QueryBuilder instance
   */
  buildQuery(): QueryBuilder {
    return new QueryBuilder(this._connection, this._tableName, this._tableAlias ?? undefined);
  }

  // ===========================================================================
  // Table Maintenance
  // ===========================================================================

  /**
   * Vacuum the table.
   *
   * @returns This instance for chaining
   */
  async vacuum(): Promise<HoloTable> {
    const sql = `VACUUM ${quoteIdentifier(this._tableName)};`;
    await this._connection.execute(sql, undefined, false);
    return this;
  }

  /**
   * Get all column names of the table.
   * Results are cached after the first call.
   *
   * @returns List of column names
   */
  async getColumnNames(): Promise<string[]> {
    // Return cached columns if available
    if (this._columns.length > 0) {
      return this._columns;
    }

    const config = this._connection.getConfig();
    const sql = `
      SELECT column_name FROM information_schema.columns
      WHERE table_catalog = ${quoteLiteral(config.database)}
        AND table_schema = ${quoteLiteral(config.schema ?? 'public')}
        AND table_name = ${quoteLiteral(this._tableName)}
      ORDER BY ordinal_position ASC;
    `;
    const res = await this._connection.fetchall(sql);
    this._columns = res.map((row) => row['column_name'] as string);
    return this._columns;
  }

  /**
   * Get primary key columns of the table.
   *
   * @returns List of primary key column names
   */
  async getPrimaryKeys(): Promise<string[]> {
    const config = this._connection.getConfig();
    const sql = `
      SELECT a.attname as column_name
      FROM pg_index i
      JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
      JOIN pg_class c ON c.oid = i.indrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE i.indisprimary
        AND n.nspname = ${quoteLiteral(config.schema ?? 'public')}
        AND c.relname = ${quoteLiteral(this._tableName)};
    `;
    const res = await this._connection.fetchall(sql);
    return res.map((row) => row['column_name'] as string);
  }

  /**
   * Get table schema information.
   *
   * @returns List of column definitions with their properties
   */
  async getTableSchema(): Promise<Record<string, unknown>[]> {
    const config = this._connection.getConfig();
    const sql = `
      SELECT column_name, data_type, is_nullable, column_default,
             character_maximum_length, numeric_precision, numeric_scale
      FROM information_schema.columns
      WHERE table_catalog = ${quoteLiteral(config.database)}
        AND table_schema = ${quoteLiteral(config.schema ?? 'public')}
        AND table_name = ${quoteLiteral(this._tableName)}
      ORDER BY ordinal_position ASC;
    `;
    return await this._connection.fetchall(sql);
  }

  // ===========================================================================
  // Insert Operations
  // ===========================================================================

  /**
   * Insert one record into the table.
   *
   * @param values - Values to insert
   * @param columnNames - Column names (optional)
   * @returns This instance for chaining
   */
  async insertOne(values: unknown[], columnNames?: string[]): Promise<HoloTable> {
    let sql = `INSERT INTO ${quoteIdentifier(this._tableName)} `;
    if (columnNames && columnNames.length > 0) {
      sql += `(${columnNames.map(quoteIdentifier).join(', ')}) `;
    }
    const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');
    sql += `VALUES (${placeholders});`;
    await this._connection.execute(sql, values);
    return this;
  }

  /**
   * Insert multiple records into the table.
   *
   * @param values - List of value arrays to insert
   * @param columnNames - Column names (optional)
   * @returns This instance for chaining
   */
  async insertMulti(values: unknown[][], columnNames?: string[]): Promise<HoloTable> {
    if (values.length === 0) {
      return this;
    }

    let sql = `INSERT INTO ${quoteIdentifier(this._tableName)} `;
    if (columnNames && columnNames.length > 0) {
      sql += `(${columnNames.map(quoteIdentifier).join(', ')}) `;
    }

    const allParams: unknown[] = [];
    const rowsSql: string[] = [];
    let paramIndex = 1;

    for (const row of values) {
      const placeholders: string[] = [];
      for (const val of row) {
        placeholders.push(`$${paramIndex++}`);
        allParams.push(val);
      }
      rowsSql.push(`(${placeholders.join(', ')})`);
    }

    sql += `VALUES ${rowsSql.join(', ')};`;
    await this._connection.execute(sql, allParams);
    return this;
  }

  // ===========================================================================
  // Upsert Operations
  // ===========================================================================

  /**
   * Insert one record with ON CONFLICT handling (upsert).
   *
   * @param indexColumn - Column name for conflict detection
   * @param values - Values to insert
   * @param columnNames - Column names (optional)
   * @param update - Whether to update on conflict. Default: false
   * @param updateColumns - Specific columns to update on conflict
   * @param updateAction - Custom SQL update action
   * @param updateCondition - Additional WHERE condition for update
   * @returns This instance for chaining
   */
  async upsertOne(
    indexColumn: string,
    values: unknown[],
    columnNames?: string[],
    update: boolean = false,
    updateColumns?: string[],
    updateAction?: string,
    updateCondition?: string,
  ): Promise<HoloTable> {
    let sql = `INSERT INTO ${quoteIdentifier(this._tableName)} `;
    if (columnNames && columnNames.length > 0) {
      sql += `(${columnNames.map(quoteIdentifier).join(', ')}) `;
    }
    const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');
    sql += `VALUES (${placeholders})`;

    if (update) {
      sql += ` ON CONFLICT (${quoteIdentifier(indexColumn)}) DO UPDATE SET`;
      if (updateAction) {
        sql += ` ${updateAction}`;
      } else if (updateColumns && updateColumns.length > 0) {
        const updateParts = updateColumns.map(
          (col) => `${quoteIdentifier(col)} = EXCLUDED.${quoteIdentifier(col)}`,
        );
        sql += ` ${updateParts.join(', ')}`;
      } else if (columnNames && columnNames.length > 0) {
        const updateParts = columnNames.map(
          (col) => `${quoteIdentifier(col)} = EXCLUDED.${quoteIdentifier(col)}`,
        );
        sql += ` ${updateParts.join(', ')}`;
      } else {
        // Use all columns
        if (this._columns.length === 0) {
          await this.getColumnNames();
        }
        const updateParts = this._columns.map(
          (col) => `${quoteIdentifier(col)} = EXCLUDED.${quoteIdentifier(col)}`,
        );
        sql += ` ${updateParts.join(', ')}`;
      }
      if (updateCondition) {
        sql += ` WHERE ${updateCondition}`;
      }
    } else {
      sql += ` ON CONFLICT (${quoteIdentifier(indexColumn)}) DO NOTHING`;
    }

    sql += ';';
    await this._connection.execute(sql, values);
    return this;
  }

  /**
   * Insert multiple records with ON CONFLICT handling (upsert).
   *
   * @param indexColumn - Column name for conflict detection
   * @param values - List of value arrays to insert
   * @param columnNames - Column names (optional)
   * @param update - Whether to update on conflict. Default: false
   * @param updateColumns - Specific columns to update on conflict
   * @param updateAction - Custom SQL update action
   * @param updateCondition - Additional WHERE condition for update
   * @returns This instance for chaining
   */
  async upsertMulti(
    indexColumn: string,
    values: unknown[][],
    columnNames?: string[],
    update: boolean = false,
    updateColumns?: string[],
    updateAction?: string,
    updateCondition?: string,
  ): Promise<HoloTable> {
    if (values.length === 0) {
      return this;
    }

    let sql = `INSERT INTO ${quoteIdentifier(this._tableName)} `;
    if (columnNames && columnNames.length > 0) {
      sql += `(${columnNames.map(quoteIdentifier).join(', ')}) `;
    }

    const allParams: unknown[] = [];
    const rowsSql: string[] = [];
    let paramIndex = 1;

    for (const row of values) {
      const placeholders: string[] = [];
      for (const val of row) {
        placeholders.push(`$${paramIndex++}`);
        allParams.push(val);
      }
      rowsSql.push(`(${placeholders.join(', ')})`);
    }

    sql += `VALUES ${rowsSql.join(', ')}`;

    if (update) {
      sql += ` ON CONFLICT (${quoteIdentifier(indexColumn)}) DO UPDATE SET`;
      if (updateAction) {
        sql += ` ${updateAction}`;
      } else if (updateColumns && updateColumns.length > 0) {
        const updateParts = updateColumns.map(
          (col) => `${quoteIdentifier(col)} = EXCLUDED.${quoteIdentifier(col)}`,
        );
        sql += ` ${updateParts.join(', ')}`;
      } else if (columnNames && columnNames.length > 0) {
        const updateParts = columnNames.map(
          (col) => `${quoteIdentifier(col)} = EXCLUDED.${quoteIdentifier(col)}`,
        );
        sql += ` ${updateParts.join(', ')}`;
      } else {
        // Use all columns
        if (this._columns.length === 0) {
          await this.getColumnNames();
        }
        const updateParts = this._columns.map(
          (col) => `${quoteIdentifier(col)} = EXCLUDED.${quoteIdentifier(col)}`,
        );
        sql += ` ${updateParts.join(', ')}`;
      }
      if (updateCondition) {
        sql += ` WHERE ${updateCondition}`;
      }
    } else {
      sql += ` ON CONFLICT (${quoteIdentifier(indexColumn)}) DO NOTHING`;
    }

    sql += ';';
    await this._connection.execute(sql, allParams);
    return this;
  }

  // ===========================================================================
  // Overwrite Operation (Hologres specific)
  // ===========================================================================

  /**
   * Overwrite all data in the table using INSERT OVERWRITE statement.
   * This is a Hologres-specific feature that replaces all existing data.
   *
   * @param values - List of value arrays to insert
   * @param valuesExpression - SQL query string or QueryBuilder to select data from
   * @returns This instance for chaining
   * @throws SqlError if neither or both values and valuesExpression are provided
   */
  async overwrite(
    values?: unknown[][],
    valuesExpression?: string | QueryBuilder,
  ): Promise<HoloTable> {
    if (values === undefined && valuesExpression === undefined) {
      throw new SqlError('Either values or valuesExpression must be provided.');
    }
    if (values !== undefined && valuesExpression !== undefined) {
      throw new SqlError('Only one of values or valuesExpression can be provided.');
    }

    let sql = `INSERT OVERWRITE ${quoteIdentifier(this._tableName)} `;

    if (values !== undefined) {
      const allParams: unknown[] = [];
      const rowsSql: string[] = [];
      let paramIndex = 1;

      for (const row of values) {
        const placeholders: string[] = [];
        for (const val of row) {
          placeholders.push(`$${paramIndex++}`);
          allParams.push(val);
        }
        rowsSql.push(`(${placeholders.join(', ')})`);
      }

      sql += `VALUES ${rowsSql.join(', ')};`;
      await this._connection.execute(sql, allParams);
    } else if (valuesExpression !== undefined) {
      if (valuesExpression instanceof QueryBuilder) {
        sql += valuesExpression.toString();
      } else {
        sql += valuesExpression + ';';
      }
      await this._connection.execute(sql);
    }

    return this;
  }

  // ===========================================================================
  // Update Operation
  // ===========================================================================

  /**
   * Update records in the table.
   *
   * @param columns - Column names to update
   * @param values - Values to set
   * @param tableAlias - Alias for the target table
   * @param fromTable - Table name for JOIN (FROM clause)
   * @param fromAlias - Alias for the FROM table
   * @param condition - WHERE condition (string or FilterExpression)
   * @returns This instance for chaining
   */
  async update(
    columns: string[],
    values: unknown[],
    tableAlias?: string,
    fromTable?: string,
    fromAlias?: string,
    condition?: string | FilterExpression,
  ): Promise<HoloTable> {
    let sql = `UPDATE ${quoteIdentifier(this._tableName)}`;

    if (tableAlias) {
      sql += ` ${quoteIdentifier(tableAlias)}`;
    } else if (this._tableAlias) {
      sql += ` ${quoteIdentifier(this._tableAlias)}`;
    }

    sql += ' SET ';

    const setParts: string[] = [];
    for (let i = 0; i < columns.length; i++) {
      setParts.push(`${quoteIdentifier(columns[i])} = $${i + 1}`);
    }
    sql += setParts.join(', ');

    if (fromTable) {
      sql += ` FROM ${quoteIdentifier(fromTable)}`;
      if (fromAlias) {
        sql += ` ${quoteIdentifier(fromAlias)}`;
      }
    }

    if (condition) {
      if (condition instanceof FilterExpression) {
        sql += ` WHERE ${condition.toSql()}`;
      } else {
        sql += ` WHERE ${condition}`;
      }
    }

    sql += ';';
    await this._connection.execute(sql, values);
    return this;
  }

  // ===========================================================================
  // Delete Operations
  // ===========================================================================

  /**
   * Delete records from the table that match the condition.
   *
   * @param condition - WHERE condition for filtering records
   * @returns This instance for chaining
   */
  async delete(condition: string): Promise<HoloTable> {
    const sql = `DELETE FROM ${quoteIdentifier(this._tableName)} WHERE ${condition};`;
    await this._connection.execute(sql);
    return this;
  }

  /**
   * Remove all records from the table while preserving the structure.
   *
   * @returns This instance for chaining
   */
  async truncate(): Promise<HoloTable> {
    const sql = `TRUNCATE TABLE ${quoteIdentifier(this._tableName)};`;
    await this._connection.execute(sql);
    return this;
  }

  /**
   * Drop (delete) the table from the database.
   */
  async drop(): Promise<void> {
    const sql = `DROP TABLE IF EXISTS ${quoteIdentifier(this._tableName)};`;
    await this._connection.execute(sql);
  }

  // ===========================================================================
  // Vector Index Management
  // ===========================================================================

  /**
   * Set a vector index for a column.
   *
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
   * @returns This instance for chaining
   */
  async setVectorIndex(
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
    const builderParams = `{"max_degree": ${maxDegree}, "ef_construction": ${efConstruction}, "base_quantization_type": "${baseQuantizationType}", "use_reorder": ${useReorder}, "precise_quantization_type": "${preciseQuantizationType}", "precise_io_type": "${preciseIoType}", "max_total_size_to_merge_mb": ${maxTotalSizeToMergeMb}, "build_thread_count": ${buildThreadCount}}`;

    const vectorsConfig = `{"${column}": {"algorithm": "HGraph", "distance_method": "${distanceMethod}", "builder_params": ${builderParams}}}`;

    const sql = `CALL set_table_property(${quoteLiteral(this._tableName)}, 'vectors', ${quoteLiteral(vectorsConfig)});`;
    await this._connection.execute(sql);

    this._columnDistanceMethods.clear();
    this._columnDistanceMethods.set(column, distanceMethod);
    return this;
  }

  /**
   * Set multiple vector indexes with different configurations.
   *
   * @param columnConfigs - Map of column names to their configurations
   * @returns This instance for chaining
   *
   * @example
   * await table.setVectorIndexes({
   *   embedding: {
   *     distanceMethod: 'Cosine',
   *     baseQuantizationType: 'rabitq',
   *     maxDegree: 64
   *   }
   * });
   */
  async setVectorIndexes(columnConfigs: Record<string, VectorIndexConfig>): Promise<HoloTable> {
    const configParts: string[] = [];

    for (const [column, config] of Object.entries(columnConfigs)) {
      const maxDegree = config.maxDegree ?? 64;
      const efConstruction = config.efConstruction ?? 400;
      const useReorder = config.useReorder ?? false;
      const preciseQuantizationType = config.preciseQuantizationType ?? 'fp32';
      const preciseIoType = config.preciseIOType ?? 'block_memory_io';
      const maxTotalSizeToMergeMb = config.maxTotalSizeToMergeMb ?? 4096;
      const buildThreadCount = config.buildThreadCount ?? 16;

      const builderParams = `{"max_degree": ${maxDegree}, "ef_construction": ${efConstruction}, "base_quantization_type": "${config.baseQuantizationType}", "use_reorder": ${useReorder}, "precise_quantization_type": "${preciseQuantizationType}", "precise_io_type": "${preciseIoType}", "max_total_size_to_merge_mb": ${maxTotalSizeToMergeMb}, "build_thread_count": ${buildThreadCount}}`;

      const singleConfig = `"${column}": {"algorithm": "HGraph", "distance_method": "${config.distanceMethod}", "builder_params": ${builderParams}}`;
      configParts.push(singleConfig);
    }

    const vectorsConfig = `{${configParts.join(', ')}}`;
    const sql = `CALL set_table_property(${quoteLiteral(this._tableName)}, 'vectors', ${quoteLiteral(vectorsConfig)});`;
    await this._connection.execute(sql);

    this._columnDistanceMethods.clear();
    for (const [column, config] of Object.entries(columnConfigs)) {
      this._columnDistanceMethods.set(column, config.distanceMethod);
    }
    return this;
  }

  /**
   * Delete all vector indexes.
   *
   * @returns This instance for chaining
   */
  async deleteVectorIndexes(): Promise<HoloTable> {
    const sql = `CALL set_table_property(${quoteLiteral(this._tableName)}, 'vectors', '{}');`;
    await this._connection.execute(sql);
    this._columnDistanceMethods.clear();
    return this;
  }

  /**
   * Get vector index information.
   *
   * @returns Vector index configuration or null if not set
   */
  async getVectorIndexInfo(): Promise<Record<string, unknown> | null> {
    const config = this._connection.getConfig();
    const sql = `SELECT property_value FROM hologres.hg_table_properties WHERE table_namespace = ${quoteLiteral(config.schema ?? 'public')} AND table_name = ${quoteLiteral(this._tableName)} AND property_key = 'vectors';`;
    const res = await this._connection.fetchone(sql);

    if (res === null) {
      return null;
    }

    try {
      return JSON.parse(res['property_value'] as string);
    } catch {
      return null;
    }
  }

  /**
   * Load and cache distance method for a column from the vector index info.
   * Call this method before searchVector if you haven't called setVectorIndex.
   *
   * @param column - Column name
   * @returns Distance type or null if not found
   */
  async loadColumnDistanceMethod(column: string): Promise<DistanceType | null> {
    const indexInfo = await this.getVectorIndexInfo();
    if (indexInfo === null) {
      return null;
    }

    try {
      const columnInfo = indexInfo[column] as Record<string, unknown>;
      const distanceMethod = columnInfo['distance_method'] as DistanceType;
      this._columnDistanceMethods.set(column, distanceMethod);
      return distanceMethod;
    } catch {
      return null;
    }
  }

  /**
   * Search for vectors in the table.
   *
   * @param vector - Vector to search for
   * @param column - Column to search in
   * @param outputName - Name of the output column (optional)
   * @param distanceMethod - Distance method to use (optional, auto-detected if not provided)
   * @returns QueryBuilder for chaining
   * @throws SqlError if distance method cannot be determined
   */
  searchVector(
    vector: (string | number)[],
    column: string,
    outputName?: string,
    distanceMethod?: DistanceType,
  ): QueryBuilder {
    // Determine distance method
    let _distanceMethod: DistanceType | null = null;

    if (distanceMethod !== undefined) {
      _distanceMethod = distanceMethod;
    } else if (this._columnDistanceMethods.has(column)) {
      _distanceMethod = this._columnDistanceMethods.get(column) as DistanceType;
    }

    // If still not found, we need to fetch it - but this is a sync method
    // so we'll throw an error suggesting to provide it explicitly
    if (_distanceMethod === null) {
      throw new SqlError(
        `Distance method must be set for column ${column}. ` +
          `Please provide distanceMethod parameter or call setVectorIndex first.`,
      );
    }

    const searchFunc = VectorSearchFunction[_distanceMethod];
    const vectorArray = '{' + vector.map(String).join(',') + '}';
    const distanceSql = `${searchFunc}(${quoteIdentifier(column)}, ${quoteLiteral(vectorArray)})`;

    const qb = new QueryBuilder(this._connection, this._tableName, this._tableAlias ?? undefined);

    if (outputName) {
      qb.select({ [distanceSql]: outputName });
      qb.setDistanceColumn(outputName);
    } else {
      qb.select(distanceSql);
      qb.setDistanceColumn(searchFunc);
    }

    // Set order based on distance method
    // Euclidean uses ASC (smaller is closer), InnerProduct and Cosine use DESC (larger is closer)
    if (_distanceMethod === 'Euclidean') {
      qb.orderBy(outputName ?? distanceSql, 'asc');
    } else {
      qb.orderBy(outputName ?? distanceSql, 'desc');
    }

    return qb;
  }

  // ===========================================================================
  // Full-Text Index Management
  // ===========================================================================

  /**
   * Create a full-text index for a column.
   *
   * @param indexName - Name of the index
   * @param column - Column to index
   * @param tokenizer - Tokenizer type (optional)
   * @param tokenizerParams - Tokenizer parameters (optional)
   * @param filterParams - Filter parameters (optional)
   * @returns This instance for chaining
   */
  async createTextIndex(
    indexName: string,
    column: string,
    tokenizer?: TokenizerType,
    tokenizerParams?: TokenizerParams,
    filterParams?: FilterParams,
  ): Promise<HoloTable> {
    let sql = `CREATE INDEX IF NOT EXISTS ${quoteIdentifier(indexName)} ON ${quoteIdentifier(this._tableName)} USING FULLTEXT (${quoteIdentifier(column)})`;

    const storageParams: string[] = [];

    if (tokenizer) {
      storageParams.push(`tokenizer = ${quoteLiteral(tokenizer)}`);
    }

    const analyzerParams = buildAnalyzerParamsSql(tokenizer, tokenizerParams, filterParams);
    if (analyzerParams) {
      storageParams.push(`analyzer_params = ${analyzerParams}`);
    }

    if (storageParams.length > 0) {
      sql += ` WITH (${storageParams.join(', ')})`;
    }

    sql += ';';
    await this._connection.execute(sql);
    return this;
  }

  /**
   * Adjust a full-text index configuration.
   *
   * @param indexName - Name of the index
   * @param tokenizer - New tokenizer type
   * @param tokenizerParams - New tokenizer parameters (optional)
   * @param filterParams - New filter parameters (optional)
   * @returns This instance for chaining
   */
  async setTextIndex(
    indexName: string,
    tokenizer: TokenizerType,
    tokenizerParams?: TokenizerParams,
    filterParams?: FilterParams,
  ): Promise<HoloTable> {
    const storageParams: string[] = [];
    storageParams.push(`tokenizer = ${quoteLiteral(tokenizer)}`);

    const analyzerParams = buildAnalyzerParamsSql(tokenizer, tokenizerParams, filterParams);
    if (analyzerParams) {
      storageParams.push(`analyzer_params = ${analyzerParams}`);
    }

    const sql = `ALTER INDEX ${quoteIdentifier(indexName)} SET (${storageParams.join(', ')});`;
    await this._connection.execute(sql);
    return this;
  }

  /**
   * Reset a full-text index to default settings.
   *
   * @param indexName - Name of the index
   * @param onlyResetAnalyzerParams - If true, only reset analyzer_params. Default: false
   * @returns This instance for chaining
   */
  async resetTextIndex(
    indexName: string,
    onlyResetAnalyzerParams: boolean = false,
  ): Promise<HoloTable> {
    let sql: string;
    if (onlyResetAnalyzerParams) {
      sql = `ALTER INDEX ${quoteIdentifier(indexName)} RESET (analyzer_params);`;
    } else {
      sql = `ALTER INDEX ${quoteIdentifier(indexName)} RESET (tokenizer);`;
    }
    await this._connection.execute(sql);
    return this;
  }

  /**
   * Drop a full-text index.
   *
   * @param indexName - Name of the index to drop
   * @returns This instance for chaining
   */
  async dropTextIndex(indexName: string): Promise<HoloTable> {
    const sql = `DROP INDEX IF EXISTS ${quoteIdentifier(indexName)};`;
    await this._connection.execute(sql);
    return this;
  }

  /**
   * Get index properties for this table.
   *
   * @param options - Which properties to return (all true by default)
   * @returns List of index properties
   */
  async getIndexProperties(options?: {
    returnIndexId?: boolean;
    returnTableNamespace?: boolean;
    returnTableName?: boolean;
    returnIndexName?: boolean;
    returnPropertyKey?: boolean;
    returnPropertyValue?: boolean;
  }): Promise<Record<string, unknown>[]> {
    const returnIndexId = options?.returnIndexId ?? true;
    const returnTableNamespace = options?.returnTableNamespace ?? true;
    const returnTableName = options?.returnTableName ?? true;
    const returnIndexName = options?.returnIndexName ?? true;
    const returnPropertyKey = options?.returnPropertyKey ?? true;
    const returnPropertyValue = options?.returnPropertyValue ?? true;

    const selectList: string[] = [];
    if (returnIndexId) selectList.push('index_id');
    if (returnTableNamespace) selectList.push('table_namespace');
    if (returnTableName) selectList.push('table_name');
    if (returnIndexName) selectList.push('index_name');
    if (returnPropertyKey) selectList.push('property_key');
    if (returnPropertyValue) selectList.push('property_value');

    const config = this._connection.getConfig();
    const schema = config.schema ?? 'public';

    const sql = `SELECT ${selectList.join(', ')} FROM hologres.hg_index_properties WHERE table_namespace = ${quoteLiteral(schema)} AND table_name = ${quoteLiteral(this._tableName)};`;
    return await this._connection.fetchall(sql);
  }

  /**
   * Show the tokenization effect of text.
   *
   * @param column - Column to tokenize (mutually exclusive with text)
   * @param text - Text to tokenize (mutually exclusive with column)
   * @param tokenizer - Tokenizer to use. Default: "jieba"
   * @param tokenizerParams - Tokenizer parameters (optional)
   * @param filterParams - Filter parameters (optional)
   * @returns List of tokens or null
   */
  async showTokenizeEffect(
    column?: string,
    text?: string,
    tokenizer: TokenizerType = 'jieba',
    tokenizerParams?: TokenizerParams,
    filterParams?: FilterParams,
  ): Promise<string[] | null> {
    const tokenizeClause = buildTokenizeSql({
      column,
      text,
      tokenizer,
      tokenizerParams,
      filterParams,
    });
    const sql = `SELECT ${tokenizeClause};`;
    const res = await this._connection.fetchone(sql);
    if (res) {
      return Object.values(res)[0] as string[];
    }
    return null;
  }

  /**
   * Search text in a column.
   *
   * @param column - Column to search
   * @param expression - Text to search for
   * @param minThreshold - Minimum score threshold (exclusive). Default: 0
   * @param returnScore - Whether to return the score. Default: true
   * @param returnAllColumns - Whether to return all columns. Default: false
   * @param returnScoreName - Name of the score column. Default: "text_search"
   * @param mode - Text search mode
   * @param operator - Text search operator
   * @param tokenizer - Tokenizer to use
   * @param tokenizerParams - Tokenizer parameters
   * @param filterParams - Filter parameters
   * @param options - Additional search options
   * @returns QueryBuilder for chaining
   */
  searchText(
    column: string,
    expression: string,
    minThreshold: number = 0,
    returnScore: boolean = true,
    returnAllColumns: boolean = false,
    returnScoreName: string = 'text_search',
    mode?: TextSearchModeType,
    operator?: TextSearchOperatorType,
    tokenizer?: TokenizerType,
    tokenizerParams?: TokenizerParams,
    filterParams?: FilterParams,
    options?: TextSearchOptions,
  ): QueryBuilder {
    const textSearchClause = buildTextSearchSql({
      column,
      expression,
      mode,
      operator,
      tokenizer,
      tokenizerParams,
      filterParams,
      searchOptions: options,
    });

    const qb = new QueryBuilder(this._connection, this._tableName, this._tableAlias ?? undefined);

    if (returnAllColumns) {
      qb.select('*');
    } else if (returnScore) {
      qb.select({ [textSearchClause]: returnScoreName });
    } else {
      // Fallback: select all columns when neither score nor all columns explicitly requested
      qb.select('*');
    }

    qb.where(`${textSearchClause} > ${minThreshold}`);

    return qb;
  }

  // ===========================================================================
  // Query Building Methods
  // ===========================================================================

  /**
   * Select columns from the table.
   *
   * @param columns - Columns to select (string, array, or object with aliases)
   * @returns QueryBuilder for chaining
   */
  select(columns: string | string[] | Record<string, string | null>): QueryBuilder {
    const qb = new QueryBuilder(this._connection, this._tableName, this._tableAlias ?? undefined);
    return qb.select(columns);
  }

  /**
   * Get a record by a specific key value.
   *
   * @param keyColumn - Name of the key column
   * @param keyValue - Key value to search for
   * @param returnColumns - Columns to return (optional, defaults to all)
   * @returns QueryBuilder for chaining
   */
  getByKey(
    keyColumn: string,
    keyValue: unknown,
    returnColumns?: string | string[] | Record<string, string | null>,
  ): QueryBuilder {
    const qb = new QueryBuilder(this._connection, this._tableName, this._tableAlias ?? undefined);

    if (returnColumns) {
      qb.select(returnColumns);
    } else {
      qb.select('*');
    }

    // Build WHERE condition
    let valueStr: string;
    if (typeof keyValue === 'string') {
      valueStr = quoteLiteral(keyValue);
    } else if (keyValue === null) {
      valueStr = 'NULL';
    } else {
      valueStr = String(keyValue);
    }

    qb.where(`${quoteIdentifier(keyColumn)} = ${valueStr}`);
    return qb;
  }

  /**
   * Get multiple records by key values.
   *
   * @param keyColumn - Name of the key column
   * @param keyValues - List of key values to search for
   * @param returnColumns - Columns to return (optional, defaults to all)
   * @returns QueryBuilder for chaining
   */
  getMultiByKeys(
    keyColumn: string,
    keyValues: unknown[],
    returnColumns?: string | string[] | Record<string, string | null>,
  ): QueryBuilder {
    const qb = new QueryBuilder(this._connection, this._tableName, this._tableAlias ?? undefined);

    if (returnColumns) {
      qb.select(returnColumns);
    } else {
      qb.select('*');
    }

    // Build IN clause
    const valueStrs = keyValues.map((v) => {
      if (typeof v === 'string') {
        return quoteLiteral(v);
      } else if (v === null) {
        return 'NULL';
      } else {
        return String(v);
      }
    });

    qb.where(`${quoteIdentifier(keyColumn)} IN (${valueStrs.join(', ')})`);
    return qb;
  }
}
