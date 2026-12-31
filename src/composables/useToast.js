import { onScopeDispose, ref } from 'vue';

// 会自动消失的短提示。错误类、需要用户处理的信息仍应使用页面内的 role="alert" 面板。
export function useToast(duration = 3200) {
  const toast = ref('');
  let timer = null;
  function clear() { clearTimeout(timer); timer = null; toast.value = ''; }
  function show(text, ms = duration) {
    clearTimeout(timer);
    toast.value = text;
    timer = text ? setTimeout(clear, ms) : null;
  }
  onScopeDispose(() => clearTimeout(timer));
  return { toast, show, clear };
}