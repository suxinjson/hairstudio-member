import { createApp } from 'vue';
import { Capacitor } from '@capacitor/core';
import './style.css';
import './relational-workspace.css';
import './mobile-workspace.css';
import './desktop-common.css';
import './desktop-workspace.css';
// 原生窗口已避开系统栏，不再叠加网页端的状态栏占位。
const native = Capacitor.isNativePlatform();
document.documentElement.classList.toggle('native-system-insets', native);
if (native) {
  // 原生壳保持固定缩放（系统字体缩放另由 MainActivity 控制，见 FIXES-P 待决策）。浏览器版允许缩放。
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover');
} else {
  document.body.classList.remove('select-none');
}
// 根路径保留收银界面；浏览器由在线客户端加载服务器账本。
// /admin/ 由独立的后台入口提供，原生 App 继续使用离线账本。
Promise.all([native ? import('./NativeCashier.vue') : import('./OnlineCashier.vue')])
  .then(([{ default: App }]) => createApp(App).mount('#app')).catch(error => {
    console.error('应用加载失败:', error);
    // 样式文件可能就是加载失败的原因，所以这里全部使用内联样式，并给出可点击的重试入口。
    const root = document.getElementById('app');
    root.setAttribute('role', 'alert');
    root.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;min-height:100vh;padding:24px;text-align:center;font:16px/1.6 sans-serif;color:#0f172a';
    const text = document.createElement('p');
    text.textContent = '应用加载失败，请检查网络后重试。';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = '重新加载';
    retry.style.cssText = 'min-height:48px;padding:0 28px;border:0;border-radius:12px;background:#167c68;color:#fff;font:700 16px sans-serif;cursor:pointer';
    retry.addEventListener('click', () => window.location.reload());
    root.replaceChildren(text, retry);
  });