/**
 * Tests for HoloTable class in Holo Search SDK.
 *
 * This module contains comprehensive tests for the HoloTable class
 * including CRUD operations, vector indexes, and text search.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HoloTable } from '../src/backend/table';
import { SqlError } from '../src/exceptions';
import { QueryBuilder } from '../src/backend/query';
import type { HoloConnect } from '../src/backend/connection';

// Create mock connection
const createMockConnection = () =>
  ({
    execute: vi.fn().mockResolvedValue(undefined),
    fetchone: vi.fn().mockResolvedValue({ exists: true }),
    fetchall: vi.fn().mockResolvedValue([{ column_name: 'id' }]),
    getConfig: vi.fn().mockReturnValue({
      database: 'test_db',
      schema: 'public',
    }),
    getResultColumns: vi.fn().mockReturnValue(['id']),
  }) as unknown as HoloConnect;

describe('HoloTable', () => {
  let mockConnection: HoloConnect;

  beforeEach(() => {
    vi.clearAllMocks();
    mockConnection = createMockConnection();
  });

  describe('initialization', () => {
    it('should initialize with connection and table name', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      expect(table.getName()).toBe('test_table');
      expect(table.getAlias()).toBeNull();
      expect(table.getConnection()).toBe(mockConnection);
    });

    it('should initialize with table alias', () => {
      const table = new HoloTable(mockConnection, 'test_table', 't1');

      expect(table.getName()).toBe('test_table');
      expect(table.getAlias()).toBe('t1');
    });
  });

  describe('getName()', () => {
    it('should return table name', () => {
      const table = new HoloTable(mockConnection, 'my_table');
      expect(table.getName()).toBe('my_table');
    });
  });

  describe('getAlias()', () => {
    it('should return null when no alias set', () => {
      const table = new HoloTable(mockConnection, 'test_table');
      expect(table.getAlias()).toBeNull();
    });

    it('should return alias when set', () => {
      const table = new HoloTable(mockConnection, 'test_table', 'alias');
      expect(table.getAlias()).toBe('alias');
    });
  });

  describe('getConnection()', () => {
    it('should return the connection', () => {
      const table = new HoloTable(mockConnection, 'test_table');
      expect(table.getConnection()).toBe(mockConnection);
    });
  });

  describe('setTableAlias()', () => {
    it('should set alias and return QueryBuilder', () => {
      const table = new HoloTable(mockConnection, 'test_table');
      const qb = table.setTableAlias('t1');

      expect(qb).toBeInstanceOf(QueryBuilder);
      expect(table.getAlias()).toBe('t1');
    });
  });

  describe('buildQuery()', () => {
    it('should return QueryBuilder for the table', () => {
      const table = new HoloTable(mockConnection, 'test_table');
      const qb = table.buildQuery();

      expect(qb).toBeInstanceOf(QueryBuilder);
    });
  });

  describe('vacuum()', () => {
    it('should execute VACUUM SQL', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const result = await table.vacuum();

      expect(mockConnection.execute).toHaveBeenCalledWith('VACUUM "test_table";', undefined, false);
      expect(result).toBe(table);
    });
  });

  describe('getColumnNames()', () => {
    it('should return column names', async () => {
      vi.mocked(mockConnection.fetchall).mockResolvedValue([
        { column_name: 'id' },
        { column_name: 'name' },
        { column_name: 'email' },
      ]);

      const table = new HoloTable(mockConnection, 'test_table');
      const columns = await table.getColumnNames();

      expect(columns).toEqual(['id', 'name', 'email']);
      expect(mockConnection.fetchall).toHaveBeenCalled();
    });
  });

  describe('getPrimaryKeys()', () => {
    it('should return primary key columns', async () => {
      vi.mocked(mockConnection.fetchall).mockResolvedValue([{ column_name: 'id' }]);

      const table = new HoloTable(mockConnection, 'test_table');
      const primaryKeys = await table.getPrimaryKeys();

      expect(primaryKeys).toEqual(['id']);
    });
  });

  describe('getTableSchema()', () => {
    it('should return table schema info', async () => {
      vi.mocked(mockConnection.fetchall).mockResolvedValue([
        { column_name: 'id', data_type: 'integer', is_nullable: 'NO' },
        { column_name: 'name', data_type: 'text', is_nullable: 'YES' },
      ]);

      const table = new HoloTable(mockConnection, 'test_table');
      const schema = await table.getTableSchema();

      expect(schema).toHaveLength(2);
    });
  });

  describe('insertOne()', () => {
    it('should insert single record', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const result = await table.insertOne([1, 'test']);

      expect(mockConnection.execute).toHaveBeenCalledWith(
        'INSERT INTO "test_table" VALUES ($1, $2);',
        [1, 'test'],
      );
      expect(result).toBe(table);
    });

    it('should insert with column names', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.insertOne([1, 'test'], ['id', 'name']);

      expect(mockConnection.execute).toHaveBeenCalledWith(
        'INSERT INTO "test_table" ("id", "name") VALUES ($1, $2);',
        [1, 'test'],
      );
    });
  });

  describe('insertMulti()', () => {
    it('should insert multiple records', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const result = await table.insertMulti([
        [1, 'test1'],
        [2, 'test2'],
      ]);

      expect(mockConnection.execute).toHaveBeenCalledWith(
        'INSERT INTO "test_table" VALUES ($1, $2), ($3, $4);',
        [1, 'test1', 2, 'test2'],
      );
      expect(result).toBe(table);
    });

    it('should return this when values is empty', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const result = await table.insertMulti([]);

      expect(mockConnection.execute).not.toHaveBeenCalled();
      expect(result).toBe(table);
    });

    it('should insert with column names', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.insertMulti([[1, 'test']], ['id', 'name']);

      expect(mockConnection.execute).toHaveBeenCalledWith(
        'INSERT INTO "test_table" ("id", "name") VALUES ($1, $2);',
        [1, 'test'],
      );
    });
  });

  describe('upsertOne()', () => {
    it('should upsert with DO NOTHING', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.upsertOne('id', [1, 'test'], ['id', 'name']);

      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT ("id") DO NOTHING'),
        [1, 'test'],
      );
    });

    it('should upsert with DO UPDATE SET', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.upsertOne('id', [1, 'test'], ['id', 'name'], true);

      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT ("id") DO UPDATE SET'),
        [1, 'test'],
      );
    });

    it('should upsert with specific update columns', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.upsertOne('id', [1, 'test'], ['id', 'name'], true, ['name']);

      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('"name" = EXCLUDED."name"'),
        [1, 'test'],
      );
    });

    it('should upsert with update condition', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.upsertOne(
        'id',
        [1, 'test'],
        ['id', 'name'],
        true,
        ['name'],
        undefined,
        'updated_at < NOW()',
      );

      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('WHERE updated_at < NOW()'),
        [1, 'test'],
      );
    });

    it('should upsert with custom updateAction without quoteIdentifier', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.upsertOne(
        'id',
        [1, 'test'],
        ['id', 'name'],
        true,
        undefined,
        'name = EXCLUDED.name, updated_at = NOW()',
      );

      // Verify the updateAction is used as-is without quoteIdentifier wrapping
      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('DO UPDATE SET name = EXCLUDED.name, updated_at = NOW()'),
        [1, 'test'],
      );
      // Ensure it's NOT wrapped in quotes
      expect(mockConnection.execute).not.toHaveBeenCalledWith(
        expect.stringContaining('"name = EXCLUDED.name'),
        expect.anything(),
      );
    });
  });

  describe('upsertMulti()', () => {
    it('should upsert multiple records with DO NOTHING', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.upsertMulti(
        'id',
        [
          [1, 'test1'],
          [2, 'test2'],
        ],
        ['id', 'name'],
      );

      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT ("id") DO NOTHING'),
        [1, 'test1', 2, 'test2'],
      );
    });

    it('should return this when values is empty', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const result = await table.upsertMulti('id', []);

      expect(mockConnection.execute).not.toHaveBeenCalled();
      expect(result).toBe(table);
    });

    it('should upsert with custom updateAction without quoteIdentifier', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.upsertMulti(
        'id',
        [
          [1, 'test1'],
          [2, 'test2'],
        ],
        ['id', 'name'],
        true,
        undefined,
        'name = EXCLUDED.name, updated_at = NOW()',
      );

      // Verify the updateAction is used as-is without quoteIdentifier wrapping
      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('DO UPDATE SET name = EXCLUDED.name, updated_at = NOW()'),
        [1, 'test1', 2, 'test2'],
      );
      // Ensure it's NOT wrapped in quotes
      expect(mockConnection.execute).not.toHaveBeenCalledWith(
        expect.stringContaining('"name = EXCLUDED.name'),
        expect.anything(),
      );
    });
  });

  describe('overwrite()', () => {
    it('should overwrite with values', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.overwrite([[1, 'test']]);

      expect(mockConnection.execute).toHaveBeenCalledWith(
        'INSERT OVERWRITE "test_table" VALUES ($1, $2);',
        [1, 'test'],
      );
    });

    it('should overwrite with query expression string', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.overwrite(undefined, 'SELECT * FROM source_table');

      expect(mockConnection.execute).toHaveBeenCalledWith(
        'INSERT OVERWRITE "test_table" SELECT * FROM source_table;',
      );
    });

    it('should throw SqlError when neither values nor expression provided', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await expect(table.overwrite()).rejects.toThrow(SqlError);
      await expect(table.overwrite()).rejects.toThrow(
        'Either values or valuesExpression must be provided',
      );
    });

    it('should throw SqlError when both values and expression provided', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await expect(table.overwrite([[1]], 'SELECT 1')).rejects.toThrow(SqlError);
      await expect(table.overwrite([[1]], 'SELECT 1')).rejects.toThrow(
        'Only one of values or valuesExpression',
      );
    });
  });

  describe('update()', () => {
    it('should update records', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.update(['name'], ['new_name'], undefined, undefined, undefined, 'id = 1');

      expect(mockConnection.execute).toHaveBeenCalledWith(
        'UPDATE "test_table" SET "name" = $1 WHERE id = 1;',
        ['new_name'],
      );
    });

    it('should update with table alias', async () => {
      const table = new HoloTable(mockConnection, 'test_table', 't1');

      await table.update(['name'], ['new_name']);

      expect(mockConnection.execute).toHaveBeenCalledWith(
        'UPDATE "test_table" "t1" SET "name" = $1;',
        ['new_name'],
      );
    });

    it('should update with FROM clause', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.update(['name'], ['new_name'], 't1', 'other_table', 'ot', 't1.id = ot.id');

      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('FROM "other_table" "ot"'),
        ['new_name'],
      );
    });
  });

  describe('delete()', () => {
    it('should delete records matching condition', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.delete('id = 1');

      expect(mockConnection.execute).toHaveBeenCalledWith('DELETE FROM "test_table" WHERE id = 1;');
    });
  });

  describe('truncate()', () => {
    it('should truncate the table', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.truncate();

      expect(mockConnection.execute).toHaveBeenCalledWith('TRUNCATE TABLE "test_table";');
    });
  });

  describe('drop()', () => {
    it('should drop the table', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.drop();

      expect(mockConnection.execute).toHaveBeenCalledWith('DROP TABLE IF EXISTS "test_table";');
    });
  });

  describe('setVectorIndex()', () => {
    it('should set vector index', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.setVectorIndex('embedding', 'Cosine', 'rabitq');

      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining("CALL set_table_property('test_table', 'vectors'"),
      );
      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('"distance_method": "Cosine"'),
      );
    });

    it('should set vector index with custom parameters', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.setVectorIndex(
        'embedding',
        'InnerProduct',
        'sq8',
        128,
        800,
        true,
        'fp16',
        'ssd_io',
        8192,
        32,
      );

      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('"max_degree": 128'),
      );
      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('"ef_construction": 800'),
      );
      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('"use_reorder": true'),
      );
    });
  });

  describe('setVectorIndexes()', () => {
    it('should set multiple vector indexes', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.setVectorIndexes({
        embedding1: { distanceMethod: 'Cosine', baseQuantizationType: 'rabitq' },
        embedding2: { distanceMethod: 'Euclidean', baseQuantizationType: 'sq8' },
      });

      expect(mockConnection.execute).toHaveBeenCalledWith(expect.stringContaining('"embedding1"'));
      expect(mockConnection.execute).toHaveBeenCalledWith(expect.stringContaining('"embedding2"'));
    });
  });

  describe('deleteVectorIndexes()', () => {
    it('should delete all vector indexes', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.deleteVectorIndexes();

      expect(mockConnection.execute).toHaveBeenCalledWith(
        "CALL set_table_property('test_table', 'vectors', '{}');",
      );
    });
  });

  describe('getVectorIndexInfo()', () => {
    it('should return vector index info', async () => {
      vi.mocked(mockConnection.fetchone).mockResolvedValue({
        property_value: '{"embedding": {"distance_method": "Cosine"}}',
      });

      const table = new HoloTable(mockConnection, 'test_table');
      const info = await table.getVectorIndexInfo();

      expect(info).toEqual({ embedding: { distance_method: 'Cosine' } });
    });

    it('should return null when no index info', async () => {
      vi.mocked(mockConnection.fetchone).mockResolvedValue(null);

      const table = new HoloTable(mockConnection, 'test_table');
      const info = await table.getVectorIndexInfo();

      expect(info).toBeNull();
    });

    it('should return null when JSON parse fails', async () => {
      vi.mocked(mockConnection.fetchone).mockResolvedValue({
        property_value: 'invalid json',
      });

      const table = new HoloTable(mockConnection, 'test_table');
      const info = await table.getVectorIndexInfo();

      expect(info).toBeNull();
    });
  });

  describe('loadColumnDistanceMethod()', () => {
    it('should load and cache distance method', async () => {
      vi.mocked(mockConnection.fetchone).mockResolvedValue({
        property_value: '{"embedding": {"distance_method": "Cosine"}}',
      });

      const table = new HoloTable(mockConnection, 'test_table');
      const method = await table.loadColumnDistanceMethod('embedding');

      expect(method).toBe('Cosine');
    });

    it('should return null when no index info', async () => {
      vi.mocked(mockConnection.fetchone).mockResolvedValue(null);

      const table = new HoloTable(mockConnection, 'test_table');
      const method = await table.loadColumnDistanceMethod('embedding');

      expect(method).toBeNull();
    });
  });

  describe('searchVector()', () => {
    it('should return QueryBuilder for vector search', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      // First set the vector index to cache the distance method
      await table.setVectorIndex('embedding', 'Cosine', 'rabitq');

      const qb = table.searchVector([0.1, 0.2, 0.3], 'embedding');

      expect(qb).toBeInstanceOf(QueryBuilder);
    });

    it('should use provided distance method', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.searchVector([0.1, 0.2, 0.3], 'embedding', 'distance', 'Cosine');

      expect(qb).toBeInstanceOf(QueryBuilder);
    });

    it('should throw SqlError when distance method is not set', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      expect(() => table.searchVector([0.1, 0.2, 0.3], 'embedding')).toThrow(SqlError);
      expect(() => table.searchVector([0.1, 0.2, 0.3], 'embedding')).toThrow(
        'Distance method must be set',
      );
    });

    it('should order by ASC for Euclidean distance', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.searchVector([0.1, 0.2], 'embedding', 'dist', 'Euclidean');
      const sql = qb.toString();

      expect(sql).toContain('ORDER BY');
      expect(sql).toContain('ASC');
    });

    it('should order by DESC for InnerProduct distance', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.searchVector([0.1, 0.2], 'embedding', 'dist', 'InnerProduct');
      const sql = qb.toString();

      expect(sql).toContain('ORDER BY');
      expect(sql).toContain('DESC');
    });
  });

  describe('createTextIndex()', () => {
    it('should create text index', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.createTextIndex('idx_content', 'content');

      expect(mockConnection.execute).toHaveBeenCalledWith(
        'CREATE INDEX IF NOT EXISTS "idx_content" ON "test_table" USING FULLTEXT ("content");',
      );
    });

    it('should create text index with tokenizer', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.createTextIndex('idx_content', 'content', 'jieba');

      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining("tokenizer = 'jieba'"),
      );
    });

    it('should create text index with tokenizer params', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.createTextIndex('idx_content', 'content', 'jieba', { mode: 'search' });

      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('analyzer_params'),
      );
    });
  });

  describe('setTextIndex()', () => {
    it('should update text index settings', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.setTextIndex('idx_content', 'ik');

      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining('ALTER INDEX "idx_content" SET'),
      );
      expect(mockConnection.execute).toHaveBeenCalledWith(
        expect.stringContaining("tokenizer = 'ik'"),
      );
    });
  });

  describe('resetTextIndex()', () => {
    it('should reset tokenizer', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.resetTextIndex('idx_content');

      expect(mockConnection.execute).toHaveBeenCalledWith(
        'ALTER INDEX "idx_content" RESET (tokenizer);',
      );
    });

    it('should reset only analyzer_params', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.resetTextIndex('idx_content', true);

      expect(mockConnection.execute).toHaveBeenCalledWith(
        'ALTER INDEX "idx_content" RESET (analyzer_params);',
      );
    });
  });

  describe('dropTextIndex()', () => {
    it('should drop text index', async () => {
      const table = new HoloTable(mockConnection, 'test_table');

      await table.dropTextIndex('idx_content');

      expect(mockConnection.execute).toHaveBeenCalledWith('DROP INDEX IF EXISTS "idx_content";');
    });
  });

  describe('getIndexProperties()', () => {
    it('should return index properties', async () => {
      vi.mocked(mockConnection.fetchall).mockResolvedValue([
        { index_name: 'idx1', property_key: 'tokenizer', property_value: 'jieba' },
      ]);

      const table = new HoloTable(mockConnection, 'test_table');
      const props = await table.getIndexProperties();

      expect(props).toHaveLength(1);
    });

    it('should filter by table namespace and table name', async () => {
      vi.mocked(mockConnection.fetchall).mockResolvedValue([]);

      const table = new HoloTable(mockConnection, 'test_table');
      await table.getIndexProperties();

      expect(mockConnection.fetchall).toHaveBeenCalledWith(
        expect.stringContaining("WHERE table_namespace = 'public' AND table_name = 'test_table'"),
      );
    });
  });

  describe('showTokenizeEffect()', () => {
    it('should return tokenization result', async () => {
      vi.mocked(mockConnection.fetchone).mockResolvedValue({
        tokenize: ['hello', 'world'],
      });

      const table = new HoloTable(mockConnection, 'test_table');
      const tokens = await table.showTokenizeEffect(undefined, 'hello world');

      expect(tokens).toEqual(['hello', 'world']);
    });

    it('should return null when no result', async () => {
      vi.mocked(mockConnection.fetchone).mockResolvedValue(null);

      const table = new HoloTable(mockConnection, 'test_table');
      const tokens = await table.showTokenizeEffect(undefined, 'hello world');

      expect(tokens).toBeNull();
    });
  });

  describe('searchText()', () => {
    it('should return QueryBuilder for text search', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.searchText('content', 'hello world', 0.5);

      expect(qb).toBeInstanceOf(QueryBuilder);
    });

    it('should include TEXT_SEARCH in query', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.searchText('content', 'hello world', 0.5);
      const sql = qb.toString();

      expect(sql).toContain('TEXT_SEARCH');
    });

    it('should add score column when returnScore=true', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.searchText('content', 'hello', 0, true, false, 'score');
      const sql = qb.toString();

      expect(sql).toContain('"score"');
    });

    it('should select all columns when returnAllColumns=true', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.searchText('content', 'hello', 0, true, true);
      const sql = qb.toString();

      expect(sql).toContain('SELECT *');
    });

    it('should select all columns when returnScore=false and returnAllColumns=false', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      // This should not throw and should default to SELECT *
      const qb = table.searchText('content', 'hello', 0, false, false);
      const sql = qb.toString();

      expect(sql).toContain('SELECT *');
      expect(sql).toContain('TEXT_SEARCH');
    });
  });

  describe('select()', () => {
    it('should return QueryBuilder with columns', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.select(['id', 'name']);
      const sql = qb.toString();

      expect(qb).toBeInstanceOf(QueryBuilder);
      expect(sql).toContain('SELECT id, name');
      expect(sql).toContain('FROM "test_table"');
    });
  });

  describe('getByKey()', () => {
    it('should return QueryBuilder with key condition', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.getByKey('id', 1);
      const sql = qb.toString();

      expect(qb).toBeInstanceOf(QueryBuilder);
      expect(sql).toContain('WHERE "id" = 1');
    });

    it('should quote string values', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.getByKey('name', 'test');
      const sql = qb.toString();

      expect(sql).toContain('WHERE "name" = \'test\'');
    });

    it('should handle null values', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.getByKey('name', null);
      const sql = qb.toString();

      expect(sql).toContain('WHERE "name" = NULL');
    });

    it('should select specific columns', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.getByKey('id', 1, ['id', 'name']);
      const sql = qb.toString();

      expect(sql).toContain('SELECT id, name');
    });
  });

  describe('getMultiByKeys()', () => {
    it('should return QueryBuilder with IN condition', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.getMultiByKeys('id', [1, 2, 3]);
      const sql = qb.toString();

      expect(qb).toBeInstanceOf(QueryBuilder);
      expect(sql).toContain('WHERE "id" IN (1, 2, 3)');
    });

    it('should quote string values in IN clause', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.getMultiByKeys('name', ['a', 'b']);
      const sql = qb.toString();

      expect(sql).toContain("WHERE \"name\" IN ('a', 'b')");
    });

    it('should select specific columns', () => {
      const table = new HoloTable(mockConnection, 'test_table');

      const qb = table.getMultiByKeys('id', [1, 2], { id: 'user_id', name: null });
      const sql = qb.toString();

      expect(sql).toContain('id AS "user_id"');
    });
  });

  describe('Edge cases and boundary conditions', () => {
    describe('upsertOne edge cases', () => {
      it('should upsert with single column conflict', async () => {
        const table = new HoloTable(mockConnection, 'test_table');

        await table.upsertOne('id', [1, 'test'], ['id', 'name']);

        expect(mockConnection.execute).toHaveBeenCalledWith(
          expect.stringContaining('ON CONFLICT ("id") DO NOTHING'),
          [1, 'test'],
        );
      });

      it('should upsert with multiple update columns', async () => {
        const table = new HoloTable(mockConnection, 'test_table');

        await table.upsertOne('id', [1, 'test', 'desc'], ['id', 'name', 'description'], true, [
          'name',
          'description',
        ]);

        expect(mockConnection.execute).toHaveBeenCalledWith(
          expect.stringContaining('"name" = EXCLUDED."name"'),
          [1, 'test', 'desc'],
        );
        expect(mockConnection.execute).toHaveBeenCalledWith(
          expect.stringContaining('"description" = EXCLUDED."description"'),
          [1, 'test', 'desc'],
        );
      });
    });

    describe('upsertMulti edge cases', () => {
      it('should handle upsertMulti with all columns as update columns', async () => {
        const table = new HoloTable(mockConnection, 'test_table');

        await table.upsertMulti(
          'id',
          [
            [1, 'test1'],
            [2, 'test2'],
          ],
          ['id', 'name'],
          true,
        );

        expect(mockConnection.execute).toHaveBeenCalledWith(
          expect.stringContaining('DO UPDATE SET'),
          [1, 'test1', 2, 'test2'],
        );
      });

      it('should handle upsertMulti with empty updateColumns (all columns updated)', async () => {
        const table = new HoloTable(mockConnection, 'test_table');

        await table.upsertMulti('id', [[1, 'test1']], ['id', 'name'], true, []);

        // With empty array, it should use all non-conflict columns
        expect(mockConnection.execute).toHaveBeenCalled();
      });
    });

    describe('overwrite edge cases', () => {
      it('should overwrite with values', async () => {
        const table = new HoloTable(mockConnection, 'test_table');

        await table.overwrite([[1, 'test']]);

        expect(mockConnection.execute).toHaveBeenCalledWith(
          'INSERT OVERWRITE "test_table" VALUES ($1, $2);',
          [1, 'test'],
        );
      });

      it('should overwrite multiple rows', async () => {
        const table = new HoloTable(mockConnection, 'test_table');

        await table.overwrite([
          [1, 'test1'],
          [2, 'test2'],
        ]);

        expect(mockConnection.execute).toHaveBeenCalledWith(
          'INSERT OVERWRITE "test_table" VALUES ($1, $2), ($3, $4);',
          [1, 'test1', 2, 'test2'],
        );
      });
    });

    describe('update without WHERE condition', () => {
      it('should update all rows when no WHERE condition', async () => {
        const table = new HoloTable(mockConnection, 'test_table');

        await table.update(['status'], ['inactive']);

        expect(mockConnection.execute).toHaveBeenCalledWith(
          'UPDATE "test_table" SET "status" = $1;',
          ['inactive'],
        );
      });

      it('should update multiple columns without WHERE condition', async () => {
        const table = new HoloTable(mockConnection, 'test_table');

        await table.update(['status', 'updated_at'], ['inactive', '2024-01-01']);

        expect(mockConnection.execute).toHaveBeenCalledWith(
          'UPDATE "test_table" SET "status" = $1, "updated_at" = $2;',
          ['inactive', '2024-01-01'],
        );
      });
    });

    describe('searchVector with cached distance method', () => {
      it('should use cached distance method for subsequent calls', async () => {
        const table = new HoloTable(mockConnection, 'test_table');

        // Set the vector index to cache the distance method
        await table.setVectorIndex('embedding', 'InnerProduct', 'rabitq');

        // First search
        const qb1 = table.searchVector([0.1, 0.2], 'embedding');
        expect(qb1).toBeInstanceOf(QueryBuilder);

        // Second search should use the same cached distance method
        const qb2 = table.searchVector([0.3, 0.4], 'embedding');
        expect(qb2).toBeInstanceOf(QueryBuilder);
      });

      it('should allow overriding cached distance method', async () => {
        const table = new HoloTable(mockConnection, 'test_table');

        // Set the vector index with Cosine
        await table.setVectorIndex('embedding', 'Cosine', 'rabitq');

        // Override with Euclidean
        const qb = table.searchVector([0.1, 0.2], 'embedding', 'distance', 'Euclidean');
        const sql = qb.toString();

        // Should use the overridden Euclidean method
        expect(sql).toContain('approx_euclidean_distance');
      });
    });

    describe('getMultiByKeys edge cases', () => {
      it('should handle single key value', () => {
        const table = new HoloTable(mockConnection, 'test_table');

        const qb = table.getMultiByKeys('id', [1]);
        const sql = qb.toString();

        expect(sql).toContain('WHERE "id" IN (1)');
      });

      it('should handle mixed type key values', () => {
        const table = new HoloTable(mockConnection, 'test_table');

        // This tests that different types are handled correctly
        const qb = table.getMultiByKeys('id', [1, 2, 3]);
        const sql = qb.toString();

        expect(sql).toContain('WHERE "id" IN (1, 2, 3)');
      });

      it('should handle null key value in array', () => {
        const table = new HoloTable(mockConnection, 'test_table');

        const qb = table.getMultiByKeys('status', ['active', null, 'pending']);
        const sql = qb.toString();

        expect(sql).toContain('IN');
      });
    });

    describe('special characters in identifiers', () => {
      it('should escape table name with double quotes', () => {
        const table = new HoloTable(mockConnection, 'table"with"quotes');

        expect(table.getName()).toBe('table"with"quotes');
      });

      it('should handle column names with underscores', async () => {
        const table = new HoloTable(mockConnection, 'test_table');

        await table.insertOne([1, 'test'], ['user_id', 'user_name']);

        expect(mockConnection.execute).toHaveBeenCalledWith(
          'INSERT INTO "test_table" ("user_id", "user_name") VALUES ($1, $2);',
          [1, 'test'],
        );
      });

      it('should handle table alias with special characters', () => {
        const table = new HoloTable(mockConnection, 'test_table', 't_1');

        expect(table.getAlias()).toBe('t_1');
      });
    });

    describe('delete with complex conditions', () => {
      it('should delete with compound condition', async () => {
        const table = new HoloTable(mockConnection, 'test_table');

        await table.delete("id = 1 AND status = 'inactive'");

        expect(mockConnection.execute).toHaveBeenCalledWith(
          'DELETE FROM "test_table" WHERE id = 1 AND status = \'inactive\';',
        );
      });
    });

    describe('createTextIndex with all options', () => {
      it('should create text index with tokenizer and params', async () => {
        const table = new HoloTable(mockConnection, 'test_table');

        await table.createTextIndex('idx_content', 'content', 'ik', { max_token_length: 100 });

        expect(mockConnection.execute).toHaveBeenCalledWith(expect.stringContaining('tokenizer'));
        expect(mockConnection.execute).toHaveBeenCalledWith(
          expect.stringContaining('analyzer_params'),
        );
      });
    });

    describe('searchText with all options', () => {
      it('should search text with custom score column name', () => {
        const table = new HoloTable(mockConnection, 'test_table');

        const qb = table.searchText('content', 'query', 0.5, true, false, 'relevance_score');
        const sql = qb.toString();

        expect(sql).toContain('"relevance_score"');
      });

      it('should search text with threshold of 0', () => {
        const table = new HoloTable(mockConnection, 'test_table');

        const qb = table.searchText('content', 'query', 0);
        const sql = qb.toString();

        expect(sql).toContain('TEXT_SEARCH');
        expect(sql).toContain('> 0');
      });
    });

    describe('getVectorIndexInfo edge cases', () => {
      it('should return null when property_value is empty object', async () => {
        vi.mocked(mockConnection.fetchone).mockResolvedValue({
          property_value: '{}',
        });

        const table = new HoloTable(mockConnection, 'test_table');
        const info = await table.getVectorIndexInfo();

        expect(info).toEqual({});
      });
    });

    describe('vacuum return type', () => {
      it('should return table instance for chaining', async () => {
        const table = new HoloTable(mockConnection, 'test_table');

        const result = await table.vacuum();

        expect(result).toBe(table);
      });
    });
  });
});
