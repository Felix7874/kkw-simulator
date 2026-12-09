import { defineConfig } from 'vitest/config';

// base: './' erzeugt relative Pfade – funktioniert auf GitHub Pages (Unterpfad /<repo>/)
// und Cloudflare Pages gleichermaßen.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    sourcemap: false,
    rolldownOptions: {
      output: {
        // Three.js als eigener Chunk: ändert sich zwischen Versionen der Seite selten und bleibt im Browser-Cache
        codeSplitting: {
          groups: [{ name: 'three', test: /node_modules[\\/]three/ }],
        },
      },
    },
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
