<template>
  <div role="alert" class="py-16 text-center space-y-3">
    <p class="text-sm font-bold text-rose-800">页面文件加载失败。网络中断或系统刚刚更新时会出现这种情况。</p>
    <button type="button" class="h-9 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black" @click="reload">刷新页面重试</button>
  </div>
</template>

<script setup>
const reload = () => globalThis.location?.reload();
</script>
