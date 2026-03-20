/**
 * Basic CRUD (Create, Read, Update, Delete) example for Holo Search SDK.
 *
 * This example demonstrates fundamental database operations using the TypeScript SDK.
 */

import { connect, type Client, type HoloTable } from '../src';

async function main(): Promise<void> {
  // 1. Connect to Hologres
  // Note: Replace with your actual connection details
  const client: Client = await connect({
    host: 'localhost',
    port: 80,
    database: 'holo_search_sdk',
    accessKeyId: 'access_key_id',
    accessKeySecret: 'access_key_secret',
  });

  try {
    // 2. Setup: Create a table for demonstration
    const tableName = 'crud_example_table';
    // Use execute to run standard DDL
    const createTableSql = `
      CREATE TABLE IF NOT EXISTS ${tableName} (
        id INT PRIMARY KEY,
        name TEXT,
        age INT,
        city TEXT
      );
    `;
    await client.execute(createTableSql, false);

    // Open the table for SDK operations
    const table: HoloTable = await client.openTable(tableName);
    console.log(`Table '${tableName}' is ready.`);

    // 3. Create (Insert)
    // Insert a single record
    await table.insertOne([1, 'Alice', 25, 'New York']);

    // Insert multiple records
    await table.insertMulti([
      [2, 'Bob', 30, 'San Francisco'],
      [3, 'Charlie', 22, 'Los Angeles'],
      [4, 'David', 35, 'Chicago'],
    ]);
    console.log('Data inserted successfully.');

    // 4. Read (Query)
    // Read one record by primary key
    const alice = await table.getByKey('id', 1).fetchone();
    console.log(`Read by key (id=1):`, alice);

    // Read multiple records by keys
    const others = await table.getMultiByKeys('id', [2, 3]).fetchall();
    console.log(`Read by multiple keys (id in [2, 3]):`, others);

    // General query with filters, ordering, and limit
    const results = await table
      .select(['name', 'age'])
      .where('age > 25')
      .orderBy('age', 'asc')
      .limit(10)
      .fetchall();
    console.log(`Read with select and where (age > 25):`, results);

    // 5. Update
    // Update specific columns based on a condition
    await table.update(['age', 'city'], [26, 'Boston'], undefined, undefined, undefined, 'id = 1');
    const updatedAlice = await table.getByKey('id', 1).fetchone();
    console.log(`After update (id=1):`, updatedAlice);

    // Upsert (Insert or Update on conflict)
    // If id=4 exists, update its name and age, otherwise insert.
    await table.upsertOne(
      'id',
      [4, 'Dave', 36, 'Chicago'],
      ['id', 'name', 'age', 'city'],
      true
    );
    const upsertedDavid = await table.getByKey('id', 4).fetchone();
    console.log(`After upsert (id=4):`, upsertedDavid);

    // 6. Delete
    // Delete a record based on a condition
    await table.delete('id = 3');

    // Verify deletion by counting records
    const remainingCount = await table.select('count(*)').fetchone();
    console.log(`After delete (id=3), remaining records:`, remainingCount);

    // 7. Truncate
    // Truncate removes all rows from the table but keeps the table structure
    await table.truncate();
    const countAfterTruncate = await table.select('count(*)').fetchone();
    console.log(`After truncate, record count:`, countAfterTruncate);

    // Re-insert some data for overwrite demonstration
    await table.insertMulti([
      [1, 'Alice', 26, 'Boston'],
      [4, 'Dave', 36, 'Chicago'],
      [5, 'Emma', 24, 'Houston'],
    ]);
    const currentRecords = await table.select('*').fetchall();
    console.log(`Re-inserted data for overwrite demo. Current records:`, currentRecords);

    // 8. Overwrite
    // Overwrite replaces all data in the table with new data
    // Method 1: Overwrite with values
    await table.overwrite([
      [10, 'Eve', 28, 'Seattle'],
      [11, 'Frank', 32, 'Portland'],
      [12, 'Grace', 27, 'Austin'],
    ]);
    const countAfterOverwrite = await table.select('count(*)').fetchone();
    console.log(`After overwrite with values, record count:`, countAfterOverwrite);

    // Verify overwrite content
    const allRecords = await table.select('*').fetchall();
    console.log(`Records after overwrite:`, allRecords);

    // Method 2: Overwrite with query result from another table
    // Create a temporary source table
    const sourceTableName = 'crud_source_table';
    const createSourceSql = `
      CREATE TABLE IF NOT EXISTS ${sourceTableName} (
        id INT PRIMARY KEY,
        name TEXT,
        age INT,
        city TEXT
      );
    `;
    await client.execute(createSourceSql, false);
    const sourceTable: HoloTable = await client.openTable(sourceTableName);

    // Insert data into source table
    await sourceTable.insertMulti([
      [20, 'Henry', 40, 'Denver'],
      [21, 'Iris', 29, 'Miami'],
    ]);

    // Overwrite target table with data from source table
    await table.overwrite(undefined, sourceTable.select('*'));
    const countAfterQueryOverwrite = await table.select('count(*)').fetchone();
    console.log(`After overwrite with query, record count:`, countAfterQueryOverwrite);

    // Verify overwrite with query result
    const finalRecords = await table.select('*').fetchall();
    console.log(`Final records after query overwrite:`, finalRecords);

    // 9. Cleanup: Drop the tables
    await sourceTable.drop();
    console.log(`Table '${sourceTableName}' dropped.`);

    await table.drop();
    console.log(`Table '${tableName}' dropped.`);
  } finally {
    // Always disconnect to clean up resources
    await client.disconnect();
  }
}

// Run the example
main().catch(console.error);
