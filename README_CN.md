# Hologres Search SDK

一个用于Hologres数据检索操作的 TypeScript SDK，支持向量检索和全文检索功能。

## ✨ 特性

- **🔍 向量检索**: 基于语义相似性的检索功能
- **📝 全文检索**: 传统的基于关键词的检索
- **💾 CRUD 操作**: 完整的数据增删改查功能（upsert, update, delete, truncate, overwrite）
- **🛡️ 类型安全**: 完整的 TypeScript 支持与类型定义
- **🧩 模块化设计**: 清晰的分层架构，便于扩展和维护

## 📦 安装

### 从 npm 安装

```bash
npm install hologres-search-sdk
```

## 🚀 快速开始

### 基本使用

```typescript
import { connect } from 'hologres-search-sdk';

// 连接到数据库
const client = await connect({
  host: 'your-host',
  port: 80,
  database: 'your-database',
  accessKeyId: 'your-access-key-id',
  accessKeySecret: 'your-access-key-secret',
  schema: 'public'
});

// 打开表
const table = await client.openTable('table_name');

// 插入数据
const data = [
  [1, 'Hello world', [0.1, 0.2, 0.3]],
  [2, 'TypeScript SDK', [0.4, 0.5, 0.6]],
  [3, 'Vector search', [0.7, 0.8, 0.9]]
];
await table.insertMulti(data, ['id', 'content', 'vector']);

// 设置向量索引
await table.setVectorIndex(
  'vector',
  'Cosine',
  'rabitq',
  64,  // maxDegree
  400  // efConstruction
);

// 向量检索
const queryVector = [0.1, 0.2, 0.3];
// 限制结果数量
const results = await table.searchVector(queryVector, 'vector', undefined, 'Cosine')
  .limit(10)
  .fetchall();
// 设置最小距离
const filteredResults = await table.searchVector(queryVector, 'vector', undefined, 'Cosine')
  .minDistance(0.5)
  .fetchall();
// 设置最大距离
const maxDistResults = await table.searchVector(queryVector, 'vector', undefined, 'Cosine')
  .maxDistance(0.9)
  .fetchall();

// 关闭连接
await client.disconnect();
```

### 使用 try/finally 进行清理

```typescript
import { connect } from 'hologres-search-sdk';

const client = await connect({
  host: 'your-host',
  port: 80,
  database: 'your-database',
  accessKeyId: 'your-access-key-id',
  accessKeySecret: 'your-access-key-secret'
});

try {
  // 执行数据库操作
  const table = await client.openTable('table_name');
  const results = await table.searchVector([0.1, 0.2, 0.3], 'vector_column', undefined, 'Cosine')
    .fetchall();
} finally {
  // 连接会关闭
  await client.disconnect();
}
```

### 使用 await using (ES2022+)

```typescript
import { connect } from 'hologres-search-sdk';

// 超出作用域时连接会自动关闭
await using client = await connect({
  host: 'your-host',
  port: 80,
  database: 'your-database',
  accessKeyId: 'your-access-key-id',
  accessKeySecret: 'your-access-key-secret'
});

const table = await client.openTable('table_name');
const results = await table.searchVector([0.1, 0.2, 0.3], 'vector_column', undefined, 'Cosine')
  .fetchall();
```

## 📚 详细文档

### 核心概念

#### 1. 客户端 (Client)

客户端是与数据库交互的主要接口：

```typescript
import { connect } from 'hologres-search-sdk';

// 创建并连接客户端
const client = await connect({
  host: 'localhost',
  port: 80,
  database: 'test_db',
  accessKeyId: 'your_key',
  accessKeySecret: 'your_secret'
});

// 执行 SQL
const result = await client.execute('SELECT COUNT(*) FROM users', true);

// 表操作
const table = await client.openTable('table_name');
```

#### 2. 表操作 (Table Operations)

表是数据存储和搜索的基本单位：

```typescript
// 打开现有表
const table = await client.openTable('table_name');

// 检查表是否存在
const exists = await client.checkTableExist('table_name');

// 删除表
await client.dropTable('table_name');
```

#### 3. 数据插入

支持单条和批量数据插入：

