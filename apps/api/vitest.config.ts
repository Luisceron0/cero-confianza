import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        'src/lambda.ts',
        'src/ask-lambda.ts',
        'src/dev-server.ts',
        'src/abuse-check.ts',
      ],
    },
  },
});
