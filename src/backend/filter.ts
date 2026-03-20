/**
 * Filter module for Holo Search SDK.
 *
 * Provides filter expression classes for building complex query conditions.
 */

import { SqlError } from '../exceptions';
import type {
  TextSearchModeType,
  TextSearchOperatorType,
  TokenizerType,
} from '../types';
import { buildTextSearchSql, type FilterParams, type TokenizerParams, type TextSearchOptions } from './utils/sql-utils';

// =============================================================================
// Logical Operator Enum
// =============================================================================

/**
 * Logical operators for query conditions.
 */
export enum LogicalOperator {
  AND = 'AND',
  OR = 'OR',
}

// =============================================================================
// FilterExpression Class
// =============================================================================

/**
 * Represents a filter expression that can contain logical operations.
 *
 * Unlike Python, TypeScript doesn't support operator overloading, so we use methods:
 * - `.and(other)` instead of `&`
 * - `.or(other)` instead of `|`
 * - `.not()` instead of `~`
 *
 * @example
 * // Basic usage
 * const filter = new FilterExpression("age > 18");
 *
 * // Combining filters
 * const combined = filter.and(new FilterExpression("status = 'active'"));
 *
 * // Negation
 * const notDeleted = new FilterExpression("deleted = true").not();
 */
export class FilterExpression {
  /** The SQL condition string */
  public condition: string | null;
  /** The logical operator for combining expressions */
  public operator: LogicalOperator | null = null;
  /** Left side of a combined expression */
  public left: FilterExpression | null = null;
  /** Right side of a combined expression */
  public right: FilterExpression | null = null;
  /** Whether the expression is negated */
  public isNegated: boolean = false;

  /**
   * Initialize with a single condition.
   *
   * @param condition - The SQL condition string
   */
  constructor(condition: string) {
    // Only set condition if it's not empty
    this.condition = condition || null;
  }

  /**
   * Combine with AND operator.
   *
   * @param other - The other filter expression to combine with
   * @returns A new FilterExpression representing the AND combination
   *
   * @example
   * const filter = Filter("age > 18").and(Filter("status = 'active'"));
   */
  and(other: FilterExpression): FilterExpression {
    const result = new FilterExpression('');
    result.operator = LogicalOperator.AND;
    result.left = this;
    result.right = other;
    result.condition = null;
    return result;
  }

  /**
   * Combine with OR operator.
   *
   * @param other - The other filter expression to combine with
   * @returns A new FilterExpression representing the OR combination
   *
   * @example
   * const filter = Filter("premium = true").or(Filter("vip = true"));
   */
  or(other: FilterExpression): FilterExpression {
    const result = new FilterExpression('');
    result.operator = LogicalOperator.OR;
    result.left = this;
    result.right = other;
    result.condition = null;
    return result;
  }

  /**
   * Apply NOT operator.
   *
   * @returns A new FilterExpression with negation applied
   *
   * @example
   * const filter = Filter("deleted = true").not();
   */
  not(): FilterExpression {
    const result = new FilterExpression('');
    result.condition = this.condition;
    result.operator = this.operator;
    result.left = this.left;
    result.right = this.right;
    result.isNegated = !this.isNegated;
    return result;
  }

  /**
   * Convert the expression to SQL string.
   *
   * @returns The SQL representation of this filter expression
   *
   * @example
   * const filter = Filter("age > 18").and(Filter("status = 'active'"));
   * filter.toSql(); // returns "(age > 18) AND (status = 'active')"
   */
  toSql(): string {
    let sql: string;

    if (this.condition !== null) {
      // Simple condition
      sql = this.condition;
    } else if (this.operator !== null && this.left !== null && this.right !== null) {
      // Complex expression with operator
      const leftSql = this.left.toSql();
      const rightSql = this.right.toSql();

      // Wrap in parentheses for proper precedence
      sql = `(${leftSql}) ${this.operator} (${rightSql})`;
    } else {
      // Fallback for empty conditions
      sql = '1=1';
    }

    if (this.isNegated) {
      sql = `NOT (${sql})`;
    }

    return sql;
  }

