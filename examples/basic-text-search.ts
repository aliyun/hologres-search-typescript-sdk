/**
 * Basic text search example for Holo Search SDK.
 *
 * This example demonstrates full-text indexing and text search using the TypeScript SDK.
 */

import { connect, type Client, type HoloTable } from '../src';

async function main(): Promise<void> {
  // Connect to Hologres
  const client: Client = await connect({
    host: 'localhost',
    port: 80,
    database: 'holo_search_sdk',
    accessKeyId: 'access_key_id',
    accessKeySecret: 'access_key_secret',
  });

  try {
    // Create table for text search
    const createTableSql = `
      CREATE TABLE IF NOT EXISTS wiki_articles (id int primary key, content text);
    `;
    await client.execute(createTableSql, false);
    const wikiTable: HoloTable = await client.openTable('wiki_articles');
    console.log(`Table '${wikiTable.getName()}' created successfully.`);

    // Create full-text index with jieba tokenizer
    await wikiTable.createTextIndex('ft_idx_1', 'content', 'jieba');
    console.log("Text index set successfully for column 'content'.");

    // Insert data with Chinese and English text
    await wikiTable.insertMulti([
      [1, '长江是中国第一大河，世界第三长河，全长约6,300公里。'],
      [2, 'Li was born in 1962 in Wendeng County, Shandong.'],
      [3, 'He graduated from the department of physics at Shandong University.'],
      [4, '春节，即农历新年，是中国最重要的传统节日。'],
      [5, '春节通常在公历1月下旬至2月中旬之间。春节期间的主要习俗包括贴春联、放鞭炮、吃年夜饭、拜年等。'],
      [6, '2006年，春节被国务院批准为第一批国家级非物质文化遗产。'],
      [7, 'Shandong has dozens of universities.'],
      [8, 'ShanDa is a famous university of Shandong.'],
      [9, ''],
      [10, null],
      [11, '211.11.9.0 - - [1998-06-21T15:00:01-05:00] "GET /english/index.html HTTP/1.0" 304 0'],
    ]);
    console.log('Data inserted successfully.');

    const res = await wikiTable.select('*').limit(1).fetchone();
    console.log('Data fetched successfully:', res);

    // Vacuum the table to ensure index is up to date
    await wikiTable.vacuum();
    console.log('Vacuum completed.');

    // Basic text search
    const queryResult1 = await wikiTable
      .searchText('content', '长江', 0, true, true)
      .fetchall();
    console.log('Query result1:', queryResult1);

    const queryResult2 = await wikiTable
      .searchText('content', '春节1962', 0, true, true)
      .fetchall();
    console.log('Query result2:', queryResult2);

    // Get index properties
    const indexProperties = await wikiTable.getIndexProperties();
    console.log('Index properties:', indexProperties);

    // =========================================================================
    // Effect of different search modes
    // =========================================================================

    // (K1) Keyword search (default operator=OR)
    // Documents containing 'shandong' OR 'university' will match
    const resultK1 = await wikiTable
      .searchText('content', 'shandong university', 0, true, true)
      .fetchall();
    console.log('Query result(K1):', resultK1);

    // (K2) Keyword search (operator=AND)
    // Documents must contain BOTH 'shandong' AND 'university'
    const resultK2 = await wikiTable
      .searchText('content', 'shandong university', 0, true, true, 'text_search',
        undefined, 'AND')
      .fetchall();
    console.log('Query result(K2):', resultK2);

    // (P1) Phrase search (default slop=0)
    // 'shandong' must be immediately followed by 'university'
    const resultP1 = await wikiTable
      .searchText('content', 'shandong university', 0, true, true, 'text_search',
        'phrase')
      .fetchall();
    console.log('Query result(P1):', resultP1);

    // (P2) Phrase search with slop=14
    const resultP2 = await wikiTable
      .searchText('content', 'shandong university', 0, true, true, 'text_search',
        'phrase', undefined, undefined, undefined, undefined, { slop: '14' })
      .fetchall();
    console.log('Query result(P2):', resultP2);

    // (P3) Phrase search with slop=23 (supports out-of-order matching)
    const resultP3 = await wikiTable
      .searchText('content', 'shandong university', 0, true, true, 'text_search',
        'phrase', undefined, undefined, undefined, undefined, { slop: '23' })
      .fetchall();
    console.log('Query result(P3):', resultP3);

    // (P4) Phrase search with standard tokenizer
    await wikiTable.setTextIndex('ft_idx_1', 'standard');
    await wikiTable.vacuum();
    const resultP4 = await wikiTable
      .searchText('content', 'shandong university', 0, true, true, 'text_search', 'phrase')
      .fetchall();
    console.log('Query result(P4):', resultP4);

    // (P5) Phrase search with IK tokenizer - punctuation is ignored
    await wikiTable.setTextIndex('ft_idx_1', 'ik');
    await wikiTable.vacuum();
    const resultP5 = await wikiTable
      .searchText('content', '长河。全长', 0, true, true, 'text_search', 'phrase')
      .fetchall();
    console.log('Query result(P5):', resultP5);

    // =========================================================================
    // Natural language query mode
    // =========================================================================

    // Reset to jieba tokenizer
    await wikiTable.setTextIndex('ft_idx_1', 'jieba');
    await wikiTable.vacuum();

    // (N1) Natural language query: equivalent to K1
    const resultN1 = await wikiTable
      .searchText('content', 'shandong university', 0, true, true, 'text_search',
        'natural_language')
      .fetchall();
    console.log('Query result(N1):', resultN1);

    // (N2) Natural language query with boolean operators
    const resultN2 = await wikiTable
      .searchText('content', '(shandong AND university) OR 文化', 0, true, true, 'text_search',
        'natural_language')
      .fetchall();
    console.log('Query result(N2):', resultN2);

    // (N3) Natural language query with required (+) and excluded (-) terms
    const resultN3_1 = await wikiTable
      .searchText('content', '+shandong -university 文化', 0, true, true, 'text_search',
        'natural_language')
      .fetchall();
    console.log('Query result(N3_1):', resultN3_1);

    // Natural language query with score and ordering
    const resultN3_2 = await wikiTable
      .searchText('content', '+shandong -physics famous', 0, true, false, 'score',
        'natural_language')
      .select(['id', 'content'])
      .orderBy('score', 'desc')
      .fetchall();
    console.log('Query result(N3_2):', resultN3_2);

    // (N4) Natural language with phrase (using quotes)
    const resultN4 = await wikiTable
      .searchText('content', '"shandong university"', 0, true, true, 'text_search',
        'natural_language')
      .fetchall();
    console.log('Query result(N4):', resultN4);

    // (N5) Natural language phrase with slop
    const resultN5 = await wikiTable
      .searchText('content', '"shandong university"~23', 0, true, true, 'text_search',
        'natural_language')
      .fetchall();
    console.log('Query result(N5):', resultN5);

    // (N6) Natural language: match all documents
    const resultN6 = await wikiTable
      .searchText('content', '*', 0, true, true, 'text_search', 'natural_language')
      .fetchall();
    console.log('Query result(N6):', resultN6);

    // =========================================================================
    // Term search mode
    // =========================================================================

    // (T1) Term search: exact term match (case-sensitive)
    const resultT1 = await wikiTable
      .searchText('content', 'shandong university', 0, true, true, 'text_search', 'term')
      .fetchall();
    console.log('Query result(T1):', resultT1);

    // (T2) Term search: exact term '春节' exists after tokenization
    const resultT2 = await wikiTable
      .searchText('content', '春节', 0, true, true, 'text_search', 'term')
      .fetchall();
    console.log('Query result(T2):', resultT2);

    // (T3) Term search: full sentence won't match as it's tokenized
    const resultT3 = await wikiTable
      .searchText('content', '春节，即农历新年，是中国最重要的传统节日。', 0, true, true, 'text_search', 'term')
      .fetchall();
    console.log('Query result(T3):', resultT3);

    // Switch to keyword tokenizer (no tokenization)
    await wikiTable.setTextIndex('ft_idx_1', 'keyword');
    await wikiTable.vacuum();

    // (T4) Term search with keyword tokenizer: '春节' won't match
    const resultT4 = await wikiTable
      .searchText('content', '春节', 0, true, true, 'text_search', 'term')
      .fetchall();
    console.log('Query result(T4):', resultT4);

    // (T5) Term search with keyword tokenizer: exact full match
    const resultT5 = await wikiTable
      .searchText('content', '春节，即农历新年，是中国最重要的传统节日。', 0, true, true, 'text_search', 'term')
      .fetchall();
    console.log('Query result(T5):', resultT5);

    // Reset to jieba tokenizer
    await wikiTable.setTextIndex('ft_idx_1', 'jieba');
    await wikiTable.vacuum();

    // =========================================================================
    // Different query structures
    // =========================================================================

    // Combined with primary key filter
    const resultDQ1 = await wikiTable
      .searchText('content', 'shandong university', 0, true, true)
      .andWhere('id = 3')
      .fetchall();
    console.log('Query result(DQ1):', resultDQ1);

    const resultDQ2 = await wikiTable
      .searchText('content', 'shandong university', 0, true, true)
      .orWhere('id < 2')
      .fetchall();
    console.log('Query result(DQ2):', resultDQ2);

    // Select with text search score and tokenize
    const resultDQ3 = await wikiTable
      .select(['id', 'content'])
      .selectTextSearch('content', 'shandong university', 'score')
      .selectTokenize('content', undefined, undefined, 'jieba')
      .orderBy('score', 'desc')
      .limit(3)
      .fetchall();
    console.log('Query result(DQ3):', resultDQ3);

    // Combined text search in output and where
    const resultDQ4 = await wikiTable
      .select(['id', 'content'])
      .selectTextSearch('content', 'shandong university', 'score')
      .selectTokenize('content', undefined, undefined, 'jieba')
      .whereTextSearch('content', 'shandong university', 0)
      .orderBy('score', 'desc')
      .fetchall();
    console.log('Query result(DQ4):', resultDQ4);

    // =========================================================================
    // JOIN operations
    // =========================================================================

    // Create source table for JOIN
    const createSourceSql = `
      CREATE TABLE IF NOT EXISTS article_source (id int primary key, source text);
    `;
    await client.execute(createSourceSql, false);
    const sourceTable: HoloTable = await client.openTable('article_source');
    await sourceTable.insertMulti([
      [1, 'baike'],
      [2, 'wiki'],
      [3, 'wiki'],
      [4, 'baike'],
      [5, 'baike'],
      [6, 'baike'],
      [7, 'wiki'],
      [8, 'paper'],
      [9, 'http_log'],
      [10, 'http_log'],
      [11, 'http_log'],
    ]);

    // Search documents from 'wiki' source related to 'shandong university'
    const queryDQ5 = wikiTable
      .setTableAlias('a')
      .select(['a.id', 'source', 'content'])
      .selectTextSearch('content', 'shandong university', 'score')
      .selectTokenize('a.content', undefined, undefined, 'jieba')
      .join('article_source', 'a.id = b.id', 'b')
      .whereTextSearch('a.content', 'shandong university', 0)
      .where("b.source = 'wiki'")
      .orderBy('score', 'desc');

    const resultDQ5 = await queryDQ5.fetchall();
    console.log('Query result(DQ5):', resultDQ5);

    const explainDQ5 = await queryDQ5.explain();
    console.log('Explain result(DQ5):', explainDQ5);

    // =========================================================================
    // ALTER INDEX and tokenizer effects
    // =========================================================================

    // Change to IK tokenizer
    await wikiTable.setTextIndex('ft_idx_1', 'ik');
    const indexProps = await wikiTable.getIndexProperties();
    console.log('Index properties:', indexProps);

    // IK tokenizer can segment '一大' from '一'、'大'、'一大'
    const queryDQ6 = wikiTable.searchText('content', '一大', 0, true, true);
    const resultDQ6 = await queryDQ6.fetchall();
    console.log('Query result(DQ6):', resultDQ6);

    await client.setGucOff('hg_experimental_enable_result_cache');
    const explainAnalyzeDQ6 = await queryDQ6.explainAnalyze();
    console.log('Explain analyze result(DQ6):', explainAnalyzeDQ6);

    // =========================================================================
    // Tokenization demonstration
    // =========================================================================

    // Show tokenization effect with jieba tokenizer (search mode - more tokens for better recall)
    const tokensTK1 = await wikiTable.showTokenizeEffect(
      undefined, '他来到北京清华大学', 'jieba'
    );
    console.log('Query result(TK1):', tokensTK1);

    // Show tokenization effect with jieba exact mode (less tokens)
    const tokensTK2 = await wikiTable.showTokenizeEffect(
      undefined, '他来到北京清华大学', 'jieba', { mode: 'exact' }
    );
    console.log('Query result(TK2):', tokensTK2);

    // Compare different tokenizers
    const tokensTK3 = await client.buildQuery()
      .selectTokenize(undefined, '他来到北京清华大学', 'jieba', 'jieba')
      .selectTokenize(undefined, '他来到北京清华大学', 'keyword', 'keyword')
      .selectTokenize(undefined, '他来到北京清华大学', 'whitespace', 'whitespace')
      .selectTokenize(undefined, '他来到北京清华大学', 'simple', 'simple')
      .selectTokenize(undefined, '他来到北京清华大学', 'standard', 'standard')
      .selectTokenize(undefined, '他来到北京清华大学', 'icu', 'icu')
      .fetchall();
    console.log('Query result(TK3):', tokensTK3);

    // Tokenization comparison on HTTP logs
    const httpLog = '211.11.9.0 - - [1998-06-21T15:00:01-05:00] "GET /english/index.html HTTP/1.0" 304 0';
    const tokensTK4 = await client.buildQuery()
      .selectTokenize(undefined, httpLog, 'jieba', 'jieba')
      .selectTokenize(undefined, httpLog, 'keyword', 'keyword')
      .selectTokenize(undefined, httpLog, 'whitespace', 'whitespace')
      .selectTokenize(undefined, httpLog, 'simple', 'simple')
      .selectTokenize(undefined, httpLog, 'standard', 'standard')
      .selectTokenize(undefined, httpLog, 'icu', 'icu')
      .fetchall();
    console.log('Query result(TK4):', tokensTK4);

    // Tokenization comparison on table columns
    const tokensTK5 = await wikiTable
      .select(['id', 'content'])
      .selectTokenize('content', undefined, 'jieba', 'jieba')
      .selectTokenize('content', undefined, 'keyword', 'keyword')
      .selectTokenize('content', undefined, 'whitespace', 'whitespace')
      .selectTokenize('content', undefined, 'simple', 'simple')
      .selectTokenize('content', undefined, 'standard', 'standard')
      .selectTokenize('content', undefined, 'icu', 'icu')
      .fetchall();
    console.log('Query result(TK5):', tokensTK5);

    // =========================================================================
    // Cleanup
    // =========================================================================

    await sourceTable.drop();
    console.log("Table 'article_source' dropped.");

    await wikiTable.drop();
    console.log("Table 'wiki_articles' dropped.");

  } finally {
    // Always disconnect to clean up resources
    await client.disconnect();
  }
}

// Run the example
main().catch(console.error);
