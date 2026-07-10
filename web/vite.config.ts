import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, proxy API + artifact requests to the backend on :8080 so the
// frontend can be developed with hot-reload while talking to the real server.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8080',
      '/files': 'http://localhost:8080',
    },
  },
  build: {
    outDir: 'dist',
  },
});
