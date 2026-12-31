<template>
  <!-- 常驻的 aria-live 区域：先存在、再写入文字，读屏软件才能可靠播报。 -->
  <div class="app-toast-region" role="status" aria-live="polite" aria-atomic="true">
    <p v-if="text" class="app-toast">{{ text }}</p>
  </div>
</template>

<script setup>
defineProps({ text: { type: String, default: '' } });
</script>