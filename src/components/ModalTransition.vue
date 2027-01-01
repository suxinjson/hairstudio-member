<template>
  <Transition :css="false" @leave="leave">
    <slot />
  </Transition>
</template>

<script setup>
// 入场沿用抽屉和确认框各自的 CSS。退场期间由 useModalLayers 继续锁住背景和返回键。
function leave(layer, done) {
  if (!layer.animate || !window.matchMedia('(max-width: 1023.98px) and (prefers-reduced-motion: no-preference)').matches ||
      layer.closest('[inert]') || !layer.getClientRects().length) {
    done();
    return;
  }
  layer.setAttribute('data-leaving', '');
  layer.setAttribute('inert', '');
  const surface = layer.querySelector(':scope > [role="dialog"], :scope > [role="alertdialog"]');
  const options = { duration: 195, easing: 'cubic-bezier(.36,0,.74,.42)', fill: 'forwards' };
  surface?.animate([{ transform: 'translateY(100%)' }], options);
  const fade = layer.animate([{ opacity: 0 }], options);
  fade.finished.then(done, done);
}
</script>
