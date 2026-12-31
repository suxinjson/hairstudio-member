import { onMounted, onScopeDispose } from 'vue';

// 桌面键盘快捷键：按 “/” 聚焦头部搜索框（与常见网页一致）。Esc 的返回逻辑由各根组件处理。
// 在输入框、弹窗和带修饰键时不触发。
export function useGlobalShortcuts(win = globalThis.window) {
  function onKeyDown(event) {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.defaultPrevented) return;
    const doc = win.document, target = event.target;
    if (target?.matches?.('input, textarea, select, [contenteditable="true"]') || doc.querySelector('.app-modal-backdrop')) return;
    const search = doc.querySelector('.header-search-input');
    if (!search || search.closest('[inert]')) return;
    event.preventDefault();
    search.focus();
    search.select?.();
  }
  onMounted(() => win?.addEventListener('keydown', onKeyDown));
  onScopeDispose(() => win?.removeEventListener('keydown', onKeyDown));
}