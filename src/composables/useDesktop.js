import { onScopeDispose, ref } from 'vue';

// 与 src/desktop-common.css 的断点保持一致：宽度 >= 1024px 使用桌面布局。
export const DESKTOP_QUERY = '(min-width: 1024px)';

// 响应式的“当前是否桌面布局”。没有 matchMedia（测试环境、极旧 WebView）时按手机处理。
export function useDesktop(query = DESKTOP_QUERY) {
  const isDesktop = ref(false);
  const media = globalThis.window?.matchMedia?.(query);
  if (!media) return isDesktop;
  const update = () => { isDesktop.value = media.matches; };
  update();
  if (media.addEventListener) media.addEventListener('change', update); else media.addListener?.(update);
  onScopeDispose(() => { if (media.removeEventListener) media.removeEventListener('change', update); else media.removeListener?.(update); });
  return isDesktop;
}