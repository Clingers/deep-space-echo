import { defineConfig } from 'vite';

// 相对 base，构建产物可部署到任意子路径或静态托管（dist/ 用 npm run preview 本地预览）。
export default defineConfig({
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: true,
  },
});
