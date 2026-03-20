/**
 * Query module for Holo Search SDK.
 *
 * Provides query builder classes for different types of searches.
 */

import { SqlError } from '../exceptions';
import type {
  TextSearchModeType,
  TextSearchOperatorType,
  TokenizerType,
} from '../types';
import { HoloConnect } from './connection';
import { FilterExpression, LogicalOperator } from './filter';
import {
  buildTextSearchSql,
  buildTokenizeSql,
  quoteIdentifier,
  type FilterParams,
  type TokenizerParams,
  type TextSearchOptions,
} from './utils/sql-utils';

// =============================================================================
// Type definitions for QueryBuilder
// =============================================================================

/**
 * Represents a SELECT field with optional alias.
 */
interface SelectField {
  /** The SQL expression for the field */
  sql: string;
  /** Optional alias for the field */
  alias: string | null;
}

/**
 * Represents a filter with its logical operator.
 */
interface FilterItem {
  /** The logical operator (AND/OR) */
  operator: LogicalOperator;
  /** The SQL condition string */
  sql: string;
}

/**
 * Represents a JOIN clause.
 */
interface JoinClause {
  /** Type of join (INNER, LEFT, RIGHT, FULL, CROSS) */
  joinType: string;
  /** Name of the table to join */
  tableName: string;
  /** JOIN condition SQL */
  condition: string;
  /** Optional alias for the joined table */
  tableAlias: string | null;
}

// =============================================================================
// QueryBuilder Class
// =============================================================================

/**
 * Base query builder class for different types of searches.
 *
 * Provides a fluent interface for building SQL queries with support for:
 * - Column selection with aliases
 * - WHERE conditions with AND/OR logic
 * - Text search with TEXT_SEARCH function
 * - Tokenization with TOKENIZE function
 * - JOIN operations (INNER, LEFT, RIGHT, FULL, CROSS)
 * - GROUP BY and ORDER BY clauses
 * - LIMIT and OFFSET for pagination
 * - Distance filtering for vector search (wraps query as subquery)
 *
 * @example
 * const query = new QueryBuilder(connection, 'users', 'u')
 *   .select(['id', 'name', 'email'])
 *   .where('status = 1')
 *   .orderBy('created_at', 'desc')
 *   .limit(10);
 *
 * const results = await query.fetchall();
 */
export class QueryBuilder {
  private _connection: HoloConnect;
  private _tableName: string | null;
  private _tableAlias: string | null;
  private _limit: number | null = null;
  private _offset: number | null = null;
  private _filters: FilterItem[] = [];
  private _selectFields: SelectField[] = [];
  private _orderBy: string | null = null;
  private _groupBy: string | null = null;
  private _sortOrder: string = 'desc';
  private _distanceColumn: string | null = null;
  private _distanceFilter: string | null = null;
  private _joins: JoinClause[] = [];
  private _resColumns: string[] | null = null;

  /**
   * Initialize base query.
   *
   * @param connection - Database connection
   * @param tableName - Name of the primary table
   * @param tableAlias - Optional alias for the primary table
   */
  constructor(
    connection: HoloConnect,
    tableName?: string,
    tableAlias?: string
  ) {
    this._connection = connection;
    this._tableName = tableName ?? null;
    this._tableAlias = tableAlias ?? null;
  }

  /**
   * Limit the number of results.
   *
   * @param count - Maximum number of results
   * @returns Self for method chaining
   */
  limit(count: number): QueryBuilder {
    this._limit = count;
    return this;
  }

  /**
   * Skip a number of results.
   *
   * @param count - Number of results to skip
   * @returns Self for method chaining
   */
  offset(count: number): QueryBuilder {
    this._offset = count;
    return this;
  }

  /**
   * Add filter conditions. Can accept simple SQL conditions or complex FilterExpression objects.
   *
   * @param filter - Filter condition - can be a string or FilterExpression
   * @returns Self for method chaining
   */
  where(filter: string | FilterExpression): QueryBuilder {
    return this.andWhere(filter);
  }

  /**
   * Add filter conditions and combine it with existing filter conditions using "AND".
   * Can accept simple SQL conditions or complex FilterExpression objects.
   *
   * @param filter - Filter condition - can be a string or FilterExpression
   * @returns Self for method chaining
   */
  andWhere(filter: string | FilterExpression): QueryBuilder {
    if (filter instanceof FilterExpression) {
      this._filters.push({ operator: LogicalOperator.AND, sql: filter.toSql() });
    } else {
      this._filters.push({ operator: LogicalOperator.AND, sql: filter });
    }
    return this;
  }

