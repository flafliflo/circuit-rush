import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  resolve: { preserveSymlinks: true },
  optimizeDeps: { noDiscovery: true, include: [] },
  build: {
    chunkSizeWarningLimit: 3200,
    rollupOptions: {
      input: ['index.html', 'play/index.html'],
      output: { manualChunks: { physics: ['@dimforge/rapier3d-compat'] } }
    }
  }
})
