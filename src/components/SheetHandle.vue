<template>
  <button type="button" class="sheet-handle" :disabled="disabled" :aria-expanded="expanded"
    :aria-label="expanded ? '关闭窗口' : '展开窗口'" aria-description="向上拖动展开，向下拖动关闭"
    @pointerdown="start" @pointermove="move" @pointerup="end" @pointercancel="cancel"
    @lostpointercapture="cancel" @click="activate" @keydown.up.prevent="expand($event.currentTarget.parentElement)"
    @keydown.down.prevent="emit('dismiss')" />
</template>

<script setup>
import { nextTick, ref } from 'vue';

const props = defineProps({ disabled: Boolean });
const emit = defineEmits(['dismiss']);
const expanded = ref(false);
let drag = null, suppressClick = false;

function settle(sheet, offset) {
  sheet.style.removeProperty('transform');
  if (offset && sheet.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    sheet.animate([{ transform: `translateY(${offset}px)` }, { transform: 'none' }],
      { duration: 175, easing: 'cubic-bezier(.2,.76,.24,1)' });
  }
}

function expand(sheet) {
  if (expanded.value || props.disabled) return;
  const height = sheet.offsetHeight;
  sheet.setAttribute('data-expanded', '');
  expanded.value = true;
  settle(sheet, sheet.offsetHeight - height);
}

function activate(event) {
  if (event.detail && suppressClick) return;
  if (expanded.value) emit('dismiss');
  else expand(event.currentTarget.parentElement);
}

function start(event) {
  if (props.disabled || drag || !event.isPrimary || event.button !== 0) return;
  const handle = event.currentTarget;
  handle.setPointerCapture(event.pointerId);
  suppressClick = false;
  drag = { sheet: handle.parentElement, id: event.pointerId, x: event.clientX, y: event.clientY, gain: 0, offset: 0 };
}

function move(event) {
  if (drag?.id !== event.pointerId) return;
  const dy = event.clientY - drag.y;
  if (!suppressClick) {
    const dx = Math.abs(event.clientX - drag.x);
    if (Math.max(dx, Math.abs(dy)) < 6) return;
    // 横向划过手柄不能被随后的合成 click 当作展开或关闭。
    if (dx > Math.abs(dy)) {
      suppressClick = true;
      drag = null;
      return;
    }
  }
  const { sheet } = drag;
  if (!suppressClick) {
    for (const animation of sheet.getAnimations?.() || []) animation.finish();
    suppressClick = true;
  }
  // 向上拖时只测量一次展开前后的高度，后续跟手只更新位移。
  if (dy < -6 && !expanded.value && !sheet.hasAttribute('data-expanded')) {
    const height = sheet.offsetHeight;
    sheet.setAttribute('data-expanded', '');
    drag.gain = sheet.offsetHeight - height;
  }
  const offset = Math.max(0, dy + drag.gain);
  if (offset === drag.offset && sheet.style.transform) return;
  drag.offset = offset;
  sheet.style.transform = `translateY(${drag.offset}px)`;
}

function end(event) {
  if (drag?.id !== event.pointerId) return;
  // 快速甩动时浏览器可能把最后一段位移合并到 pointerup。
  move(event);
  if (!drag) return;
  const dy = event.clientY - drag.y;
  if (props.disabled || !suppressClick || (dy > -22 && dy < 64)) return cancel(event);
  const { sheet, offset } = drag;
  drag = null;
  if (dy < 0) {
    expanded.value = true;
    settle(sheet, offset);
    return;
  }
  // 交给原窗口处理未保存提示和交易保护。关闭被拦截时回到原位。
  emit('dismiss');
  nextTick(() => {
    if (!sheet.isConnected || sheet.closest('[data-leaving]')) return;
    if (!expanded.value) sheet.removeAttribute('data-expanded');
    settle(sheet, dy);
  });
}

function cancel(event) {
  if (drag?.id !== event.pointerId) return;
  const { sheet, offset, gain } = drag;
  drag = null;
  if (!expanded.value) sheet.removeAttribute('data-expanded');
  settle(sheet, offset - gain);
}
</script>
