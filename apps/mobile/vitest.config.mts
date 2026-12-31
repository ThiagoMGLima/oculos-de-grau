import { defineConfig } from 'vitest/config';

// Só TS puro (sem React Native) é testado com Vitest: núcleo, conversão web e regras da demo.
export default defineConfig({
  test: {
    include: ['modules/**/src/**/*.test.ts', 'src/**/*.test.ts'],
  },
});
