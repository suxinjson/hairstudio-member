import { createApp } from 'vue';
import App from './App.vue';
import './style.css';
import '../../src/relational-workspace.css';
import './admin-desktop.css';

const root = document.getElementById('app');
// 入口脚本能执行但应用无法启动(或分包文件加载失败)时,不能留下空白页。
function showFatal(message) {
  if (!root) return;
  const box = document.createElement('div'), text = document.createElement('p'), retry = document.createElement('button');
  box.setAttribute('role', 'alert');
  box.style.cssText = 'max-width:28rem;margin:20vh auto;padding:1.5rem;text-align:center;font:14px system-ui,sans-serif;color:#9f1239';
  text.textContent = message;
  retry.type = 'button'; retry.textContent = '刷新页面重试';
  retry.style.cssText = 'margin-top:1rem;padding:.5rem 1rem;border-radius:.75rem;border:0;background:#047857;color:#fff;font-weight:700;cursor:pointer';
  retry.addEventListener('click', () => location.reload());
  box.append(text, retry); root.replaceChildren(box);
}
// Vite 在动态导入的分包失败(网络中断、系统刚更新导致旧文件已删除)时触发该事件。
window.addEventListener('vite:preloadError', event => { event.preventDefault(); showFatal('页面文件加载失败，可能是网络中断或系统刚刚更新。请刷新页面重试。'); });

try {
  const app = createApp(App);
  app.config.errorHandler = (error, _instance, info) => { console.error('[admin]', info, error); };
  app.mount('#app');
} catch (error) {
  console.error('[admin] mount failed', error);
  showFatal('后台界面启动失败，请刷新页面重试。如果反复出现，请联系管理员。');
}
