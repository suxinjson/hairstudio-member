<template>
  <aside v-if="pending || workspace.state.pendingError || message" class="book-panel" :class="pending || workspace.state.pendingError || failed ? 'book-alert' : 'book-success'" aria-label="账本待办">
    <p v-if="workspace.state.pendingError" role="alert">{{ workspace.state.pendingError }}</p>
    <template v-if="pending">
      <p><strong>{{ pending.rejection ? '这笔操作被拒绝了，没有入账' : '有一笔操作还没有确认结果' }}</strong> 单号 <code class="selectable">{{ pending.id }}</code></p>
      <button type="button" :disabled="workspace.state.busy" @click="copyOriginal">复制单号</button>
      <p v-if="pending.rejection">系统拒绝了这笔操作，原请求没有入账。点“结束待办”后，请按最新的会员资料重新办理。</p>
      <p v-else-if="obsolete">这笔操作属于旧版本的账本，不会提交到当前账本。请用上面的单号和外部备份核对。</p>
      <p v-else-if="pending.foreignIdentity">{{ workspace.mode === 'standalone' && owner ? '这是续期或切换账号之前留下的操作，店主可以只读核对原回执。' : '这是切换账号之前留下的操作，请换回原账号核对。' }}</p>
      <p v-else-if="pending.local">只会在本机查找这笔操作的回执。找不到时，请重新核对金额后再办理。</p>
      <p v-else>先去服务器查这笔操作的回执；服务器还没有时，会用同一个单号再提交一次。</p>
      <button v-if="pending.rejection" type="button" :disabled="workspace.state.busy" @click="finish">结束待办</button>
      <button v-else-if="!obsolete" type="button" :disabled="workspace.state.busy" @click="retry">重新核对这笔操作</button>
      <template v-else-if="canArchive">
        <label><input v-model="reviewed" type="checkbox" :disabled="workspace.state.busy"> 已核对单号，并交由店主处理这笔旧操作</label>
        <button type="button" :disabled="workspace.state.busy || !reviewed" @click="archive">把原单保存到文件并结束待办</button>
        <p v-if="!reviewed" class="book-hint">请先勾选上方确认。</p>
      </template>
    </template>
    <p v-if="message" :role="failed ? 'alert' : 'status'">{{ message }}</p>
    <p v-if="copyMessage" role="status">{{ copyMessage }}</p>
    <ConfirmModal :modal="confirmation.modal.value" @accept="confirmation.accept" @cancel="confirmation.cancel" />
  </aside>
</template>
<script setup>
import { computed, ref, watch } from 'vue';
import { formatYuan } from '../relational-presentation.js';
import { openPendingWriter } from '../relational-pending-files.js';
import { androidBackupDocuments } from '../android-backup-documents.js';
import ConfirmModal from './ConfirmModal.vue';
import { useBusinessConfirm } from './business-confirm.js';
const props = defineProps({ workspace: { type: Object, required: true }, owner: Boolean, copyText: Function });
const confirmation = useBusinessConfirm();
const pending = computed(() => props.workspace.state.pending);
const target = computed(() => props.workspace.state.rebuildTarget?.ledgerEpoch ?? props.workspace.state.book?.ledgerEpoch);
const obsolete = computed(() => pending.value?.generationChanged || Boolean(!pending.value?.local && target.value && pending.value?.ledgerEpoch !== target.value));
const canArchive = computed(() => !pending.value?.local && props.workspace.archiveObsolete && (props.workspace.mode === 'cloud' || typeof globalThis.showSaveFilePicker === 'function'));
const reviewed = ref(false);
watch(() => [pending.value?.id, target.value], () => { reviewed.value = false; });
const message = ref(''), failed = ref(false);
const copyMessage = ref('');
async function copyOriginal() {
  const id = pending.value?.id;
  if (!id) return;
  try {
    if (props.copyText) await props.copyText(id);
    else if (globalThis.navigator?.clipboard?.writeText) await navigator.clipboard.writeText(id);
    else throw new Error('暂时无法复制，可长按单号选择文字。');
    copyMessage.value = '单号已复制。';
  } catch (cause) { copyMessage.value = cause.message; }
}
async function act(action, completed) {
  message.value = ''; failed.value = false;
  try { message.value = completed(await action()); }
  catch (error) { failed.value = true; message.value = error.message; }
}
function retry() {
  void act(() => props.workspace.retryPending(), result => result?.uncommitted ? '本机没有这笔交易的记录，它没有入账。请重新核对金额后再办理。' : result?.balanceAfterCents === undefined
    ? '已核对这笔操作的结果。' : '已取回原回执，这笔交易完成后的余额 ' + formatYuan(result.balanceAfterCents));
}
async function finish() {
  const id = pending.value?.id;
  if (!id) return;
  const accepted = await confirmation.ask({
    type: 'warning',
    title: '结束这笔已被拒绝的操作？',
    message: '结束后这条待办会消失。这笔操作没有入账；需要的话请按最新的会员资料重新办理。',
    confirmText: '确认结束',
    cancelText: '先不结束'
  });
  if (accepted && pending.value?.id === id) void act(() => props.workspace.acknowledgeRejected(id), () => '已结束这条待办。');
}
function archive() {
  const id = pending.value?.id, epoch = target.value;
  if (!reviewed.value || !id || !epoch) return;
  void act(async () => {
    let save;
    try { save = props.workspace.mode === 'cloud' ? androidBackupDocuments().save : await openPendingWriter(id); }
    catch (error) { if (error.name === 'AbortError') return { reviewed: false }; throw error; }
    return props.workspace.archiveObsolete(id, epoch, save);
  }, result => { reviewed.value = false; return result.reviewed ? '已读回核验外部原单，并结束待办。' : ''; });
}
</script>
