/**
 * Integration test setup and utilities.
 *
 * This module provides helper functions and configuration for integration tests
 * that connect to a real Hologres database.
 */

import type { ConnectionConfig } from '../../src/types';
import { Client } from '../../src/client';

/**
 * Get connection configuration from environment variables.
 * Returns null if required variables are not set.
 */
export function getConnectionConfig(): ConnectionConfig | null {
  const host = process.env.HOLO_HOST;
  const database = process.env.HOLO_DATABASE;
  const accessKeyId = process.env.HOLO_ACCESS_KEY_ID;
  const accessKeySecret = process.env.HOLO_ACCESS_KEY_SECRET;

  // Check if all required environment variables are set
  if (!host || !database || !accessKeyId || !accessKeySecret) {
    return null;
  }

  return {
    host,
    port: parseInt(process.env.HOLO_PORT || '80', 10),
    database,
    accessKeyId,
    accessKeySecret,
    schema: process.env.HOLO_SCHEMA || 'public',
  };
}

/**
 * Check if integration tests should be skipped.
 * Tests are skipped when database connection is not configured.
 */
export function shouldSkipIntegrationTests(): boolean {
  return getConnectionConfig() === null;
}

/**
 * Get the skip reason message for integration tests.
 */
export function getSkipReason(): string {
  return 'Integration tests skipped: HOLO_HOST, HOLO_DATABASE, HOLO_ACCESS_KEY_ID, and HOLO_ACCESS_KEY_SECRET environment variables are required';
}

/**
 * Generate a unique table name with timestamp and random suffix.
 * This prevents conflicts when running tests in parallel or repeatedly.
 *
 * @param prefix - Table name prefix
 * @returns Unique table name
 */
export function generateTableName(prefix: string): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  return `${prefix}_${timestamp}_${random}`;
}

/**
 * Clean up a test table by dropping it.
 *
 * @param client - Connected client instance
 * @param tableName - Table name to drop
 */
export async function cleanupTable(
  client: Client,
  tableName: string
): Promise<void> {
  try {
    await client.dropTable(tableName);
  } catch {
    // Ignore errors if table doesn't exist
  }
}

/**
 * Clean up multiple test tables.
 *
 * @param client - Connected client instance
 * @param tableNames - Array of table names to drop
 */
export async function cleanupTables(
  client: Client,
  tableNames: string[]
): Promise<void> {
  for (const tableName of tableNames) {
    await cleanupTable(client, tableName);
  }
}

/**
 * Create a connected client for integration tests.
 * Throws an error if connection config is not available.
 *
 * @returns Connected Client instance
 */
export async function createTestClient(): Promise<Client> {
  const config = getConnectionConfig();
  if (!config) {
    throw new Error(getSkipReason());
  }

  const client = new Client(config);
  await client.connect();
  return client;
}

/**
 * Test utilities for common operations.
 */
export const TestUtils = {
  /**
   * Wait for a specified duration.
   * Useful for waiting for indexes to be built.
   *
   * @param ms - Milliseconds to wait
   */
  async sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  },

  /**
   * Generate sample vector data.
   *
   * @param dimensions - Number of dimensions
   * @param seed - Optional seed for reproducibility
   * @returns Array of float values
   */
  generateVector(dimensions: number, seed?: number): number[] {
    const vector: number[] = [];
    let value = seed ?? Math.random();
    for (let i = 0; i < dimensions; i++) {
      vector.push(parseFloat((value + i * 0.1).toFixed(4)));
    }
    return vector;
  },

  /**
   * Generate multiple sample vectors.
   *
   * @param count - Number of vectors to generate
   * @param dimensions - Number of dimensions per vector
   * @returns Array of vectors
   */
  generateVectors(count: number, dimensions: number): number[][] {
    const vectors: number[][] = [];
    for (let i = 0; i < count; i++) {
      vectors.push(this.generateVector(dimensions, i * 0.5));
    }
    return vectors;
  },
};

/**
 * Sample test data for CRUD operations.
 */
export const SampleData = {
  users: [
    { id: 1, name: 'Alice', age: 25, city: 'New York' },
    { id: 2, name: 'Bob', age: 30, city: 'San Francisco' },
    { id: 3, name: 'Charlie', age: 22, city: 'Los Angeles' },
    { id: 4, name: 'David', age: 35, city: 'Chicago' },
    { id: 5, name: 'Eve', age: 28, city: 'Boston' },
  ],

  textContent: [
    { id: 1, content: '长江是中国第一大河，世界第三长河，全长约6,300公里。' },
    { id: 2, content: 'Li was born in 1962 in Wendeng County, Shandong.' },
    { id: 3, content: 'He graduated from the department of physics at Shandong University.' },
    { id: 4, content: '春节，即农历新年，是中国最重要的传统节日。' },
    { id: 5, content: 'Shandong has dozens of universities.' },
  ],
};
