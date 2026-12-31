<template>
  <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:p-5" aria-labelledby="voice-preview-title">
    <h3 id="voice-preview-title" class="flex items-center gap-2 text-base font-black text-slate-900"><Headphones :size="18" aria-hidden="true" />试听</h3>
    <div class="mt-3 space-y-3">
      <div class="flex flex-col gap-3 sm:flex-row">
        <input :value="modelValue" aria-label="试听文本" type="text" placeholder="输入需要试听的测试文本..."
          class="block min-h-11 w-full min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold focus:border-emerald-600 focus-visible:outline-2 focus-visible:outline-emerald-600/40"
          @input="$emit('update:modelValue', $event.target.value)" @keyup.enter="$emit('play')" />
        <button type="button" :disabled="status !== 'idle' || !modelValue.trim()" :aria-label="playLabel" class="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 text-sm font-black text-white shadow-md shadow-emerald-900/20 transition hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-50" @click="$emit('play')">
          <Loader2 v-if="status === 'synthesizing'" :size="16" class="animate-spin" aria-hidden="true" />
          <Volume2 v-else-if="status === 'playing'" :size="16" class="animate-pulse" aria-hidden="true" />
          <Play v-else :size="16" aria-hidden="true" />
          <span>{{ status === 'synthesizing' ? '合成中...' : (status === 'playing' ? '正在播放中' : (retry ? '播放已合成音频' : '试听测试')) }}</span>
        </button>
        <button v-if="status !== 'idle'" type="button" class="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-emerald-700" @click="$emit('stop')"><Square :size="14" aria-hidden="true" />停止</button>
      </div>
      <div v-if="message" class="flex items-start gap-2 rounded-xl border p-3 text-sm font-bold" :class="type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'" :role="type === 'success' ? 'status' : 'alert'">
        <component :is="type === 'success' ? CheckCircle2 : AlertTriangle" :size="18" class="mt-0.5 shrink-0" aria-hidden="true" />
        <span class="min-w-0 flex-1 break-words">{{ message }}</span>
        <button type="button" aria-label="关闭试听提示" class="-my-1 -mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-white/70 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-emerald-700" @click="$emit('dismiss')"><X :size="18" aria-hidden="true" /></button>
      </div>
      <p class="text-xs text-slate-500">{{ dirty ? '试听当前编辑内容；交易播报仍使用已保存配置。' : '试听当前已保存的门店配置。' }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { AlertTriangle, CheckCircle2, Headphones, Loader2, Play, Square, Volume2, X } from 'lucide-vue-next';
const props = defineProps({ modelValue: { type: String, default: '' }, status: { type: String, default: 'idle' }, retry: Boolean,
  message: { type: String, default: '' }, type: { type: String, default: 'success' }, dirty: Boolean });
defineEmits(['update:modelValue', 'play', 'stop', 'dismiss']);
const playLabel = computed(() => props.status === 'idle' ? (props.retry ? '播放已合成音频' : '试听测试') : props.status === 'synthesizing' ? '正在合成试听' : '正在播放试听');
</script>
