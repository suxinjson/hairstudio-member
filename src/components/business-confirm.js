import { onScopeDispose, shallowRef } from 'vue';

// 应用内二次确认：配合 ConfirmModal.vue 使用，替代原生 window.confirm。
//   const confirmation = useBusinessConfirm();
//   if (await confirmation.ask({ title, message, confirmText })) { ... }
//   <ConfirmModal :modal="confirmation.modal.value" @accept="confirmation.accept" @cancel="confirmation.cancel" />
export function useBusinessConfirm() {
  const modal = shallowRef(null);
  let pending = null;
  function settle(value) {
    const resolve = pending;
    pending = null;
    modal.value = null;
    resolve?.(value);
  }
  function ask(settings) {
    settle(false);
    return new Promise(resolve => { pending = resolve; modal.value = { type: 'danger', ...settings }; });
  }
  onScopeDispose(() => settle(false));
  return { modal, ask, accept: () => settle(true), cancel: () => settle(false) };
}