  /**
   * Add filter conditions and combine it with existing filter conditions using "OR".
   * Can accept simple SQL conditions or complex FilterExpression objects.
   *
   * @param filter - Filter condition - can be a string or FilterExpression
   * @returns Self for method chaining
   */
  orWhere(filter: string | FilterExpression): QueryBuilder {
    if (filter instanceof FilterExpression) {
      this._filters.push({ operator: LogicalOperator.OR, sql: filter.toSql() });
    } else {
      this._filters.push({ operator: LogicalOperator.OR, sql: filter });
    }
    return this;
  }

  /**
   * Select specific fields to return.
   *
   * @param columns - Column name, list of column names, or dictionary mapping column names to aliases.
   *                  Supports multiple formats:
   *                  - string: single column name (e.g., "id")
   *                  - string[]: array of column names (e.g., ["id", "name"])
   *                  - Record<string, string>: object with column names as keys and aliases as values
   *                    (e.g., { "id": "user_id", "name": "user_name" })
   * @returns Self for method chaining
   *
   * @example
   * // Single column
   * query.select("id");
   *
   * // Multiple columns
   * query.select(["id", "name", "email"]);
   *
   * // Columns with aliases
   * query.select({ "id": "user_id", "name": "user_name" });
   */
  select(
    columns: string | string[] | Record<string, string | null>
  ): QueryBuilder {
    if (Array.isArray(columns)) {
      for (const column of columns) {
        this._selectFields.push({ sql: column, alias: null });
      }
    } else if (typeof columns === 'object') {
      for (const [column, alias] of Object.entries(columns)) {
        this._selectFields.push({ sql: column, alias: alias });
      }
    } else {
      this._selectFields.push({ sql: columns, alias: null });
    }
    return this;
  }

  /**
   * Order results by a column.
   *
   * @param column - Column name to order by
   * @param order - Sort order ("asc" or "desc")
   * @returns Self for method chaining
   */
  orderBy(column: string, order: 'asc' | 'desc' = 'desc'): QueryBuilder {
    this._orderBy = column;
    this._sortOrder = order;
    return this;
  }

  /**
   * Group results by a column.
   *
   * @param column - Column name to group by
   * @returns Self for method chaining
   */
  groupBy(column: string): QueryBuilder {
    this._groupBy = column;
    return this;
  }

  /**
   * Set the column to use for distance calculation.
   *
   * @param column - Column name for distance
   * @returns Self for method chaining
   */
  setDistanceColumn(column: string): QueryBuilder {
    this._distanceColumn = column;
    return this;
  }

  /**
   * Set the minimum distance filter for vector search results.
   * Only results with distance >= val will be returned.
   *
   * @param val - Minimum distance value
   * @returns Self for method chaining
   */
  minDistance(val: number): QueryBuilder {
    this._distanceFilter = `>= ${val}`;
    return this;
  }

  /**
   * Set the maximum distance filter for vector search results.
   * Only results with distance <= val will be returned.
   *
   * @param val - Maximum distance value
   * @returns Self for method chaining
   */
  maxDistance(val: number): QueryBuilder {
    this._distanceFilter = `<= ${val}`;
    return this;
  }

  /**
   * Show the tokenize effect of a text. Column and text are mutually exclusive.
   *
   * @param column - Column to tokenize
   * @param text - Text to tokenize
   * @param outputName - Name of the output column
   * @param tokenizer - Tokenizer to use. Available options are "jieba", "ik", "icu", "whitespace", "standard", "simple", "keyword", "ngram", "pinyin". Defaults to "jieba".
   * @param tokenizerParams - Tokenizer parameters
   * @param filterParams - Filter parameters. Available filter param types are: "lowercase", "stop", "stemmer", "length", "removepunct", "pinyin".
   * @returns Self for method chaining
   */
  selectTokenize(
    column?: string,
    text?: string,
    outputName?: string,
    tokenizer: TokenizerType = 'jieba',
    tokenizerParams?: TokenizerParams,
    filterParams?: FilterParams
  ): QueryBuilder {
    const tokenizeClause = buildTokenizeSql({
      column,
      text,
      tokenizer,
      tokenizerParams,
      filterParams,
    });
    this._selectFields.push({
      sql: tokenizeClause,
      alias: outputName ?? null,
    });
    return this;
  }

