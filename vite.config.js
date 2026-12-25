import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/examples/jsm/')) return 'three-addons';
          if (id.includes('node_modules/three/')) return 'three';
        }
      }
    }
  },
  test: {
    include: ['tests/**/*.test.js']
  }
});
