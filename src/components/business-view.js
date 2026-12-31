import { onMounted, onScopeDispose, ref } from 'vue';

// 页面保活（v-show）时，隐藏的页面不应响应账本刷新；这里用元素尺寸判断页面当前是否可见。
// 浏览器不支持 ResizeObserver（或测试环境）时始终视为可见，行为与旧版一致。
export function useElementVisible(target) {
  const visible = ref(true);
  let observer;
  onMounted(() => {
    const element = target.value;
    if (!element || typeof window === 'undefined' || typeof window.ResizeObserver !== 'function') return;
    observer = new window.ResizeObserver(entries => {
      const box = entries.at(-1)?.contentRect;
      visible.value = Boolean(box && (box.width > 0 || box.height > 0));
    });
    observer.observe(element);
  });
  onScopeDispose(() => observer?.disconnect());
  return visible;
}

// （≥1024px 桌面布局用外壳提供的 composables/useDesktop.js，约定见 docs/review/DESKTOP_CONVENTIONS.md）
// 桌面鼠标 + 键盘环境（非触屏）：用于是否自动聚焦输入框、是否显示金额输入框。
export function hasFinePointer() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

// 当前页是否正显示在屏幕上（隐藏页收到刷新信号时只做标记）。
export function useStaleRefresh(visible, refresh) {
  let stale = false;
  return {
    // 账本变化时调用：可见则立刻刷新，不可见则等到再次显示。
    notify() { if (visible.value) refresh(); else stale = true; },
    // 再次显示时调用。
    show() { if (stale) { stale = false; refresh(); } },
    clear() { stale = false; }
  };
}

// 点击表头排序：同一列循环 升序 → 降序 → 恢复。排序只作用于当前已加载的一页。
export function nextSort(current, key) {
  if (current.key !== key) return { key, direction: 'asc' };
  if (current.direction === 'asc') return { key, direction: 'desc' };
  return { key: '', direction: 'asc' };
}
export function sortRows(rows, sort, valueOf) {
  if (!sort.key) return rows;
  const sign = sort.direction === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const left = valueOf(a, sort.key), right = valueOf(b, sort.key);
    if (typeof left === 'bigint' && typeof right === 'bigint') return left < right ? -sign : left > right ? sign : 0;
    return String(left).localeCompare(String(right), 'zh-CN') * sign;
  });
}
export const ariaSort = (sort, key) => sort.key === key ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none';
