import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: '/admin/',
  publicDir: '../public',
  plugins: [
    vue(),
    tailwindcss()
  ],
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:48927',
        changeOrigin: true
      }
    }
  },
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: { main: 'index.html', platform: 'platform.html' },
      output: {
        manualChunks(id) {
          // 只匹配依赖包路径,避免把源码里名字含 xlsx/vue 的文件误并入依赖分包。
          // xlsx 只被动态 import 引用(导出时才下载),不会进入首屏 modulepreload。
          if (/node_modules[\\/]xlsx[\\/]/.test(id)) return 'xlsx';
          if (/node_modules[\\/](@vue|vue)[\\/]/.test(id)) return 'vue';
          if (/node_modules[\\/]lucide-vue-next[\\/]/.test(id)) return 'icons';
        }
      }
    }
  }
});
