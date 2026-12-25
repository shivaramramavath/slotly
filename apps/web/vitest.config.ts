import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, './src'),
      '@ui': resolve(import.meta.dirname, './src/shared/ui'),
      '@shared': resolve(import.meta.dirname, './src/shared'),
      '@features': resolve(import.meta.dirname, './src/features'),
      '@config': resolve(import.meta.dirname, './src/config'),
    },
  },
  test: {
    environment: 'node',
  },
});