```typescript
// 插入单条记录
await table.insertOne(
  [1, '标题', '内容', [0.1, 0.2, 0.3]],
  ['id', 'title', 'content', 'vector']
);

// 批量插入
const data = [
  [1, '文档1', '内容1', [0.1, 0.2, 0.3]],
  [2, '文档2', '内容2', [0.4, 0.5, 0.6]],
  [3, '文档3', '内容3', [0.7, 0.8, 0.9]]
];
await table.insertMulti(data, ['id', 'title', 'content', 'vector']);
```

#### 4. CRUD 操作

支持完整的数据增删改查操作：

```typescript
// Upsert（插入或更新）
// 单条 upsert
await table.upsertOne(
  'id',  // indexColumn
  [1, '更新的内容', [0.1, 0.2, 0.3]],  // values
  ['id', 'content', 'vector'],  // columnNames
  true  // update: 冲突时执行更新
);

// 批量 upsert
await table.upsertMulti(
  'id',  // indexColumn
  [
    [1, '内容1', [0.1, 0.2, 0.3]],
    [2, '内容2', [0.4, 0.5, 0.6]]
  ],
  ['id', 'content', 'vector'],  // columnNames
  true,  // update
  ['content', 'vector']  // updateColumns: 指定更新的列
);

// Update（更新）
await table.update(
  ['content', 'updated_at'],  // columns
  ['新内容', '2026-01-22'],  // values
  undefined,  // tableAlias
  undefined,  // fromTable
  undefined,  // fromAlias
  'id = 1'  // condition
);

// 带表别名和 FROM 子句的更新
await table.update(
  ['status'],  // columns
  ['active'],  // values
  't1',  // tableAlias
  'other_table',  // fromTable
  't2',  // fromAlias
  't1.id = t2.ref_id AND t2.flag = true'  // condition
);

// Delete（删除）
await table.delete('id > 100');  // 删除满足条件的记录

// Truncate（清空）
await table.truncate();  // 清空表中所有数据，保留表结构

// Overwrite（覆盖）
// 方式1：使用值覆盖
await table.overwrite([
  [1, '新数据1', [0.1, 0.2, 0.3]],
  [2, '新数据2', [0.4, 0.5, 0.6]]
]);

// 方式2：使用查询结果覆盖
const sourceTable = await client.openTable('source_table');
await table.overwrite(undefined, sourceTable.select('*').where('active = true'));

// Drop（删除表）
await table.drop();  // 删除整个表
```

#### 5. 向量索引

为向量列创建高效的检索索引：

```typescript
// 设置单个向量索引
await table.setVectorIndex(
  'vector',  // column
  'Cosine',  // distanceMethod: "Euclidean", "InnerProduct", "Cosine"
  'rabitq',  // baseQuantizationType: "sq8", "sq8_uniform", "fp16", "fp32", "rabitq"
  64,  // maxDegree
  400,  // efConstruction
  true,  // useReorder
  'fp32',  // preciseQuantizationType
  'block_memory_io',  // preciseIoType
  4096,  // maxTotalSizeToMergeMb: 磁盘合并时数据的最大文件大小，单位MB
  16  // buildThreadCount: 索引构建过程中使用的线程数
);

// 设置多个向量索引
await table.setVectorIndexes({
  content_vector: {
    distanceMethod: 'Cosine',
    baseQuantizationType: 'rabitq',
    maxDegree: 64,
    efConstruction: 400,
    useReorder: true,
    preciseQuantizationType: 'fp32',
    maxTotalSizeToMergeMb: 4096,
    buildThreadCount: 16
  },
  title_vector: {
    distanceMethod: 'Euclidean',
    baseQuantizationType: 'rabitq',
    maxDegree: 32,
    efConstruction: 200,
    useReorder: true,
    preciseQuantizationType: 'fp32',
    maxTotalSizeToMergeMb: 4096,
    buildThreadCount: 16
  }
});

// 删除所有向量索引
await table.deleteVectorIndexes();
```

#### 6. 向量检索

执行语义相似性检索：

```typescript
// 基本向量检索
const queryVector = [0.1, 0.2, 0.3];
const results = await table.searchVector(
  queryVector,  // vector
  'vector',  // column
  undefined,  // outputName
  'Cosine'  // distanceMethod
).fetchall();

// 带输出别名的检索
const resultsWithAlias = await table.searchVector(
  queryVector,  // vector
  'vector',  // column
  'similarity_score',  // outputName
  'Cosine'  // distanceMethod
).fetchall();
```