  /**
   * Search text in a column and add the TEXT_SEARCH result to SELECT.
   *
   * @param column - Column to search
   * @param expression - Text to search for
   * @param outputName - Name of the output column
   * @param mode - Text search mode. Available options are "match", "phrase", "natural_language", "term". Defaults to "match".
   * @param operator - Text search operator. Available options are "AND", "OR".
   * @param tokenizer - Tokenizer to use. Available options are "jieba", "ik", "icu", "whitespace", "standard", "simple", "keyword", "ngram", "pinyin". Defaults to "jieba".
   * @param tokenizerParams - Tokenizer parameters
   * @param filterParams - Filter parameters. Available filter param types are: "lowercase", "stop", "stemmer", "length", "removepunct", "pinyin".
   * @param options - Additional search options
   * @returns Self for method chaining
   */
  selectTextSearch(
    column: string,
    expression: string,
    outputName?: string,
    mode?: TextSearchModeType,
    operator?: TextSearchOperatorType,
    tokenizer?: TokenizerType,
    tokenizerParams?: TokenizerParams,
    filterParams?: FilterParams,
    options?: TextSearchOptions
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
    this._selectFields.push({
      sql: textSearchClause,
      alias: outputName ?? null,
    });
    return this;
  }

  /**
   * Search text in a column and filter rows based on the search results.
   *
   * @param column - Column to search
   * @param expression - Text to search for
   * @param minThreshold - Minimum score threshold. Only results with score > minThreshold (exclusive) will be returned.
   * @param mode - Text search mode. Available options are "match", "phrase", "natural_language", "term". Defaults to "match".
   * @param operator - Text search operator. Available options are "AND", "OR".
   * @param tokenizer - Tokenizer to use. Available options are "jieba", "ik", "icu", "whitespace", "standard", "simple", "keyword", "ngram", "pinyin". Defaults to "jieba".
   * @param tokenizerParams - Tokenizer parameters
   * @param filterParams - Filter parameters. Available filter param types are: "lowercase", "stop", "stemmer", "length", "removepunct", "pinyin".
   * @param options - Additional search options
   * @returns Self for method chaining
   */
  whereTextSearch(
    column: string,
    expression: string,
    minThreshold?: number,
    mode?: TextSearchModeType,
    operator?: TextSearchOperatorType,
    tokenizer?: TokenizerType,
    tokenizerParams?: TokenizerParams,
    filterParams?: FilterParams,
    options?: TextSearchOptions
  ): QueryBuilder {
    return this.andWhereTextSearch(
      column,
      expression,
      minThreshold,
      mode,
      operator,
      tokenizer,
      tokenizerParams,
      filterParams,
      options
    );
  }

  /**
   * Search text in a column and filter rows based on the search results in an "AND" condition.
   *
   * @param column - Column to search
   * @param expression - Text to search for
   * @param minThreshold - Minimum score threshold. Only results with score > minThreshold (exclusive) will be returned.
   * @param mode - Text search mode. Available options are "match", "phrase", "natural_language", "term". Defaults to "match".
   * @param operator - Text search operator. Available options are "AND", "OR".
   * @param tokenizer - Tokenizer to use. Available options are "jieba", "ik", "icu", "whitespace", "standard", "simple", "keyword", "ngram", "pinyin". Defaults to "jieba".
   * @param tokenizerParams - Tokenizer parameters
   * @param filterParams - Filter parameters. Available filter param types are: "lowercase", "stop", "stemmer", "length", "removepunct", "pinyin".
   * @param options - Additional search options
   * @returns Self for method chaining
   */
  andWhereTextSearch(
    column: string,
    expression: string,
    minThreshold?: number,
    mode?: TextSearchModeType,
    operator?: TextSearchOperatorType,
    tokenizer?: TokenizerType,
    tokenizerParams?: TokenizerParams,
    filterParams?: FilterParams,
    options?: TextSearchOptions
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
    const threshold = minThreshold ?? 0;
    this._filters.push({
      operator: LogicalOperator.AND,
      sql: `${textSearchClause} > ${threshold}`,
    });
    return this;
  }

