import { defineConfig } from 'vitest/config';

// Só TS puro (sem React Native) é testado com Vitest: núcleo, conversão web e regras da demo.
export default defineConfig({
  test: {
    include: ['modules/**/src/nucleo/**/*.test.ts', 'modules/**/src/web/**/*.test.ts', 'src/**/*.test.ts'],
  },
});