#### 7. 数据查询

支持基于主键的精确查询：

```typescript
// 根据主键查询单条记录
const result = await table.getByKey(
  'id',  // keyColumn
  1,  // keyValue
  ['id', 'content', 'vector']  // returnColumns: 可选，不指定则返回所有列
).fetchone();

// 根据主键列表批量查询
const results = await table.getMultiByKeys(
  'id',  // keyColumn
  [1, 2, 3],  // keyValues
  ['id', 'content']  // returnColumns: 可选，不指定则返回所有列
).fetchall();
```

#### 8. 向量索引管理

查询和管理向量索引信息：

```typescript
// 获取向量索引信息
const indexInfo = await table.getVectorIndexInfo();
if (indexInfo) {
  console.log('当前向量索引配置:', indexInfo);
} else {
  console.log('未找到向量索引配置');
}

// 索引信息示例返回格式
// {
//     "vector_column": {
//         "algorithm": "HGraph",
//         "distance_method": "Cosine",
//         "builder_params": {
//             "max_degree": 64,
//             "ef_construction": 400,
//             "base_quantization_type": "rabitq",
//             "use_reorder": true,
//             "precise_quantization_type": "fp32",
//             "precise_io_type": "block_memory_io",
//             "max_total_size_to_merge_mb": 4096,
//             "build_thread_count": 16
//         }
//     }
// }
```

#### 9. 全文检索索引

为文本列创建全文检索索引：

```typescript
// 创建全文索引
await table.createTextIndex(
  'ft_idx_content',  // indexName
  'content',  // column
  'jieba'  // tokenizer: "jieba", "ik", "icu", "whitespace", "standard", "simple", "keyword", "ngram", "pinyin"
);

// 设置全文索引（修改现有索引的分词器）
await table.setTextIndex(
  'ft_idx_content',  // indexName
  'ik'  // tokenizer
);

// 删除全文索引
await table.dropTextIndex('ft_idx_content');
```

#### 10. 全文检索

执行全文检索查询：

```typescript
// 基本全文检索
const results = await table.searchText(
  'content',  // column
  '机器学习',  // expression
  0,  // minThreshold
  true,  // returnScore
  true  // returnAllColumns
).fetchall();

// 带分数返回的全文检索
const resultsWithScore = await table.searchText(
  'content',  // column
  '深度学习',  // expression
  0,  // minThreshold
  true,  // returnScore
  false,  // returnAllColumns
  'relevance_score'  // returnScoreName
).select(['id', 'title', 'content']).fetchall();

// 使用不同的检索模式
// 关键词模式（默认）
const matchResults = await table.searchText(
  'content',  // column
  'python programming',  // expression
  0,  // minThreshold
  true,  // returnScore
  false,  // returnAllColumns
  'text_search',  // returnScoreName
  'match',  // mode
  'AND'  // operator: 要求同时包含所有关键词
).fetchall();

// 短语模式
const phraseResults = await table.searchText(
  'content',  // column
  'machine learning',  // expression
  0, true, false, 'text_search',
  'phrase'  // mode: 精确短语匹配
).fetchall();

// 自然语言模式
const nlResults = await table.searchText(
  'content',  // column
  '+python -java',  // expression: 必须包含python，不能包含java
  0, true, false, 'text_search',
  'natural_language'  // mode
).fetchall();

// 术语检索
const termResults = await table.searchText(
  'content',  // column
  'python',  // expression
  0, true, false, 'text_search',
  'term'  // mode: 对expression不做分词或其他处理，直接去索引中精确匹配
).fetchall();
```

#### 11. 高级查询构建

使用查询构建器进行复杂查询：

