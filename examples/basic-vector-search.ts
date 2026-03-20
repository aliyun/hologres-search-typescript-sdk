/**
 * Basic vector search example for Holo Search SDK.
 *
 * This example demonstrates vector indexing and similarity search using the TypeScript SDK.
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
    // Create table with vector columns
    const createTableSql = `
      CREATE TABLE IF NOT EXISTS test_table (
        id BIGINT PRIMARY KEY,
        feature1 FLOAT4[] CHECK (array_ndims(feature1) = 1 AND array_length(feature1, 1) = 4),
        feature2 FLOAT4[],
        name TEXT
      );
    `;
    await client.execute(createTableSql, false);
    const holoTable: HoloTable = await client.openTable('test_table');
    console.log(`Table '${holoTable.getName()}' created successfully.`);

    // Set vector index
    // Using Cosine distance with SQ8 uniform quantization
    await holoTable.setVectorIndex('feature1', 'Cosine', 'sq8_uniform');
    console.log("Vector index set successfully for column 'feature1'.");

    // Insert data with vectors
    await holoTable.insertMulti([
      [1, [0.1, 0.2, 0.3, 0.4], [0.5, 0.6, 0.7, 0.8], 'Alice'],
      [2, [1.1, 1.2, 1.3, 1.4], [1.5, 1.6, 1.7, 1.8], 'Bob'],
      [3, [2.1, 2.2, 2.3, 2.4], [2.5, 2.6, 2.7, 2.8], 'Bob'],
    ]);
    console.log('Data inserted successfully.');

    // Get vector index info
    const indexInfo = await holoTable.getVectorIndexInfo();
    console.log('Vector index info:', indexInfo);

    // Search vector with distance filter
    // Search for vectors similar to [0.3, 0.4, 0.5, 0.6] with minimum distance threshold
    const queryResult1 = await holoTable
      .searchVector([0.3, 0.4, 0.5, 0.6], 'feature1', 'distance')
      .minDistance(0.7)
      .fetchall();
    console.log('Query result1:', queryResult1);

    // Search vector with select, where, and limit
    // Find the closest Bob to the query vector
    const queryResult2 = await holoTable
      .searchVector([0.3, 0.4, 0.5, 0.6], 'feature1', 'distance')
      .select('id')
      .where("name = 'Bob'")
      .limit(1)
      .fetchone();
    console.log('Query result2:', queryResult2);

    // Get vector by key
    const queryResult3 = await holoTable.getByKey('id', 1).fetchone();
    console.log('Query result3:', queryResult3);

    // Get multiple vectors by keys
    const queryResult4 = await holoTable.getMultiByKeys('id', [1, 2]).fetchall();
    console.log('Query result4:', queryResult4);

    // Cleanup: Drop the table
    await holoTable.drop();
    console.log("Table 'test_table' dropped.");
  } finally {
    // Always disconnect to clean up resources
    await client.disconnect();
  }
}

// Run the example
main().catch(console.error);
