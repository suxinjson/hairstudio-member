<template>
  <ModalTransition>
  <div
    v-if="modal"
    class="app-modal-backdrop feedback-backdrop fixed inset-0 z-[75] flex items-center justify-center p-5 animate-fade-in backdrop-blur-xs"
    @click.self="emit('cancel')"
    @app-modal-escape.prevent="emit('cancel')"
  >
    <section
      class="app-modal-surface feedback-dialog confirm-dialog w-full max-w-sm bg-white text-center shadow-2xl"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby="confirm-modal-message"
    >
      <SheetHandle @dismiss="emit('cancel')" />
      <div class="sheet-scroll">
        <div
          class="feedback-icon mx-auto"
          :class="modal.type === 'danger' ? 'feedback-icon-error' : 'confirm-icon-warning'"
        >
          <TriangleAlert v-if="modal.type === 'danger'" :size="34" aria-hidden="true" />
          <CircleHelp v-else :size="34" aria-hidden="true" />
        </div>
        <h2 id="confirm-modal-title" class="mt-4 text-2xl font-black text-slate-900">
          {{ modal.title }}
        </h2>
        <p id="confirm-modal-message" class="mt-2.5 text-base leading-relaxed text-slate-600 font-medium whitespace-pre-line text-center">
          {{ modal.message }}
        </p>
        <div class="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            @click="emit('cancel')"
            data-initial-focus
            class="h-13 rounded-2xl border-2 border-slate-300 text-base font-bold text-slate-700 active:bg-slate-100 btn-press"
          >
            {{ modal.cancelText || '取消' }}
          </button>
          <button
            type="button"
            @click="emit('accept')"
            class="confirm-modal-submit h-13 rounded-2xl text-base font-black text-white shadow-md btn-press"
            :class="modal.type === 'danger' ? 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 shadow-rose-500/25' : 'bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 shadow-emerald-700/25'"
          >
            {{ modal.confirmText || '确定' }}
          </button>
        </div>
      </div>
    </section>
  </div>
  </ModalTransition>
</template>

<script setup>
import SheetHandle from './SheetHandle.vue';
import ModalTransition from './ModalTransition.vue';
import { CircleHelp, TriangleAlert } from 'lucide-vue-next';
defineProps({
  modal: { type: Object, default: null }
});

const emit = defineEmits(['accept', 'cancel']);
</script>