```typescript
import { Filter, AndFilter, OrFilter, NotFilter } from 'hologres-search-sdk';

// 组合全文检索和过滤条件
const results = await table.searchText(
  'content',
  '人工智能',
  0, true, false, 'score'
)
  .where("publish_date > '2023-01-01'")
  .orderBy('score', 'desc')
  .limit(10)
  .fetchall();

// 使用过滤器表达式
const filteredResults = await table.select(['id', 'title', 'content'])
  .where(
    AndFilter(
      Filter("category = 'technology'"),
      Filter('views > 1000')
    )
  )
  .orderBy('views', 'desc')
  .fetchall();

// 使用或过滤器表达式（方法链式调用）
const orResults = await table.select(['id', 'title', 'content'])
  .where(
    Filter("category = 'technology'").or(Filter('views > 1000'))
  )
  .orderBy('views', 'desc')
  .fetchall();

// 使用 NOT 过滤器
const notDeleted = await table.select(['id', 'title', 'content'])
  .where(Filter("deleted = true").not())
  .fetchall();

// 使用 TextSearchFilter 在 WHERE 子句中进行全文检索
const textFilterResults = await table.select(['id', 'content'])
  .where(TextSearchFilter('content', '机器学习', 0.5, {
    mode: 'match',
    operator: 'AND',
    tokenizer: 'jieba'
  }))
  .limit(10)
  .fetchall();

// 使用分词功能
const tokenizeResults = await table.select(['id', 'content'])
  .selectTokenize(
    'content',  // column
    undefined,  // text
    'tokens',  // outputName
    'jieba'  // tokenizer
  )
  .limit(5)
  .fetchall();
```

#### 12. 表连接查询

支持多表连接查询：

```typescript
// 内连接
const table1 = await client.openTable('articles', 'a');
const table2 = await client.openTable('authors', 'b');

const joinResults = await table1.select(['a.id', 'a.title', 'b.name'])
  .innerJoin('authors', 'a.author_id = b.id', 'b')
  .where("a.publish_date > '2023-01-01'")
  .fetchall();

// 左连接
const leftJoinResults = await table1.select(['a.id', 'a.title', 'b.name'])
  .leftJoin('authors', 'a.author_id = b.id', 'b')
  .fetchall();

// 右连接
const rightJoinResults = await table1.select(['a.id', 'a.title', 'b.name'])
  .rightJoin('authors', 'a.author_id = b.id', 'b')
  .fetchall();

// 全外连接
const fullJoinResults = await table1.select(['a.id', 'a.title', 'b.name'])
  .fullJoin('authors', 'a.author_id = b.id', 'b')
  .fetchall();

// 交叉连接
const crossJoinResults = await table1.select(['a.id', 'b.category'])
  .crossJoin('categories', 'c')
  .fetchall();
```

#### 13. GUC 配置

管理全局用户配置（GUC）设置：

```typescript
// 设置 GUC 参数
await client.setGuc('hg_experimental_enable_vector_disk_mode', 'on');

// 在数据库级别设置 GUC 参数
await client.setGuc('hg_experimental_enable_vector_disk_mode', 'on', true);

// 将 GUC 设置为 "on"
await client.setGucOn('hg_experimental_enable_vector_disk_mode');

// 将 GUC 设置为 "off"
await client.setGucOff('hg_experimental_enable_vector_disk_mode');

// 查看当前 GUC 值
const value = await client.showGuc('hg_experimental_enable_vector_disk_mode');
console.log('GUC 值:', value);
```

#### 14. 表元数据

查询表结构和列信息：

```typescript
// 获取所有列名
const columns = await table.getColumnNames();
console.log('列名:', columns);

// 获取主键列
const primaryKeys = await table.getPrimaryKeys();
console.log('主键:', primaryKeys);

// 获取完整表结构
const schema = await table.getTableSchema();
console.log('表结构:', schema);

// 清理表
await table.vacuum();
```

#### 15. 查询构建器

使用查询构建器创建自定义查询：

```typescript
// 从客户端构建查询
const query = client.buildQuery('my_table', 't');
const results = await query
  .select(['t.id', 't.name'])
  .where("t.status = 'active'")
  .orderBy('t.created_at', 'desc')
  .limit(10)
  .fetchall();

// 从表构建查询
const tableQuery = table.buildQuery();
const count = await tableQuery
  .select(['COUNT(*) as total'])
  .where('created_at > NOW() - INTERVAL \'7 days\'')
  .fetchone();

// 获取指定数量的结果
const batchResults = await table.select('*')
  .fetchmany(50);  // 获取最多 50 条结果

// 查看查询执行计划
const plan = await table.select('*')
  .where('id > 100')
  .explain();

// 查看实际执行的查询分析
const analyzePlan = await table.select('*')
  .where('id > 100')
  .explainAnalyze();
```

