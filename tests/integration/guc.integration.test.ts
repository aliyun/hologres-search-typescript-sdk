/**
 * Integration tests for GUC (Global User Configuration) management.
 *
 * Tests GUC operations including get, set, enable, and disable with a real Hologres database.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Client } from '../../src';
import {
  shouldSkipIntegrationTests,
  createTestClient,
} from './setup';

describe.skipIf(shouldSkipIntegrationTests())(
  'GUC Configuration Integration Tests',
  () => {
    let client: Client;

    beforeAll(async () => {
      client = await createTestClient();
    });

    afterAll(async () => {
      await client.disconnect();
    });

    describe('showGuc()', () => {
      it('should get current GUC value', async () => {
        // Get a common Hologres GUC value
        const value = await client.showGuc('hg_experimental_enable_fixed_dispatcher');

        expect(value).toBeDefined();
        expect(typeof value).toBe('string');
      });

      it('should get work_mem GUC value', async () => {
        const value = await client.showGuc('work_mem');

        expect(value).toBeDefined();
        expect(typeof value).toBe('string');
      });
    });

    describe('setGuc()', () => {
      it('should set session-level GUC value', async () => {
        // Set a session-level GUC
        await client.setGuc('hg_experimental_enable_fixed_dispatcher', 'on', false);

        // Verify the value was set
        const value = await client.showGuc('hg_experimental_enable_fixed_dispatcher') as string;
        expect(value.toLowerCase()).toBe('on');
      });

      it('should set GUC value to different values', async () => {
        // Set to 'on'
        await client.setGuc('hg_experimental_enable_fixed_dispatcher', 'on', false);
        let value = await client.showGuc('hg_experimental_enable_fixed_dispatcher') as string;
        expect(value.toLowerCase()).toBe('on');

        // Set to 'off'
        await client.setGuc('hg_experimental_enable_fixed_dispatcher', 'off', false);
        value = await client.showGuc('hg_experimental_enable_fixed_dispatcher') as string;
        expect(value.toLowerCase()).toBe('off');
      });
    });

    describe('setGucOn()', () => {
      it('should enable a GUC setting', async () => {
        await client.setGucOn('hg_experimental_enable_fixed_dispatcher', false);

        const value = await client.showGuc('hg_experimental_enable_fixed_dispatcher') as string;
        expect(value.toLowerCase()).toBe('on');
      });
    });

    describe('setGucOff()', () => {
      it('should disable a GUC setting', async () => {
        await client.setGucOff('hg_experimental_enable_fixed_dispatcher', false);

        const value = await client.showGuc('hg_experimental_enable_fixed_dispatcher') as string;
        expect(value.toLowerCase()).toBe('off');
      });
    });

    describe('GUC persistence within session', () => {
      it('should maintain GUC value throughout session', async () => {
        // Set value
        await client.setGuc('hg_experimental_enable_fixed_dispatcher', 'on', false);

        // Execute some queries
        await client.execute('SELECT 1', true);
        await client.execute('SELECT 2', true);

        // Value should still be set
        const value = await client.showGuc('hg_experimental_enable_fixed_dispatcher') as string;
        expect(value.toLowerCase()).toBe('on');
      });
    });

    describe('Common Hologres GUC settings', () => {
      it('should handle hg_experimental_enable_result_cache', async () => {
        // Get current value
        const originalValue = await client.showGuc('hg_experimental_enable_result_cache') as string;

        // Toggle
        const newValue = originalValue.toLowerCase() === 'on' ? 'off' : 'on';
        await client.setGuc('hg_experimental_enable_result_cache', newValue, false);

        // Verify
        const currentValue = await client.showGuc('hg_experimental_enable_result_cache') as string;
        expect(currentValue.toLowerCase()).toBe(newValue);

        // Restore
        await client.setGuc('hg_experimental_enable_result_cache', originalValue, false);
      });

      it('should handle statement_timeout', async () => {
        // Set statement timeout
        await client.setGuc('statement_timeout', '60000', false);

        const value = await client.showGuc('statement_timeout');
        expect(value).toBeDefined();
      });
    });

    describe('Error handling', () => {
      it('should handle invalid GUC name gracefully', async () => {
        // Trying to get an invalid GUC should throw or return error
        await expect(
          client.showGuc('this_is_not_a_valid_guc_name_12345')
        ).rejects.toThrow();
      });
    });
  }
);