  /**
   * Search text in a column and filter rows based on the search results in an "OR" condition.
   *
   * @param column - Column to search
   * @param expression - Text to search for
   * @param minThreshold - Minimum score threshold. Only results with score > minThreshold (exclusive) will be returned.
   * @param mode - Text search mode. Available options are "match", "phrase", "natural_language", "term". Defaults to "match".
   * @param operator - Text search operator. Available options are "AND", "OR".
   * @param tokenizer - Tokenizer to use. Available options are "jieba", "ik", "icu", "whitespace", "standard", "simple", "keyword", "ngram", "pinyin". Defaults to "jieba".
   * @param tokenizerParams - Tokenizer parameters
   * @param filterParams - Filter parameters. Available filter param types are: "lowercase", "stop", "stemmer", "length", "removepunct", "pinyin".
   * @param options - Additional search options
   * @returns Self for method chaining
   */
  orWhereTextSearch(
    column: string,
    expression: string,
    minThreshold?: number,
    mode?: TextSearchModeType,
    operator?: TextSearchOperatorType,
    tokenizer?: TokenizerType,
    tokenizerParams?: TokenizerParams,
    filterParams?: FilterParams,
    options?: TextSearchOptions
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
    const threshold = minThreshold ?? 0;
    this._filters.push({
      operator: LogicalOperator.OR,
      sql: `${textSearchClause} > ${threshold}`,
    });
    return this;
  }

  /**
   * Add a JOIN clause to the query.
   *
   * @param table - Name of the table to join
   * @param condition - JOIN condition (can be string or FilterExpression)
   * @param tableAlias - Optional alias for the joined table
   * @param joinType - Type of join ("INNER", "LEFT", "RIGHT", "FULL", "CROSS"). Defaults to "INNER"
   * @returns Self for method chaining
   */
  join(
    table: string,
    condition: string | FilterExpression,
    tableAlias?: string,
    joinType: string = 'INNER'
  ): QueryBuilder {
    const conditionSql = condition instanceof FilterExpression
      ? condition.toSql()
      : condition;
    this._joins.push({
      joinType,
      tableName: table,
      condition: conditionSql,
      tableAlias: tableAlias ?? null,
    });
    return this;
  }

  /**
   * Add an INNER JOIN clause to the query.
   *
   * @param table - Name of the table to join
   * @param condition - JOIN condition
   * @param tableAlias - Optional alias for the joined table
   * @returns Self for method chaining
   */
  innerJoin(
    table: string,
    condition: string | FilterExpression,
    tableAlias?: string
  ): QueryBuilder {
    return this.join(table, condition, tableAlias, 'INNER');
  }

  /**
   * Add a LEFT JOIN clause to the query.
   *
   * @param table - Name of the table to join
   * @param condition - JOIN condition
   * @param tableAlias - Optional alias for the joined table
   * @returns Self for method chaining
   */
  leftJoin(
    table: string,
    condition: string | FilterExpression,
    tableAlias?: string
  ): QueryBuilder {
    return this.join(table, condition, tableAlias, 'LEFT');
  }

  /**
   * Add a RIGHT JOIN clause to the query.
   *
   * @param table - Name of the table to join
   * @param condition - JOIN condition
   * @param tableAlias - Optional alias for the joined table
   * @returns Self for method chaining
   */
  rightJoin(
    table: string,
    condition: string | FilterExpression,
    tableAlias?: string
  ): QueryBuilder {
    return this.join(table, condition, tableAlias, 'RIGHT');
  }

  /**
   * Add a FULL OUTER JOIN clause to the query.
   *
   * @param table - Name of the table to join
   * @param condition - JOIN condition
   * @param tableAlias - Optional alias for the joined table
   * @returns Self for method chaining
   */
  fullJoin(
    table: string,
    condition: string | FilterExpression,
    tableAlias?: string
  ): QueryBuilder {
    return this.join(table, condition, tableAlias, 'FULL');
  }

  /**
   * Add a CROSS JOIN clause to the query.
   *
   * @param table - Name of the table to join
   * @param tableAlias - Optional alias for the joined table
   * @returns Self for method chaining
   */
  crossJoin(table: string, tableAlias?: string): QueryBuilder {
    this._joins.push({
      joinType: 'CROSS',
      tableName: table,
      condition: '',
      tableAlias: tableAlias ?? null,
    });
    return this;
  }

  /**
   * Set the table alias.
   *
   * @param alias - Table alias
   * @returns Self for method chaining
   */
  setTableAlias(alias: string): QueryBuilder {
    this._tableAlias = alias;
    return this;
  }

