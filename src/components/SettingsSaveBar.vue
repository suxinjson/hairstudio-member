<template>
  <div class="settings-savebar" :class="{ 'is-dirty': dirty }">
    <div v-if="message" class="settings-savebar-message flex items-start gap-2 rounded-xl border px-3 py-2 text-sm font-bold"
      :class="type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'"
      :role="type === 'error' ? 'alert' : 'status'">
      <component :is="type === 'error' ? AlertTriangle : CheckCircle2" :size="18" class="mt-0.5 shrink-0" aria-hidden="true" />
      <span class="min-w-0 flex-1 break-words leading-relaxed">{{ message }}</span>
      <button type="button" aria-label="关闭提示" class="-my-1 -mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-white/70 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-emerald-700" @click="$emit('dismiss')">
        <X :size="18" aria-hidden="true" />
      </button>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <span class="min-w-0 flex-1 text-sm font-bold" :class="dirty ? 'text-amber-700' : 'text-slate-500'" role="status">
        {{ blockedReason || (dirty ? '有未保存的修改' : cleanText) }}
      </span>
      <slot name="secondary" />
      <button type="submit" v-if="submit" :disabled="disabled" class="settings-savebar-primary inline-flex min-h-11 min-w-32 items-center justify-center gap-2 rounded-xl px-6 text-sm font-black text-white shadow-md transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
        :class="dirty ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-slate-500 hover:bg-slate-600'">
        <Loader2 v-if="saving" :size="16" class="animate-spin" aria-hidden="true" />{{ saving ? savingText : saveText }}
      </button>
      <button v-else type="button" :disabled="disabled" class="settings-savebar-primary inline-flex min-h-11 min-w-32 items-center justify-center gap-2 rounded-xl px-6 text-sm font-black text-white shadow-md transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
        :class="dirty ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-slate-500 hover:bg-slate-600'" @click="$emit('save')">
        <Loader2 v-if="saving" :size="16" class="animate-spin" aria-hidden="true" />{{ saving ? savingText : saveText }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-vue-next';
// 设置页统一的吸底保存栏：结果提示紧贴保存按钮，持续到用户关闭，失败时用 role="alert"。
defineProps({
  dirty: Boolean, saving: Boolean, disabled: Boolean,
  message: { type: String, default: '' },
  type: { type: String, default: 'success' },
  saveText: { type: String, default: '保存' },
  savingText: { type: String, default: '保存中…' },
  blockedReason: { type: String, default: '' },
  cleanText: { type: String, default: '当前显示已保存的内容' },
  // true 时渲染 type=submit，由外层 <form @submit.prevent> 处理
  submit: Boolean
});
defineEmits(['save', 'dismiss']);
</script>
