<template>
  <div class="admin-modal-backdrop fixed inset-0 z-[60] flex items-center justify-center p-4"
    :class="tone === 'lock' ? 'bg-slate-950 p-6' : 'bg-slate-900/60 backdrop-blur-sm'">
    <div ref="panel" role="dialog" aria-modal="true" :aria-labelledby="titleId" :aria-describedby="describedBy || undefined" tabindex="-1"
      class="admin-modal-surface bg-white rounded-2xl w-full shadow-2xl border border-slate-200 outline-none" :class="width">
      <slot />
    </div>
  </div>
</template>

<script>
// 多个弹窗叠加时,只有最上层的响应 Esc 与 Tab 循环。
const openModals = [];
</script>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';

const props = defineProps({
  titleId: { type: String, required: true },
  describedBy: { type: String, default: '' },
  width: { type: String, default: 'max-w-md p-6' },
  tone: { type: String, default: 'default' },
  // 允许 Esc 关闭(锁屏框不可 Esc 关闭)。
  escapable: { type: Boolean, default: true },
  // 打开时优先聚焦的元素选择器;默认聚焦第一个可聚焦控件。
  initialFocus: { type: String, default: '' }
});
const emit = defineEmits(['close']);
const panel = ref(null);
let previous = null;
const token = {};
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const focusable = () => [...(panel.value?.querySelectorAll(FOCUSABLE) ?? [])].filter(element => !element.hidden && element.getAttribute('aria-hidden') !== 'true');

function onKeydown(event) {
  if (!panel.value || openModals.at(-1) !== token) return;
  if (event.key === 'Escape' && props.escapable) { event.preventDefault(); event.stopPropagation(); emit('close'); return; }
  if (event.key !== 'Tab') return;
  const items = focusable();
  if (!items.length) { event.preventDefault(); panel.value.focus(); return; }
  const first = items[0], last = items.at(-1), active = document.activeElement;
  if (event.shiftKey && (active === first || !panel.value.contains(active))) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && (active === last || !panel.value.contains(active))) { event.preventDefault(); first.focus(); }
}
onMounted(async () => {
  previous = document.activeElement; openModals.push(token);
  document.addEventListener('keydown', onKeydown, true);
  await nextTick();
  const target = (props.initialFocus && panel.value?.querySelector(props.initialFocus)) || focusable()[0] || panel.value;
  target?.focus();
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown, true);
  const index = openModals.indexOf(token); if (index >= 0) openModals.splice(index, 1);
  if (previous?.isConnected) previous.focus?.();
});
</script>