  /**
   * Generate SQL query.
   *
   * @returns The complete SQL query string
   * @throws SqlError if select fields are not set
   */
  private _generateSql(): string {
    if (this._selectFields.length === 0) {
      throw new SqlError('Select fields is not set');
    }

    // Build SELECT clause
    const selectList: string[] = [];
    for (const field of this._selectFields) {
      if (field.alias) {
        selectList.push(`${field.sql} AS ${quoteIdentifier(field.alias)}`);
      } else {
        selectList.push(field.sql);
      }
    }
    let sql = `SELECT ${selectList.join(', ')}`;

    // Build FROM clause with optional table alias
    if (this._tableName !== null) {
      if (this._tableAlias) {
        sql += ` FROM ${quoteIdentifier(this._tableName)} ${quoteIdentifier(this._tableAlias)}`;
      } else {
        sql += ` FROM ${quoteIdentifier(this._tableName)}`;
      }
    }

    // Add JOIN clauses
    for (const joinClause of this._joins) {
      sql += ` ${joinClause.joinType} JOIN ${quoteIdentifier(joinClause.tableName)}`;
      if (joinClause.tableAlias) {
        sql += ` ${quoteIdentifier(joinClause.tableAlias)}`;
      }
      if (joinClause.condition) {
        sql += ` ON ${joinClause.condition}`;
      }
    }

    // Add WHERE clause
    if (this._filters.length > 0) {
      for (let i = 0; i < this._filters.length; i++) {
        if (i === 0) {
          sql += ' WHERE ';
        } else {
          sql += ` ${this._filters[i].operator} `;
        }
        sql += this._filters[i].sql;
      }
    }

    // Add GROUP BY clause
    if (this._groupBy !== null) {
      sql += ` GROUP BY ${this._groupBy}`;
    }

    // Add ORDER BY clause
    if (this._orderBy !== null) {
      sql += ` ORDER BY ${this._orderBy}`;
      if (this._sortOrder.toUpperCase() === 'DESC') {
        sql += ' DESC';
      } else {
        sql += ' ASC';
      }
    }

    // Add LIMIT
    if (this._limit !== null) {
      sql += ` LIMIT ${this._limit}`;
    }

    // Add OFFSET
    if (this._offset !== null) {
      sql += ` OFFSET ${this._offset}`;
    }

    // If distance filter is set, wrap the query in a subquery
    if (this._distanceFilter !== null) {
      if (this._distanceColumn === null) {
        throw new SqlError('Distance column is required when using distance filter');
      }
      // Wrap the current query in a subquery and apply distance filter
      sql = `SELECT * FROM (${sql}) WHERE ${quoteIdentifier(this._distanceColumn)} ${this._distanceFilter}`;
    }

    // Add semicolon
    sql += ';';

    return sql;
  }

  /**
   * Generate SQL query and return as string.
   *
   * @returns The SQL query string
   */
  toString(): string {
    return this._generateSql();
  }

  /**
   * Execute the query without return results.
   */
  async submit(): Promise<void> {
    const sql = this._generateSql();
    await this._connection.execute(sql);
    this._resColumns = this._connection.getResultColumns();
  }

  /**
   * Execute the query and return one result.
   *
   * @returns Single row as object or null
   */
  async fetchone(): Promise<Record<string, unknown> | null> {
    const sql = this._generateSql();
    const res = await this._connection.fetchone(sql);
    this._resColumns = this._connection.getResultColumns();
    return res;
  }

  /**
   * Execute the query and return all results.
   *
   * @returns List of all rows as objects
   */
  async fetchall(): Promise<Record<string, unknown>[]> {
    const sql = this._generateSql();
    const res = await this._connection.fetchall(sql);
    this._resColumns = this._connection.getResultColumns();
    return res;
  }

  /**
   * Execute the query and return a number of results.
   *
   * @param size - Number of results to return
   * @returns List of rows as objects
   */
  async fetchmany(size?: number): Promise<Record<string, unknown>[]> {
    const sql = this._generateSql();
    const res = await this._connection.fetchmany(sql, undefined, size);
    this._resColumns = this._connection.getResultColumns();
    return res;
  }

  /**
   * Execute the query and return explain results.
   *
   * @returns List of explain result rows
   */
  async explain(): Promise<Record<string, unknown>[]> {
    const sql = `EXPLAIN ${this._generateSql()}`;
    return await this._connection.fetchall(sql);
  }

  /**
   * Execute the query and return explain analyze results.
   *
   * @returns List of explain analyze result rows
   */
  async explainAnalyze(): Promise<Record<string, unknown>[]> {
    const sql = `EXPLAIN ANALYZE ${this._generateSql()}`;
    return await this._connection.fetchall(sql);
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
