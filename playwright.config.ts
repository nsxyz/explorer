import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: './tests/electron', testMatch: ['parity.spec.ts'], workers: 1, timeout: 120000, reporter: 'list' });
