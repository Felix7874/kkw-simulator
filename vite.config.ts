import { defineConfig } from 'vitest/config';

// base: './' erzeugt relative Pfade – funktioniert auf GitHub Pages (Unterpfad /<repo>/)
// und Cloudflare Pages gleichermaßen.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    sourcemap: false,
  },
  worker: {
    format: 'es',
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 180000,
  },
});
