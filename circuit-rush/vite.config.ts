import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  resolve: { preserveSymlinks: true },
  optimizeDeps: { noDiscovery: true, include: [] },
  build: {
    chunkSizeWarningLimit: 3200,
    rollupOptions: {
      output: { manualChunks: { physics: ['@dimforge/rapier3d-compat'] } }
    }
  }
})