### 配置选项

#### 连接配置

```typescript
import type { ConnectionConfig } from 'hologres-search-sdk';

const config: ConnectionConfig = {
  host: 'your-host.com',
  port: 80,
  database: 'production_db',
  accessKeyId: 'user...',
  accessKeySecret: 'secret...',
  schema: 'analytics',     // 默认为 "public"
  autocommit: false        // 是否启用自动提交模式（默认：false）
};
```

#### 向量索引配置

- **distanceMethod**: 距离计算方法
  - `"Euclidean"`: 欧几里得距离
  - `"InnerProduct"`: 内积距离
  - `"Cosine"`: 余弦距离

- **baseQuantizationType**: 基础量化类型
  - `"sq8"`, `"sq8_uniform"`, `"fp16"`, `"fp32"`, `"rabitq"`
- **maxDegree**: 图构建过程中每个顶点尝试连接的最近邻数量 (默认: 64)
- **efConstruction**: 图构建过程中的检索深度控制 (默认: 400)
- **useReorder**: 是否使用 HGraph 高精度索引 (默认: false)
- **preciseQuantizationType**: 精确量化类型 (默认: "fp32")
- **preciseIOType**: 精确 IO 类型 (默认: "block_memory_io")
- **maxTotalSizeToMergeMb**: 磁盘合并时数据的最大文件大小，单位MB (默认: 4096)
- **buildThreadCount**: 索引构建过程中使用的线程数 (默认: 16)

#### 全文检索配置

- **tokenizer**: 分词器类型
- **mode**: 全文检索模式
  - `match`: 关键词匹配，默认
  - `phrase`: 短语检索
  - `natural_language`: 自然语言检索
  - `term`: 术语检索
- **operator**: 关键词检索操作符 (仅适用于match模式, 默认: "OR")
- **分词过滤器**:
  - `lowercase`: 将token中的大写字母转为小写
  - `stop`: 移除停用词token
  - `stemmer`: 根据对应语言的语法规则将token转化为其对应的词干
  - `length`: 移除超过指定长度的token
  - `removepunct`: 移除只包含标点符号字符的token
  - `pinyin`: 拼音Token Filter

## 🔧 API 参考

### 主要类

- **`Client`**: 数据库客户端，管理连接和表操作
- **`HoloTable`**: 表操作接口，支持数据插入、向量检索和全文检索
- **`QueryBuilder`**: 查询构建器，支持链式调用构建复杂查询
- **`ConnectionConfig`**: 连接配置接口
- **`VectorIndexConfig`**: 向量索引配置接口

### 过滤器类

- **`Filter`**: 基础过滤器表达式工厂函数
- **`FilterExpression`**: 过滤器表达式类，支持 `.and()`, `.or()`, `.not()` 方法组合条件
- **`AndFilter`**: AND 逻辑过滤器工厂函数（将多个条件用 AND 组合）
- **`OrFilter`**: OR 逻辑过滤器工厂函数（将多个条件用 OR 组合）
- **`NotFilter`**: NOT 逻辑过滤器工厂函数（对条件取反）
- **`TextSearchFilter`**: 全文检索过滤器工厂函数，用于 WHERE 子句
- **`LogicalOperator`**: AND/OR 运算符枚举
- **`TextSearchFilterOptions`**: TextSearchFilter 的选项接口（mode、operator、tokenizer 等）

### 主要函数

**连接和表管理：**
- **`connect()`**: 创建并连接数据库客户端
- **`openTable()`**: 打开现有表
- **`checkTableExist()`**: 检查表是否存在
- **`dropTable()`**: 删除表

**数据操作：**
- **`insertOne()`**: 插入单条记录
- **`insertMulti()`**: 批量插入记录
- **`upsertOne()`**: 插入或更新单条记录（ON CONFLICT）
- **`upsertMulti()`**: 批量插入或更新记录
- **`update()`**: 更新指定条件的记录
- **`delete()`**: 删除满足条件的记录
- **`truncate()`**: 清空表中所有数据
- **`overwrite()`**: 覆盖表中所有数据
- **`drop()`**: 删除表
- **`getByKey()`**: 根据主键查询单条记录
- **`getMultiByKeys()`**: 根据主键列表批量查询

