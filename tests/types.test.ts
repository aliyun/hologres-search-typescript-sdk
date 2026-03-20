/**
 * Tests for type definitions in Holo Search SDK.
 *
 * This module contains tests for data types and type validation.
 */

import { describe, it, expect } from 'vitest';
import { VectorSearchFunction } from '../src/types';
import type {
  ConnectionConfig,
  DistanceType,
  BaseQuantizationType,
  PreciseQuantizationType,
  PreciseIOType,
  TokenizerType,
  TextFilterType,
  TextSearchModeType,
  TextSearchOperatorType,
} from '../src/types';

describe('VectorSearchFunction', () => {
  it('should have correct mappings', () => {
    const expectedMappings: Record<DistanceType, string> = {
      Euclidean: 'approx_euclidean_distance',
      InnerProduct: 'approx_inner_product_distance',
      Cosine: 'approx_cosine_distance',
    };

    expect(VectorSearchFunction).toEqual(expectedMappings);
  });

  it('should have all expected keys', () => {
    const expectedKeys = new Set(['Euclidean', 'InnerProduct', 'Cosine']);
    const actualKeys = new Set(Object.keys(VectorSearchFunction));

    expect(actualKeys).toEqual(expectedKeys);
  });

  it('should have all expected values', () => {
    const expectedValues = new Set([
      'approx_euclidean_distance',
      'approx_inner_product_distance',
      'approx_cosine_distance',
    ]);
    const actualValues = new Set(Object.values(VectorSearchFunction));

    expect(actualValues).toEqual(expectedValues);
  });

  it('should access values correctly', () => {
    expect(VectorSearchFunction['Euclidean']).toBe('approx_euclidean_distance');
    expect(VectorSearchFunction['InnerProduct']).toBe('approx_inner_product_distance');
    expect(VectorSearchFunction['Cosine']).toBe('approx_cosine_distance');
  });
});

describe('Type Aliases', () => {
  describe('DistanceType', () => {
    it('should accept valid distance types', () => {
      const validDistances: DistanceType[] = ['Euclidean', 'InnerProduct', 'Cosine'];

      for (const distance of validDistances) {
        expect(['Euclidean', 'InnerProduct', 'Cosine']).toContain(distance);
      }
    });
  });

  describe('BaseQuantizationType', () => {
    it('should accept valid base quantization types', () => {
      const validQuantizations: BaseQuantizationType[] = [
        'sq8',
        'sq8_uniform',
        'fp16',
        'fp32',
        'rabitq',
      ];

      for (const quantization of validQuantizations) {
        expect(['sq8', 'sq8_uniform', 'fp16', 'fp32', 'rabitq']).toContain(quantization);
      }
    });
  });

  describe('PreciseQuantizationType', () => {
    it('should accept valid precise quantization types', () => {
      const validQuantizations: PreciseQuantizationType[] = ['sq8', 'sq8_uniform', 'fp16', 'fp32'];

      for (const quantization of validQuantizations) {
        expect(['sq8', 'sq8_uniform', 'fp16', 'fp32']).toContain(quantization);
      }
    });
  });

  describe('PreciseIOType', () => {
    it('should accept valid precise IO types', () => {
      const validIOTypes: PreciseIOType[] = ['block_memory_io', 'reader_io'];

      for (const ioType of validIOTypes) {
        expect(['block_memory_io', 'reader_io']).toContain(ioType);
      }
    });
  });

  describe('TokenizerType', () => {
    it('should accept valid tokenizer types', () => {
      const validTokenizers: TokenizerType[] = [
        'jieba',
        'ik',
        'icu',
        'whitespace',
        'standard',
        'keyword',
        'simple',
        'ngram',
        'pinyin',
      ];

      for (const tokenizer of validTokenizers) {
        expect(validTokenizers).toContain(tokenizer);
      }
    });
  });

  describe('TextFilterType', () => {
    it('should accept valid text filter types', () => {
      const validFilters: TextFilterType[] = [
        'lowercase',
        'stop',
        'stemmer',
        'length',
        'removepunct',
        'pinyin',
      ];

      for (const filter of validFilters) {
        expect(validFilters).toContain(filter);
      }
    });
  });

  describe('TextSearchModeType', () => {
    it('should accept valid text search mode types', () => {
      const validModes: TextSearchModeType[] = ['match', 'phrase', 'natural_language', 'term'];

      for (const mode of validModes) {
        expect(validModes).toContain(mode);
      }
    });
  });

  describe('TextSearchOperatorType', () => {
    it('should accept valid text search operator types', () => {
      const validOperators: TextSearchOperatorType[] = ['AND', 'OR'];

      for (const operator of validOperators) {
        expect(validOperators).toContain(operator);
      }
    });
  });
});

describe('ConnectionConfig Interface', () => {
  it('should accept valid configuration', () => {
    const config: ConnectionConfig = {
      host: 'localhost',
      port: 5432,
      database: 'test_db',
      accessKeyId: 'test_key_id',
      accessKeySecret: 'test_key_secret',
    };

    expect(config.host).toBe('localhost');
    expect(config.port).toBe(5432);
    expect(config.database).toBe('test_db');
    expect(config.accessKeyId).toBe('test_key_id');
    expect(config.accessKeySecret).toBe('test_key_secret');
  });

  it('should accept configuration with optional schema', () => {
    const config: ConnectionConfig = {
      host: 'localhost',
      port: 5432,
      database: 'test_db',
      accessKeyId: 'test_key_id',
      accessKeySecret: 'test_key_secret',
      schema: 'custom_schema',
    };

    expect(config.schema).toBe('custom_schema');
  });

  it('should accept configuration with optional autocommit', () => {
    const config: ConnectionConfig = {
      host: 'localhost',
      port: 5432,
      database: 'test_db',
      accessKeyId: 'test_key_id',
      accessKeySecret: 'test_key_secret',
      autocommit: true,
    };

    expect(config.autocommit).toBe(true);
  });
});

describe('Type Integration', () => {
  it('should work with VectorSearchFunction and DistanceType', () => {
    for (const distanceType of Object.keys(VectorSearchFunction) as DistanceType[]) {
      const functionName = VectorSearchFunction[distanceType];
      expect(typeof functionName).toBe('string');
      expect(functionName.startsWith('approx_')).toBe(true);
      expect(functionName.endsWith('_distance')).toBe(true);
    }
  });
});
