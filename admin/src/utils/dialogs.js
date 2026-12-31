import { onScopeDispose, reactive, watch } from 'vue';

// 后台统一的确认/提示对话框。App 挂载 AdminDialogHost 后使用自定义弹窗;
// 单独挂载某个视图(没有 Host)时退回浏览器原生 confirm/alert,保证不会静默失败。
export const dialogState = reactive({ open: false, kind: 'confirm', title: '', message: '', confirmText: '确定', cancelText: '取消', danger: false });
let hosts = 0, resolveCurrent = null, queue = Promise.resolve(), hostGeneration = 0;

export function registerDialogHost() {
  hosts++;
  return () => {
    hosts--;
    if (!hosts) { hostGeneration++; settle(false); }
  };
}
export function settle(result) {
  dialogState.open = false;
  const done = resolveCurrent; resolveCurrent = null;
  done?.(result);
}
function show(options, signal) {
  const generation = hostGeneration;
  const run = () => new Promise(resolve => {
    if (signal?.aborted || generation !== hostGeneration) return resolve(false);
    const cancel = () => settle(false);
    signal?.addEventListener('abort', cancel, { once: true });
    Object.assign(dialogState, { kind: 'confirm', title: '', message: '', confirmText: '确定', cancelText: '取消', danger: false, ...options, open: true });
    resolveCurrent = result => { signal?.removeEventListener('abort', cancel); resolve(result); };
  });
  const next = queue.then(run, run);
  queue = next.then(() => {}, () => {});
  return next;
}

export function confirmDialog({ title = '请确认', message = '', confirmText = '确定', cancelText = '取消', danger = false } = {}, signal) {
  if (!hosts) return Promise.resolve(Boolean(globalThis.confirm?.([title, message].filter(Boolean).join('\n'))));
  return show({ kind: 'confirm', title, message, confirmText, cancelText, danger }, signal);
}

// 确认只属于发起它的页面和登录身份。取消时同时作废排队中的请求。
export function useSessionConfirm(session) {
  let controller = new AbortController();
  watch([() => session.user.value?.storeId, () => session.user.value?.id,
    () => session.user.value?.role, session.isLocked], () => {
    controller.abort();
    controller = new AbortController();
  }, { flush: 'sync' });
  onScopeDispose(() => controller.abort());
  return async options => {
    const { signal } = controller;
    if (signal.aborted || !session.user.value || !await confirmDialog(options, signal)) return false;
    // 其他标签页可能已写入新会话，storage 事件尚未到达。
    session.restoreSession();
    return !signal.aborted;
  };
}
export async function noticeDialog({ title = '提示', message = '', confirmText = '知道了' } = {}) {
  if (!hosts) { globalThis.alert?.([title, message].filter(Boolean).join('\n')); return; }
  await show({ kind: 'notice', title, message, confirmText });
}
