import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss()
  ],
  server: {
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
      output: {
        // 给依赖包固定、有意义的分包名(原先 Vue 运行时被并进名为 useModalLayers 的业务分包),便于长期缓存。
        manualChunks(id) {
          if (/node_modules[\\/](@vue|vue)[\\/]/.test(id)) return 'vue';
          if (/node_modules[\\/]lucide-vue-next[\\/]/.test(id)) return 'icons';
        }
      }
    }
  }
});
