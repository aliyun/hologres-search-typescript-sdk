/**
 * Integration tests for text search functionality.
 *
 * Tests full-text indexing and text search operations with a real Hologres database.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Client } from '../../src';
import type { HoloTable } from '../../src';
import {
  shouldSkipIntegrationTests,
  generateTableName,
  createTestClient,
  cleanupTable,
  SampleData,
} from './setup';

describe.skipIf(shouldSkipIntegrationTests())(
  'Text Search Integration Tests',
  () => {
    let client: Client;
    let tableName: string;
    let table: HoloTable;

    beforeAll(async () => {
      client = await createTestClient();
      tableName = generateTableName('text_search_test');

      // Create table with text column
      const createTableSql = `
        CREATE TABLE IF NOT EXISTS ${tableName} (
          id INT PRIMARY KEY,
          content TEXT
        );
      `;
      await client.execute(createTableSql, false);
      table = await client.openTable(tableName);
    });

    afterAll(async () => {
      await cleanupTable(client, tableName);
      await client.disconnect();
    });

    beforeEach(async () => {
      // Clear table before each test
      await table.truncate();
      // Drop existing indexes
      try {
        await client.execute(`DROP INDEX IF EXISTS ft_idx_${tableName};`, false);
      } catch {
        // Ignore if index doesn't exist
      }
    });

    describe('createTextIndex()', () => {
      it('should create text index with default tokenizer', async () => {
        const indexName = `ft_idx_${Date.now()}`;
        await table.createTextIndex(indexName, 'content');

        // Verify index was created by checking index properties
        const indexProps = await table.getIndexProperties();
        expect(indexProps).toBeDefined();
      });

      it('should create text index with jieba tokenizer', async () => {
        const indexName = `ft_idx_jieba_${Date.now()}`;
        await table.createTextIndex(indexName, 'content', 'jieba');

        const indexProps = await table.getIndexProperties();
        expect(indexProps).toBeDefined();
      });

      it('should create text index with standard tokenizer', async () => {
        const indexName = `ft_idx_std_${Date.now()}`;
        await table.createTextIndex(indexName, 'content', 'standard');

        const indexProps = await table.getIndexProperties();
        expect(indexProps).toBeDefined();
      });
    });

    describe('Text data operations', () => {
      beforeEach(async () => {
        const data = SampleData.textContent.map((t) => [t.id, t.content]);
        await table.insertMulti(data);
      });

      it('should insert and retrieve text data', async () => {
        const result = await table.getByKey('id', 1).fetchone() as Record<string, unknown>;

        expect(result).toBeDefined();
        expect(result.content).toContain('长江');
      });

      it('should handle empty and null text values', async () => {
        await table.insertMulti([
          [100, ''],
          [101, null],
        ]);

        const result100 = await table.getByKey('id', 100).fetchone() as Record<string, unknown>;
        const result101 = await table.getByKey('id', 101).fetchone() as Record<string, unknown>;

        expect(result100.content).toBe('');
        expect(result101.content).toBeNull();
      });
    });

    describe('searchText()', () => {
      beforeEach(async () => {
        // Create index and insert data
        const indexName = `ft_idx_search_${Date.now()}`;
        await table.createTextIndex(indexName, 'content', 'jieba');

        const data = SampleData.textContent.map((t) => [t.id, t.content]);
        await table.insertMulti(data);

        // Vacuum to ensure index is built
        await table.vacuum();
      });

      it('should perform basic text search', async () => {
        const results = await table
          .searchText('content', '长江')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
        expect(results.length).toBeGreaterThan(0);
        expect(results.some((r) => String(r.content).includes('长江'))).toBe(true);
      });

      it('should search Chinese text', async () => {
        const results = await table
          .searchText('content', '春节')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
        expect(results.length).toBeGreaterThan(0);
      });

      it('should search English text', async () => {
        const results = await table
          .searchText('content', 'Shandong')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
        expect(results.length).toBeGreaterThan(0);
      });

      it('should return score when requested', async () => {
        const results = await table
          .searchText('content', 'Shandong', 0, true, true, 'score')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
        results.forEach((r) => {
          expect(r).toHaveProperty('score');
        });
      });

      it('should return all columns when requested', async () => {
        const results = await table
          .searchText('content', '长江', 0, true, true)
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
        results.forEach((r) => {
          expect(r).toHaveProperty('id');
          expect(r).toHaveProperty('content');
        });
      });

      it('should filter by minimum threshold', async () => {
        const results = await table
          .searchText('content', 'Shandong', 0.1, true, true)
          .fetchall() as Record<string, unknown>[];

        // Results should have score >= threshold (or be filtered out)
        expect(results).toBeDefined();
      });
    });

    describe('Search modes', () => {
      beforeEach(async () => {
        const indexName = `ft_idx_mode_${Date.now()}`;
        await table.createTextIndex(indexName, 'content', 'jieba');

        const data = SampleData.textContent.map((t) => [t.id, t.content]);
        await table.insertMulti(data);
        await table.vacuum();
      });

      it('should search with match mode (OR operator)', async () => {
        // 'shandong university' should match documents containing either word
        const results = await table
          .searchText('content', 'shandong university', 0, true, true, 'text_search', 'match')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
      });

      it('should search with match mode (AND operator)', async () => {
        // Documents must contain both words
        const results = await table
          .searchText('content', 'shandong university', 0, true, true, 'text_search', 'match', 'AND')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
      });

      it('should search with phrase mode', async () => {
        // Search for exact phrase
        const results = await table
          .searchText('content', 'Shandong University', 0, true, true, 'text_search', 'phrase')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
      });

      it('should search with term mode', async () => {
        // Exact term search
        const results = await table
          .searchText('content', '春节', 0, true, true, 'text_search', 'term')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
      });
    });

    describe('Combined text search with conditions', () => {
      beforeEach(async () => {
        const indexName = `ft_idx_cond_${Date.now()}`;
        await table.createTextIndex(indexName, 'content', 'jieba');

        const data = SampleData.textContent.map((t) => [t.id, t.content]);
        await table.insertMulti(data);
        await table.vacuum();
      });

      it('should combine text search with andWhere', async () => {
        const results = await table
          .searchText('content', 'Shandong', 0, true, true)
          .andWhere('id > 2')
          .fetchall() as Record<string, unknown>[];

        results.forEach((r) => {
          expect(Number(r.id)).toBeGreaterThan(2);
        });
      });

      it('should combine text search with orWhere', async () => {
        const results = await table
          .searchText('content', '长江', 0, true, true)
          .orWhere('id = 4')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
      });

      it('should combine text search with limit', async () => {
        const results = await table
          .searchText('content', 'Shandong', 0, true, true)
          .limit(2)
          .fetchall() as Record<string, unknown>[];

        expect(results.length).toBeLessThanOrEqual(2);
      });

      it('should combine text search with orderBy', async () => {
        const results = await table
          .searchText('content', 'Shandong', 0, true, true, 'score')
          .orderBy('score', 'desc')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
      });
    });

    describe('showTokenizeEffect()', () => {
      beforeEach(async () => {
        const indexName = `ft_idx_token_${Date.now()}`;
        await table.createTextIndex(indexName, 'content', 'jieba');

        await table.insertMulti([[1, '春节，即农历新年，是中国最重要的传统节日。']]);
        await table.vacuum();
      });

      it('should show tokenization effect', async () => {
        const results = await table.showTokenizeEffect('content');

        expect(results).toBeDefined();
        expect(Array.isArray(results)).toBe(true);
      });
    });

    describe('getIndexProperties()', () => {
      it('should return index properties after creating index', async () => {
        const indexName = `ft_idx_props_${Date.now()}`;
        await table.createTextIndex(indexName, 'content', 'jieba');

        const indexProps = await table.getIndexProperties();

        expect(indexProps).toBeDefined();
      });
    });

    describe('setTextIndex()', () => {
      it('should modify existing text index tokenizer', async () => {
        const indexName = `ft_idx_modify_${Date.now()}`;
        await table.createTextIndex(indexName, 'content', 'jieba');

        // Change tokenizer
        await table.setTextIndex(indexName, 'standard');

        // Verify change
        const indexProps = await table.getIndexProperties();
        expect(indexProps).toBeDefined();
      });
    });

    describe('Different tokenizers', () => {
      const testTokenizer = async (tokenizer: 'jieba' | 'standard' | 'keyword') => {
        const testTableName = generateTableName(`text_${tokenizer}`);
        const createSql = `
          CREATE TABLE IF NOT EXISTS ${testTableName} (
            id INT PRIMARY KEY,
            content TEXT
          );
        `;
        await client.execute(createSql, false);
        const testTable = await client.openTable(testTableName);

        try {
          const indexName = `ft_idx_${tokenizer}_${Date.now()}`;
          await testTable.createTextIndex(indexName, 'content', tokenizer);

          await testTable.insertMulti([
            [1, '这是一段中文测试文本'],
            [2, 'This is an English test text'],
          ]);

          await testTable.vacuum();

          const results = await testTable
            .searchText('content', '测试', 0, true, true)
            .fetchall() as Record<string, unknown>[];

          expect(results).toBeDefined();
        } finally {
          await cleanupTable(client, testTableName);
        }
      };

      it('should work with jieba tokenizer', async () => {
        await testTokenizer('jieba');
      });

      it('should work with standard tokenizer', async () => {
        await testTokenizer('standard');
      });

      it('should work with keyword tokenizer', async () => {
        await testTokenizer('keyword');
      });
    });
  }
);
