import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@modules': path.resolve(import.meta.dirname, 'src/modules'),
      '@shared': path.resolve(import.meta.dirname, 'src/shared'),
      '@infrastructure': path.resolve(import.meta.dirname, 'src/infrastructure'),
      '@config': path.resolve(import.meta.dirname, 'src/config'),
      '@bootstrap': path.resolve(import.meta.dirname, 'src/bootstrap'),
      '@health': path.resolve(import.meta.dirname, 'src/health'),
      '@test': path.resolve(import.meta.dirname, 'test'),
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'test/unit/**/*.test.ts'],
    exclude: ['src/**/*.integration.test.ts'],
    environment: 'node',
  },
});