**向量检索：**
- **`setVectorIndex()`**: 设置单个向量索引
- **`setVectorIndexes()`**: 设置多个向量索引
- **`deleteVectorIndexes()`**: 删除所有向量索引
- **`getVectorIndexInfo()`**: 获取向量索引信息
- **`searchVector()`**: 执行向量检索

**全文检索：**
- **`createTextIndex()`**: 创建全文索引
- **`setTextIndex()`**: 修改全文索引
- **`dropTextIndex()`**: 删除全文索引
- **`resetTextIndex()`**: 重置全文索引
- **`getIndexProperties()`**: 获取索引属性
- **`showTokenizeEffect()`**: 显示文本的分词效果
- **`searchText()`**: 执行全文检索

**查询构建：**
- **`select()`**: 选择返回的列
- **`where()`**: 添加过滤条件
- **`andWhere()`**: 添加 AND 过滤条件
- **`orWhere()`**: 添加 OR 过滤条件
- **`orderBy()`**: 排序
- **`groupBy()`**: 分组
- **`limit()`**: 限制结果数量
- **`offset()`**: 跳过指定数量的结果
- **`join()`**: 表连接
- **`innerJoin()`**: 内连接
- **`leftJoin()`**: 左连接
- **`rightJoin()`**: 右连接
- **`fullJoin()`**: 全外连接
- **`crossJoin()`**: 交叉连接
- **`selectTokenize()`**: 显示分词效果
- **`selectTextSearch()`**: 在 SELECT 中进行全文检索
- **`whereTextSearch()`**: 在 WHERE 中进行全文检索过滤
- **`andWhereTextSearch()`**: 添加 AND 全文检索过滤条件
- **`orWhereTextSearch()`**: 添加 OR 全文检索过滤条件
- **`buildQuery()`**: 创建 QueryBuilder 实例
- **`minDistance()`**: 设置向量检索的最小距离阈值
- **`maxDistance()`**: 设置向量检索的最大距离阈值
- **`fetchmany()`**: 获取指定数量的结果
- **`explain()`**: 返回查询执行计划
- **`explainAnalyze()`**: 返回包含实际执行统计的查询执行计划

**GUC 配置：**
- **`setGuc()`**: 设置 GUC 参数
- **`setGucOn()`**: 将 GUC 参数设置为 "on"
- **`setGucOff()`**: 将 GUC 参数设置为 "off"
- **`showGuc()`**: 查看当前 GUC 值

**表元数据：**
- **`getColumnNames()`**: 获取所有列名
- **`getPrimaryKeys()`**: 获取主键列
- **`getTableSchema()`**: 获取完整表结构
- **`vacuum()`**: 清理表

### 异常类

- **`HoloSearchError`**: 基础异常类
- **`ConnectionError`**: 连接相关错误
- **`QueryError`**: 查询执行错误
- **`SqlError`**: SQL 生成错误
- **`TableError`**: 表操作错误
- **`ErrorDetails`**: 错误详情接口

### SQL 工具函数

- **`buildTextSearchSql()`**: 构建全文检索 SQL
- **`buildTokenizeSql()`**: 构建分词 SQL
- **`buildAnalyzerParamsSql()`**: 构建分析器参数 SQL
- **`quoteIdentifier()`**: 引用 SQL 标识符
- **`quoteLiteral()`**: 引用 SQL 字面量

### 类型定义

