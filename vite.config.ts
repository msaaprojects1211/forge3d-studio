import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Base './' keeps builds compatible with GitHub Pages subpaths as well as Vercel root deploys.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    open: false,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          gradio: ['@gradio/client'],
        },
      },
    },
  },
});
