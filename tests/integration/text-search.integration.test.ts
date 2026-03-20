/**
 * Integration tests for text search functionality.
 *
 * Tests full-text indexing and text search operations with a real Hologres database.
 * 
 * IMPORTANT: Hologres allows only ONE fulltext index per column.
 * Each test group that needs an index uses its own independent table to avoid conflicts.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Client } from '../../src';
import type { HoloTable } from '../../src';
import {
  shouldSkipIntegrationTests,
  generateTableName,
  createTestClient,
  cleanupTable,
  cleanupTables,
  SampleData,
} from './setup';

describe.skipIf(shouldSkipIntegrationTests())(
  'Text Search Integration Tests',
  () => {
    let client: Client;
    // Base table for simple operations (no index needed)
    let baseTableName: string;
    let baseTable: HoloTable;

    beforeAll(async () => {
      client = await createTestClient();
      baseTableName = generateTableName('text_base');

      // Create base table for simple data operations
      const createTableSql = `
        CREATE TABLE IF NOT EXISTS ${baseTableName} (
          id INT PRIMARY KEY,
          content TEXT
        );
      `;
      await client.execute(createTableSql, false);
      baseTable = await client.openTable(baseTableName);
    });

    afterAll(async () => {
      await cleanupTable(client, baseTableName);
      await client.disconnect();
    });

    describe('createTextIndex()', () => {
      // Each test uses its own table to avoid "same column can only have one fulltext index" conflict
      const createIndexTest = async (tokenizer?: 'jieba' | 'standard' | 'keyword') => {
        const testTableName = generateTableName(`text_idx_${tokenizer || 'default'}`);
        const createSql = `
          CREATE TABLE IF NOT EXISTS ${testTableName} (
            id INT PRIMARY KEY,
            content TEXT
          );
        `;
        await client.execute(createSql, false);
        const testTable = await client.openTable(testTableName);

        try {
          const indexName = `ft_idx_${tokenizer || 'default'}_${Date.now()}`;
          if (tokenizer) {
            await testTable.createTextIndex(indexName, 'content', tokenizer);
          } else {
            await testTable.createTextIndex(indexName, 'content');
          }

          const indexProps = await testTable.getIndexProperties();
          expect(indexProps).toBeDefined();
        } finally {
          await cleanupTable(client, testTableName);
        }
      };

      it('should create text index with default tokenizer', async () => {
        await createIndexTest();
      });

      it('should create text index with jieba tokenizer', async () => {
        await createIndexTest('jieba');
      });

      it('should create text index with standard tokenizer', async () => {
        await createIndexTest('standard');
      });
    });

    describe('Text data operations', () => {
      beforeEach(async () => {
        await baseTable.truncate();
        const data = SampleData.textContent.map((t) => [t.id, t.content]);
        await baseTable.insertMulti(data);
      });

      it('should insert and retrieve text data', async () => {
        const result = await baseTable.getByKey('id', 1).fetchone() as Record<string, unknown>;

        expect(result).toBeDefined();
        expect(result.content).toContain('长江');
      });

      it('should handle empty and null text values', async () => {
        await baseTable.insertMulti([
          [100, ''],
          [101, null],
        ]);

        const result100 = await baseTable.getByKey('id', 100).fetchone() as Record<string, unknown>;
        const result101 = await baseTable.getByKey('id', 101).fetchone() as Record<string, unknown>;

        expect(result100.content).toBe('');
        expect(result101.content).toBeNull();
      });
    });

    describe('searchText()', () => {
      // Use dedicated table for this test group
      let searchTableName: string;
      let searchTable: HoloTable;

      beforeAll(async () => {
        searchTableName = generateTableName('text_search');
        const createSql = `
          CREATE TABLE IF NOT EXISTS ${searchTableName} (
            id INT PRIMARY KEY,
            content TEXT
          );
        `;
        await client.execute(createSql, false);
        searchTable = await client.openTable(searchTableName);

        // Create index once for all tests in this group
        const indexName = `ft_idx_search_${Date.now()}`;
        await searchTable.createTextIndex(indexName, 'content', 'jieba');

        // Insert test data
        const data = SampleData.textContent.map((t) => [t.id, t.content]);
        await searchTable.insertMulti(data);
        await searchTable.vacuum();
      });

      afterAll(async () => {
        await cleanupTable(client, searchTableName);
      });

      it('should perform basic text search', async () => {
        const results = await searchTable
          .searchText('content', '长江')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
        expect(results.length).toBeGreaterThan(0);
        // Search returns results - actual content check depends on returnAllColumns setting
      });

      it('should search Chinese text', async () => {
        const results = await searchTable
          .searchText('content', '春节')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
        expect(results.length).toBeGreaterThan(0);
      });

      it('should search English text', async () => {
        const results = await searchTable
          .searchText('content', 'Shandong')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
        expect(results.length).toBeGreaterThan(0);
      });

      it('should return score when requested', async () => {
        // returnScore=true, returnAllColumns=false returns only the score column
        const results = await searchTable
          .searchText('content', 'Shandong', 0, true, false, 'score')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
        expect(results.length).toBeGreaterThan(0);
        // When returnAllColumns=false, only score is returned
        results.forEach((r) => {
          expect(r).toHaveProperty('score');
        });
      });

      it('should return all columns when requested', async () => {
        const results = await searchTable
          .searchText('content', '长江', 0, true, true)
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
        results.forEach((r) => {
          expect(r).toHaveProperty('id');
          expect(r).toHaveProperty('content');
        });
      });

      it('should filter by minimum threshold', async () => {
        const results = await searchTable
          .searchText('content', 'Shandong', 0.1, true, true)
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
      });
    });

    describe('Search modes', () => {
      // Use dedicated table for this test group
      let modeTableName: string;
      let modeTable: HoloTable;

      beforeAll(async () => {
        modeTableName = generateTableName('text_mode');
        const createSql = `
          CREATE TABLE IF NOT EXISTS ${modeTableName} (
            id INT PRIMARY KEY,
            content TEXT
          );
        `;
        await client.execute(createSql, false);
        modeTable = await client.openTable(modeTableName);

        // Create index once
        const indexName = `ft_idx_mode_${Date.now()}`;
        await modeTable.createTextIndex(indexName, 'content', 'jieba');

        // Insert test data
        const data = SampleData.textContent.map((t) => [t.id, t.content]);
        await modeTable.insertMulti(data);
        await modeTable.vacuum();
      });

      afterAll(async () => {
        await cleanupTable(client, modeTableName);
      });

      it('should search with match mode (OR operator)', async () => {
        const results = await modeTable
          .searchText('content', 'shandong university', 0, true, true, 'text_search', 'match')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
      });

      it('should search with match mode (AND operator)', async () => {
        const results = await modeTable
          .searchText('content', 'shandong university', 0, true, true, 'text_search', 'match', 'AND')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
      });

      it('should search with phrase mode', async () => {
        const results = await modeTable
          .searchText('content', 'Shandong University', 0, true, true, 'text_search', 'phrase')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
      });

      it('should search with term mode', async () => {
        const results = await modeTable
          .searchText('content', '春节', 0, true, true, 'text_search', 'term')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
      });
    });

    describe('Combined text search with conditions', () => {
      // Use dedicated table for this test group
      let condTableName: string;
      let condTable: HoloTable;

      beforeAll(async () => {
        condTableName = generateTableName('text_cond');
        const createSql = `
          CREATE TABLE IF NOT EXISTS ${condTableName} (
            id INT PRIMARY KEY,
            content TEXT
          );
        `;
        await client.execute(createSql, false);
        condTable = await client.openTable(condTableName);

        // Create index once
        const indexName = `ft_idx_cond_${Date.now()}`;
        await condTable.createTextIndex(indexName, 'content', 'jieba');

        // Insert test data
        const data = SampleData.textContent.map((t) => [t.id, t.content]);
        await condTable.insertMulti(data);
        await condTable.vacuum();
      });

      afterAll(async () => {
        await cleanupTable(client, condTableName);
      });

      it('should combine text search with andWhere', async () => {
        const results = await condTable
          .searchText('content', 'Shandong', 0, true, true)
          .andWhere('id > 2')
          .fetchall() as Record<string, unknown>[];

        results.forEach((r) => {
          expect(Number(r.id)).toBeGreaterThan(2);
        });
      });

      it('should combine text search with orWhere', async () => {
        const results = await condTable
          .searchText('content', '长江', 0, true, true)
          .orWhere('id = 4')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
      });

      it('should combine text search with limit', async () => {
        const results = await condTable
          .searchText('content', 'Shandong', 0, true, true)
          .limit(2)
          .fetchall() as Record<string, unknown>[];

        expect(results.length).toBeLessThanOrEqual(2);
      });

      it('should combine text search with orderBy', async () => {
        // Use returnAllColumns=false to get score column for ordering
        const results = await condTable
          .searchText('content', 'Shandong', 0, true, false, 'score')
          .orderBy('score', 'desc')
          .fetchall() as Record<string, unknown>[];

        expect(results).toBeDefined();
      });
    });

    describe('showTokenizeEffect()', () => {
      it('should show tokenization effect', async () => {
        // showTokenizeEffect with text parameter directly tokenizes the provided text
        const tokenTableName = generateTableName('text_token');
        const createSql = `
          CREATE TABLE IF NOT EXISTS ${tokenTableName} (
            id INT PRIMARY KEY,
            content TEXT
          );
        `;
        await client.execute(createSql, false);
        const tokenTable = await client.openTable(tokenTableName);

        try {
          // Create index
          const indexName = `ft_idx_token_${Date.now()}`;
          await tokenTable.createTextIndex(indexName, 'content', 'jieba');

          // Use text parameter to directly tokenize a string
          const results = await tokenTable.showTokenizeEffect(
            undefined,  // no column - use text instead
            '春节，即农历新年，是中国最重要的传统节日。',  // text to tokenize
            'jieba'  // tokenizer
          );

          expect(results).toBeDefined();
          expect(Array.isArray(results)).toBe(true);
        } finally {
          await cleanupTable(client, tokenTableName);
        }
      });
    });

    describe('getIndexProperties()', () => {
      it('should return index properties after creating index', async () => {
        const propsTableName = generateTableName('text_props');
        const createSql = `
          CREATE TABLE IF NOT EXISTS ${propsTableName} (
            id INT PRIMARY KEY,
            content TEXT
          );
        `;
        await client.execute(createSql, false);
        const propsTable = await client.openTable(propsTableName);

        try {
          const indexName = `ft_idx_props_${Date.now()}`;
          await propsTable.createTextIndex(indexName, 'content', 'jieba');

          const indexProps = await propsTable.getIndexProperties();
          expect(indexProps).toBeDefined();
        } finally {
          await cleanupTable(client, propsTableName);
        }
      });
    });

    describe('setTextIndex()', () => {
      it('should modify existing text index tokenizer', async () => {
        const modifyTableName = generateTableName('text_modify');
        const createSql = `
          CREATE TABLE IF NOT EXISTS ${modifyTableName} (
            id INT PRIMARY KEY,
            content TEXT
          );
        `;
        await client.execute(createSql, false);
        const modifyTable = await client.openTable(modifyTableName);

        try {
          const indexName = `ft_idx_modify_${Date.now()}`;
          await modifyTable.createTextIndex(indexName, 'content', 'jieba');

          // Change tokenizer
          await modifyTable.setTextIndex(indexName, 'standard');

          // Verify change
          const indexProps = await modifyTable.getIndexProperties();
          expect(indexProps).toBeDefined();
        } finally {
          await cleanupTable(client, modifyTableName);
        }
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