  /**
   * Returns a string representation for debugging.
   *
   * @returns Debug string representation
   */
  toString(): string {
    return `FilterExpression(${this.toSql()})`;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * A convenient wrapper for creating FilterExpression.
 * Supports all logical methods (and, or, not) for easy combination.
 *
 * @param condition - The SQL condition string
 * @returns A new FilterExpression instance
 *
 * @example
 * query.where(Filter("age > 18").and(Filter("status = 'active'")));
 * query.where(Filter("premium = true").or(Filter("vip = true")));
 * query.where(Filter("deleted = true").not());
 */
export function Filter(condition: string): FilterExpression {
  return new FilterExpression(condition);
}

/**
 * Creates an AND filter from multiple conditions.
 *
 * @param conditions - The conditions to combine with AND
 * @returns A FilterExpression combining all conditions with AND
 * @throws SqlError if no conditions are provided
 *
 * @example
 * query.where(AndFilter("age > 18", "status = 'active'"));
 * query.where(AndFilter(Filter("category = 'books'"), Filter("price < 100")));
 */
export function AndFilter(
  ...conditions: (string | FilterExpression)[]
): FilterExpression {
  if (conditions.length === 0) {
    throw new SqlError('At least one condition is required for AndFilter');
  }

  let result: FilterExpression =
    conditions[0] instanceof FilterExpression
      ? conditions[0]
      : new FilterExpression(conditions[0]);

  for (let i = 1; i < conditions.length; i++) {
    const condition = conditions[i];
    const filterExpr =
      condition instanceof FilterExpression
        ? condition
        : new FilterExpression(condition);
    result = result.and(filterExpr);
  }

  return result;
}

/**
 * Creates an OR filter from multiple conditions.
 *
 * @param conditions - The conditions to combine with OR
 * @returns A FilterExpression combining all conditions with OR
 * @throws SqlError if no conditions are provided
 *
 * @example
 * query.where(OrFilter("category = 'premium'", "vip = true"));
 * query.where(OrFilter(Filter("discount > 0.5"), Filter("member = true")));
 */
export function OrFilter(
  ...conditions: (string | FilterExpression)[]
): FilterExpression {
  if (conditions.length === 0) {
    throw new SqlError('At least one condition is required for OrFilter');
  }

  let result: FilterExpression =
    conditions[0] instanceof FilterExpression
      ? conditions[0]
      : new FilterExpression(conditions[0]);

  for (let i = 1; i < conditions.length; i++) {
    const condition = conditions[i];
    const filterExpr =
      condition instanceof FilterExpression
        ? condition
        : new FilterExpression(condition);
    result = result.or(filterExpr);
  }

  return result;
}

/**
 * Creates a NOT filter from a condition.
 *
 * @param condition - The condition to negate
 * @returns A FilterExpression with NOT applied
 *
 * @example
 * query.where(NotFilter("deleted = true"));
 * query.where(NotFilter(Filter("banned = true")));
 */
export function NotFilter(condition: string | FilterExpression): FilterExpression {
  const filterExpr =
    condition instanceof FilterExpression
      ? condition
      : new FilterExpression(condition);
  return filterExpr.not();
}

// =============================================================================
// TextSearchFilter Options Interface
// =============================================================================

/**
 * Options for TextSearchFilter.
 */
export interface TextSearchFilterOptions {
  /** Search mode */
  mode?: TextSearchModeType;
  /** Search operator (AND/OR) */
  operator?: TextSearchOperatorType;
  /** Tokenizer type */
  tokenizer?: TokenizerType;
  /** Tokenizer parameters */
  tokenizerParams?: TokenizerParams;
  /** Filter parameters */
  filterParams?: FilterParams;
  /** Additional search options */
  searchOptions?: TextSearchOptions;
}

/**
 * Creates a text search filter.
 *
 * @param column - Column to search
 * @param expression - Text to search for
 * @param minThreshold - Minimum score threshold. Only results with score > minThreshold (exclusive) will be returned. Defaults to 0.
 * @param options - Optional text search options
 * @returns A FilterExpression for text search
 *
 * @example
 * // Basic text search filter
 * query.where(TextSearchFilter("content", "hello world", 0.5));
 *
 * // With options
 * query.where(TextSearchFilter("content", "hello world", 0.5, {
 *   mode: "match",
 *   operator: "AND",
 *   tokenizer: "jieba"
 * }));
 */
export function TextSearchFilter(
  column: string,
  expression: string,
  minThreshold: number = 0,
  options?: TextSearchFilterOptions
): FilterExpression {
  const textSearchClause = buildTextSearchSql({
    column,
    expression,
    mode: options?.mode,
    operator: options?.operator,
    tokenizer: options?.tokenizer,
    tokenizerParams: options?.tokenizerParams,
    filterParams: options?.filterParams,
    searchOptions: options?.searchOptions,
  });

  return new FilterExpression(`${textSearchClause} > ${minThreshold}`);
}