- **`DistanceType`**: 距离计算类型 (`'Euclidean'`, `'InnerProduct'`, `'Cosine'`)
- **`BaseQuantizationType`**: 基础量化类型 (`'sq8'`, `'sq8_uniform'`, `'fp16'`, `'fp32'`, `'rabitq'`)
- **`PreciseQuantizationType`**: 精确量化类型 (`'sq8'`, `'sq8_uniform'`, `'fp16'`, `'fp32'`)
- **`PreciseIOType`**: 精确 IO 类型 (`'block_memory_io'`, `'reader_io'`)
- **`TokenizerType`**: 分词器类型 (`'jieba'`, `'ik'`, `'icu'`, `'whitespace'`, `'standard'`, `'keyword'`, `'simple'`, `'ngram'`, `'pinyin'`)
- **`TextFilterType`**: 文本过滤器类型 (`'lowercase'`, `'stop'`, `'stemmer'`, `'length'`, `'removepunct'`, `'pinyin'`)
- **`TextSearchModeType`**: 全文检索模式 (`'match'`, `'phrase'`, `'natural_language'`, `'term'`)
- **`TextSearchOperatorType`**: 全文检索操作符 (`'AND'`, `'OR'`)
- **`PinyinFilterParamType`**: 拼音过滤器参数
- **`VectorSearchFunction`**: 距离类型到 SQL 函数的映射
- **`FilterParams`**: 过滤器参数接口
- **`TokenizerParams`**: 分词器参数接口
- **`TextSearchOptions`**: 全文检索选项接口
- **`FilterParamValue`**: 过滤器参数值类型

## 🛠️ 开发

### 环境要求

- Node.js 18+
- TypeScript 5+

### 安装依赖

```bash
npm install
```

### 常用命令

```bash
# 构建 SDK
npm run build

# 代码检查
npm run lint

# 代码格式化
npm run format
```

### 运行测试

#### 单元测试

单元测试无需数据库连接，用于测试各个独立组件：

```bash
# 运行单元测试
npm test

# 监听模式运行单元测试
npm run test:watch

# 运行单元测试并生成覆盖率报告
npm run test:coverage
```

#### 集成测试

集成测试需要连接真实的 Hologres 数据库。请配置以下环境变量：

```bash
# 必需的环境变量
export HOLO_HOST="your-hologres-host"
export HOLO_DATABASE="your-database"
export HOLO_ACCESS_KEY_ID="your-access-key-id"
export HOLO_ACCESS_KEY_SECRET="your-access-key-secret"

# 可选的环境变量
export HOLO_PORT="80"          # 默认值: 80
export HOLO_SCHEMA="public"    # 默认值: public
```

或者在项目根目录创建 `.env` 文件：

```bash
HOLO_HOST=your-hologres-host
HOLO_DATABASE=your-database
HOLO_ACCESS_KEY_ID=your-access-key-id
HOLO_ACCESS_KEY_SECRET="your-access-key-secret"  # 如果密码包含 # 等特殊字符，需要用引号包裹
HOLO_PORT=80
HOLO_SCHEMA=public
```

运行集成测试：

```bash
# 运行集成测试
npm run test:integration

# 监听模式运行集成测试
npm run test:integration:watch
```

> **注意**：如果未配置必需的环境变量，集成测试会自动跳过。

## 📦 发布流程

### 前置条件

发布前请确保：

- 已安装 Node.js 18+
- 拥有 npm 账户并有包发布权限
- 所有测试通过

### 发布检查清单

1. **运行所有测试**
   ```bash
   # 运行单元测试
   npm test

   # 运行集成测试（需要数据库连接）
   npm run test:integration
   ```

2. **检查代码质量**
   ```bash
   # 运行代码检查
   npm run lint

   # 检查代码格式
   npm run format:check
   ```

3. **构建项目**
   ```bash
   npm run build
   ```

4. **更新版本号**（如需要）
   ```bash
   # 补丁版本（Bug 修复）
   npm version patch

   # 次要版本（新功能，向后兼容）
   npm version minor

   # 主要版本（破坏性变更）
   npm version major
   ```

5. **验证 npm 登录状态**
   ```bash
   npm whoami
   ```
   如果未登录，执行：
   ```bash
   npm login
   ```

6. **发布到 npm**
   ```bash
   # 公开发布
   npm publish --access public

   # 公开发布
   npm publish --access public
   ```

   > **注意**：package.json 中的 `prepublishOnly` 脚本会在发布前自动执行 `npm run build`。

### 发布后验证

发布后，验证包是否可用：

```bash
npm view hologres-search-sdk versions --json
```

为发布版本创建 Git 标签：

```bash
git tag -a v$(node -p "require('./package.json').version") -m "发布版本 $(node -p "require('./package.json').version")"
git push origin --tags
```

更新 [CHANGELOG.md](CHANGELOG.md) 记录新版本详情。

## 📄 许可证

本项目采用 Apache-2.0 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情。

---

**Hologres Search SDK** - 让Hologres向量和全文检索变得简单高效 🚀
