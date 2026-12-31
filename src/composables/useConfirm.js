import { onScopeDispose, shallowRef } from 'vue';

// 共享的确认对话框状态，配合 ConfirmModal 使用，替代原生 confirm()。
//   const { confirmation, ask, finish } = useConfirm();
//   if (!await ask({ type: 'danger', title: '…', message: '…', confirmText: '退出所有设备' })) return;
//   <ConfirmModal :modal="confirmation" @cancel="finish(false)" @accept="finish(true)" />
export function useConfirm() {
  const confirmation = shallowRef(null);
  function finish(accept) {
    const current = confirmation.value;
    confirmation.value = null;
    current?.resolve(accept);
  }
  function ask(settings) {
    return new Promise(resolve => { finish(false); confirmation.value = { ...settings, resolve }; });
  }
  onScopeDispose(() => finish(false));
  return { confirmation, ask, finish };
}