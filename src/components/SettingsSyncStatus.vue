<template>
  <section class="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs" aria-label="同步状态">
    <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full" :class="tone" aria-hidden="true">
      <RefreshCw v-if="workspace.state.syncStatus === 'syncing'" :size="18" class="animate-spin" />
      <CloudOff v-else-if="!online" :size="18" />
      <CheckCircle2 v-else :size="18" />
    </span>
    <div class="min-w-0 flex-1">
      <p class="m-0 text-sm font-black text-slate-900" role="status">{{ label }}</p>
      <p class="m-0 text-xs text-slate-500">{{ detail }}</p>
    </div>
    <button type="button" :disabled="syncing || !online || workspace.state.blockedEpoch" class="min-h-11 shrink-0 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-50" @click="$emit('sync')">{{ syncing ? '正在同步…' : '立即同步' }}</button>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { CheckCircle2, CloudOff, RefreshCw } from 'lucide-vue-next';
import { syncStatusLabel } from '../sync-status.js';
// 账号与连接页常驻的同步状态行（问题态的大卡片仍由 RelationalNativeSync 负责）。
const props = defineProps({ workspace: Object, online: Boolean });
defineEmits(['sync']);
const syncing = computed(() => props.workspace.state.syncStatus === 'syncing');
const label = computed(() => syncStatusLabel(props.workspace.state, props.online));
const detail = computed(() => {
  const count = props.workspace.state.pendingCount;
  if (count) return count + ' 笔记录待同步，本机记录已保留。';
  return props.online ? '没有待同步的记录。' : '联网后会自动继续同步。';
});
const tone = computed(() => props.workspace.state.blockedEpoch ? 'bg-rose-100 text-rose-700' : !props.online ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700');
</script>
