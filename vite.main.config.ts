import { defineConfig } from 'vite'
import { resolve } from 'path'

export default defineConfig({
  build: {
    outDir: resolve(__dirname, 'dist/main'),
    emptyDirOnStart: true,
    lib: {
      entry: resolve(__dirname, 'src/main/index.ts'),
      formats: ['cjs'],
      fileName: () => 'index.js',
    },
    rollupOptions: {
      external: ['electron', 'electron-store', 'child_process', 'path', 'fs', 'os', 'events'],
    },
    minify: false,
  },
  resolve: {
    alias: {
      '@main': resolve(__dirname, 'src/main'),
    },
  },
})
