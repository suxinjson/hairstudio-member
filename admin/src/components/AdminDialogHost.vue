<template>
  <AdminModal v-if="dialogState.open" title-id="admin-dialog-title" described-by="admin-dialog-message" :escapable="true"
    :initial-focus="dialogState.danger ? '[data-dialog-cancel]' : '[data-dialog-confirm]'" @close="settle(false)">
    <h3 id="admin-dialog-title" class="text-lg font-black text-slate-900">{{ dialogState.title }}</h3>
    <p id="admin-dialog-message" class="mt-2 text-sm text-slate-700 whitespace-pre-line">{{ dialogState.message }}</p>
    <div class="mt-6 flex justify-end gap-2.5">
      <button v-if="dialogState.kind === 'confirm'" type="button" data-dialog-cancel class="h-10 px-4 rounded-xl bg-slate-100 text-slate-800 font-bold text-sm hover:bg-slate-200" @click="settle(false)">{{ dialogState.cancelText }}</button>
      <button type="button" data-dialog-confirm class="h-10 px-4 rounded-xl text-white font-black text-sm"
        :class="dialogState.danger ? 'bg-rose-700 hover:bg-rose-800' : 'bg-emerald-700 hover:bg-emerald-800'" @click="settle(true)">{{ dialogState.confirmText }}</button>
    </div>
  </AdminModal>
</template>

<script setup>
import { onBeforeUnmount } from 'vue';
import AdminModal from './AdminModal.vue';
import { dialogState, registerDialogHost, settle } from '../utils/dialogs.js';

const unregister = registerDialogHost();
onBeforeUnmount(unregister);
</script>
