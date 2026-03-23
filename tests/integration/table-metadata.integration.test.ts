/**
 * Integration tests for table metadata, advanced update, text index operations,
 * and database cache behavior.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Client } from '../../src';
import type { HoloTable, FilterParams } from '../../src';
import { FilterExpression } from '../../src/backend/filter';
import {
  shouldSkipIntegrationTests,
  generateTableName,
  createTestClient,
  cleanupTables,
  TestUtils,
} from './setup';

describe.skipIf(shouldSkipIntegrationTests())('Table Metadata Integration Tests', () => {
  let client: Client;
  let tableName: string;
  let table: HoloTable;
  const allTableNames: string[] = [];

  beforeAll(async () => {
    client = await createTestClient();
    tableName = generateTableName('meta_main');
    allTableNames.push(tableName);

    await client.execute(
      `CREATE TABLE IF NOT EXISTS ${tableName} (
        id INT PRIMARY KEY,
        name TEXT,
        age INT,
        city TEXT
      );`,
      false,
    );

    table = await client.openTable(tableName);
  });

  afterAll(async () => {
    await cleanupTables(client, allTableNames);
    await client.disconnect();
  });

  beforeEach(async () => {
    await table.truncate();
  });

  // ===========================================================================
  // Table property accessors
  // ===========================================================================

  describe('Table property accessors', () => {
    it('should return table name via getName()', () => {
      expect(table.getName()).toBe(tableName);
    });

    it('should return null alias via getAlias() when not set', () => {
      expect(table.getAlias()).toBeNull();
    });

    it('should return connection via getConnection()', () => {
      const conn = table.getConnection();
      expect(conn).toBeDefined();
      expect(conn.getConfig()).toBeDefined();
    });

    it('should return alias after openTable with alias', async () => {
      const aliasTableName = generateTableName('meta_alias');
      allTableNames.push(aliasTableName);

      await client.execute(
        `CREATE TABLE IF NOT EXISTS ${aliasTableName} (id INT PRIMARY KEY, name TEXT);`,
        false,
      );

      const aliasedTable = await client.openTable(aliasTableName, 'my_alias');
      expect(aliasedTable.getAlias()).toBe('my_alias');
    });
  });

  // ===========================================================================
  // setTableAlias and buildQuery
  // ===========================================================================

  describe('Table.setTableAlias() and buildQuery()', () => {
    it('should set alias and return QueryBuilder', async () => {
      await table.insertOne([1, 'Alice', 25, 'New York']);

      const qb = table.setTableAlias('t');
      expect(qb).toBeDefined();

      // The returned QueryBuilder should be usable
      const results = await qb.select('*').fetchall();
      expect(results.length).toBeGreaterThanOrEqual(1);
    });

    it('should build QueryBuilder for this table', async () => {
      await table.insertOne([1, 'Alice', 25, 'New York']);

      const qb = table.buildQuery();
      const results = await qb.select('*').fetchall();
      expect(results.length).toBeGreaterThanOrEqual(1);
    });
  });

  // ===========================================================================
  // Table metadata methods
  // ===========================================================================

  describe('Table metadata methods', () => {
    it('should return column names via getColumnNames()', async () => {
      const columns = await table.getColumnNames();
      expect(columns).toContain('id');
      expect(columns).toContain('name');
      expect(columns).toContain('age');
      expect(columns).toContain('city');
      expect(columns).toHaveLength(4);
    });

    it('should return cached column names on second call', async () => {
      const columns1 = await table.getColumnNames();
      const columns2 = await table.getColumnNames();
      expect(columns1).toEqual(columns2);
    });

    it('should return primary keys via getPrimaryKeys()', async () => {
      const keys = await table.getPrimaryKeys();
      expect(keys).toContain('id');
      expect(keys).toHaveLength(1);
    });

    it('should return table schema via getTableSchema()', async () => {
      const schema = await table.getTableSchema();
      expect(schema.length).toBeGreaterThanOrEqual(4);

      const idCol = schema.find((col) => col['column_name'] === 'id');
      expect(idCol).toBeDefined();
      expect(idCol!['data_type']).toBe('integer');

      const nameCol = schema.find((col) => col['column_name'] === 'name');
      expect(nameCol).toBeDefined();
      expect(nameCol!['data_type']).toBe('text');
    });
  });

  // ===========================================================================
  // Table.drop()
  // ===========================================================================

  describe('Table.drop()', () => {
    it('should drop table directly', async () => {
      const dropTableName = generateTableName('meta_drop');
      // Don't add to allTableNames since it will be dropped

      await client.execute(
        `CREATE TABLE IF NOT EXISTS ${dropTableName} (id INT PRIMARY KEY);`,
        false,
      );

      const dropTable = await client.openTable(dropTableName);
      await dropTable.drop();

      const exists = await client.checkTableExist(dropTableName);
      expect(exists).toBe(false);
    });
  });

  // ===========================================================================
  // Table.update() advanced
  // ===========================================================================

  describe('Table.update() advanced', () => {
    beforeEach(async () => {
      await table.insertMulti([
        [1, 'Alice', 25, 'New York'],
        [2, 'Bob', 30, 'Boston'],
      ]);
    });

    it('should update with explicit tableAlias parameter', async () => {
      await table.update(
        ['name'],
        ['Updated'],
        't',
        undefined,
        undefined,
        '"t"."id" = 1',
      );

      const result = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(result.name).toBe('Updated');
    });

    it('should update using table own alias', async () => {
      // Open table with alias
      const aliasedTable = await client.openTable(tableName, 'tbl');

      await aliasedTable.update(
        ['name'],
        ['AliasUpdated'],
        undefined,
        undefined,
        undefined,
        '"tbl"."id" = 2',
      );

      const result = (await table.getByKey('id', 2).fetchone()) as Record<string, unknown>;
      expect(result.name).toBe('AliasUpdated');
    });

    it('should update with FROM clause', async () => {
      const srcName = generateTableName('meta_upd_src');
      allTableNames.push(srcName);

      await client.execute(
        `CREATE TABLE IF NOT EXISTS ${srcName} (
          id INT PRIMARY KEY,
          new_name TEXT
        );`,
        false,
      );

      const src = await client.openTable(srcName);
      await src.insertOne([1, 'FromUpdated']);

      await table.update(
        ['name'],
        ['FromUpdated'],
        't',
        srcName,
        's',
        `"t"."id" = "s"."id"`,
      );

      const result = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(result.name).toBe('FromUpdated');
    });

    it('should update with FilterExpression condition', async () => {
      const filter = new FilterExpression('id = 1');

      await table.update(['name'], ['FilterUpdated'], undefined, undefined, undefined, filter);

      const result = (await table.getByKey('id', 1).fetchone()) as Record<string, unknown>;
      expect(result.name).toBe('FilterUpdated');
    });
  });

  // ===========================================================================
  // Text index advanced
  // ===========================================================================

  describe('Text index advanced', () => {
    let textTableName: string;
    let textTable: HoloTable;
    let indexName: string;

    beforeAll(async () => {
      textTableName = generateTableName('meta_txtidx');
      allTableNames.push(textTableName);
      indexName = generateTableName('idx_meta_txt');

      await client.execute(
        `CREATE TABLE IF NOT EXISTS ${textTableName} (
          id INT PRIMARY KEY,
          content TEXT
        );`,
        false,
      );

      textTable = await client.openTable(textTableName);
    });

    it('should create index with tokenizer + filter params', async () => {
      const filterParams = new Map<string, boolean | string | number | string[]>();
      filterParams.set('lowercase', true);

      await textTable.createTextIndex(
        indexName,
        'content',
        'standard',
        { max_token_length: 255 },
        filterParams as FilterParams,
      );

      // Verify index was created by checking properties
      const props = await textTable.getIndexProperties();
      expect(props.length).toBeGreaterThan(0);
    });

    it('should set text index with params', async () => {
      await textTable.setTextIndex(indexName, 'standard', { max_token_length: 128 });

      // Verify index still exists
      const props = await textTable.getIndexProperties();
      expect(props.length).toBeGreaterThan(0);
    });

    it('should reset text index with onlyResetAnalyzerParams=true', async () => {
      await textTable.resetTextIndex(indexName, true);

      // Verify index still exists after reset
      const props = await textTable.getIndexProperties();
      expect(props.length).toBeGreaterThan(0);
    });

    it('should drop text index', async () => {
      await textTable.dropTextIndex(indexName);

      // After dropping, index properties may be empty for this table
      // We just verify no error is thrown
    });

    it('should get index properties with specific options', async () => {
      // Create a fresh index for this test
      const idxName2 = generateTableName('idx_meta_opts');
      await textTable.createTextIndex(idxName2, 'content', 'standard');

      const props = await textTable.getIndexProperties({
        returnIndexId: false,
        returnTableNamespace: false,
        returnTableName: true,
        returnIndexName: true,
        returnPropertyKey: true,
        returnPropertyValue: true,
      });

      if (props.length > 0) {
        expect(props[0]).not.toHaveProperty('index_id');
        expect(props[0]).not.toHaveProperty('table_namespace');
        expect(props[0]).toHaveProperty('table_name');
        expect(props[0]).toHaveProperty('index_name');
      }

      // Cleanup
      await textTable.dropTextIndex(idxName2);
    });
  });

  // ===========================================================================
  // loadColumnDistanceMethod
  // ===========================================================================

  describe('loadColumnDistanceMethod()', () => {
    let vecTableName: string;
    let vecTable: HoloTable;

    beforeAll(async () => {
      vecTableName = generateTableName('meta_vec');
      allTableNames.push(vecTableName);

      await client.execute(
        `CREATE TABLE IF NOT EXISTS ${vecTableName} (
          id BIGINT PRIMARY KEY,
          feature FLOAT4[] CHECK (array_ndims(feature) = 1 AND array_length(feature, 1) = 4),
          name TEXT
        );`,
        false,
      );

      vecTable = await client.openTable(vecTableName);

      // Set vector index
      await vecTable.setVectorIndex('feature', 'Cosine', 'rabitq', 64, 400, true);
      await TestUtils.sleep(2000);
    });

    it('should load and cache distance method', async () => {
      const distMethod = await vecTable.loadColumnDistanceMethod('feature');
      expect(distMethod).toBe('Cosine');
    });
  });

  // ===========================================================================
  // Database cache behavior
  // ===========================================================================

  describe('Database cache behavior', () => {
    it('should cache table with alias key', async () => {
      const cacheTableName = generateTableName('meta_cache');
      allTableNames.push(cacheTableName);

      await client.execute(
        `CREATE TABLE IF NOT EXISTS ${cacheTableName} (id INT PRIMARY KEY);`,
        false,
      );

      // Open with alias
      const t1 = await client.openTable(cacheTableName, 'alias1');
      // Open again with same alias - should return cached
      const t2 = await client.openTable(cacheTableName, 'alias1');

      expect(t1.getName()).toBe(t2.getName());
      expect(t1.getAlias()).toBe(t2.getAlias());
    });

    it('should clear aliased cache on dropTable', async () => {
      const dropCacheTableName = generateTableName('meta_dcache');
      // Don't add to allTableNames since it will be dropped

      await client.execute(
        `CREATE TABLE IF NOT EXISTS ${dropCacheTableName} (id INT PRIMARY KEY);`,
        false,
      );

      // Open with alias to populate cache
      await client.openTable(dropCacheTableName, 'drop_alias');

      // Drop - should clear cache including aliased entries
      await client.dropTable(dropCacheTableName);

      // Verify table is gone
      const exists = await client.checkTableExist(dropCacheTableName);
      expect(exists).toBe(false);
    });
  });
});
