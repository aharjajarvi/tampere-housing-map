import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Pipeline output is served, and copied into builds, as static files.
  publicDir: 'data/processed',
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'happy-dom',
    include: ['tests/**/*.test.ts'],
  },
});
