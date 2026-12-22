import { defineConfig } from 'vitest/config';

// Só o núcleo TS puro (sem React Native) é testado com Vitest.
export default defineConfig({
  test: {
    include: ['modules/**/src/nucleo/**/*.test.ts', 'src/**/*.test.ts'],
  },
});
