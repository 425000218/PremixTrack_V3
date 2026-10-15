import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Máy dev: client chạy cổng 5173, chuyển /api sang server NestJS (cổng 3000) — cùng origin, không cần bật CORS.
// Đổi đích bằng biến môi trường API_PROXY_TARGET khi server chạy cổng khác.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:3000', changeOrigin: false },
    },
  },
});
