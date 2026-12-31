import { useConfirm } from './composables/useConfirm.js';

// 设置页内的确认对话框：薄封装 P 路的 useConfirm（配合 ConfirmModal 的 modal / accept / cancel），
// 默认按“危险操作”样式，按钮文案由调用方写成具体动作。必须在 setup 中调用。
export function useSettingsConfirm() {
  const { confirmation, ask, finish } = useConfirm();
  return {
    modal: confirmation,
    ask: settings => ask({ type: 'danger', confirmText: '确定', cancelText: '取消', ...settings }),
    accept: () => finish(true),
    cancel: () => finish(false),
    dispose: () => finish(false)
  };
}
