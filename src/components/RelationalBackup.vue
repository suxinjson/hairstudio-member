<template>
  <section class="book-panel book-stack" aria-label="账本备份和恢复">
    <h3>账本备份和恢复</h3>
    <p>导出到应用外后会读回核验。恢复仅用于同门店的新空账本；已有新交易时不会覆盖。</p>

    <!-- 上次备份时间：只有已核验的外部备份才会记录 -->
    <div class="backup-status flex items-start gap-2 rounded-xl border p-3 text-sm font-bold" :class="statusClass" :role="status.level === 'stale' || status.level === 'never' ? 'alert' : 'status'">
      <component :is="status.level === 'ok' ? ShieldCheck : AlertTriangle" :size="18" class="mt-0.5 shrink-0" aria-hidden="true" />
      <div class="min-w-0 flex-1">
        <p class="m-0">上次备份：{{ lastLabel }}</p>
        <p v-if="status.level === 'never'" class="m-0 mt-0.5 font-medium">还没有核验过的外部备份。手机丢失或损坏时，账本无法找回，建议现在备份。</p>
        <p v-else-if="status.level === 'stale'" class="m-0 mt-0.5 font-medium">已超过 {{ staleDays }} 天没有备份，建议现在备份一次。</p>
        <p v-if="lastBackup?.fileName" class="book-break m-0 mt-0.5 text-xs font-medium opacity-80">{{ lastBackup.fileName }}</p>
      </div>
    </div>

    <div class="book-actions">
      <button v-if="controller.canSave" type="button" class="book-primary" :disabled="Boolean(job)" @click="save">导出并核验外部文件</button>
      <template v-else-if="controller.canDownload">
        <button type="button" class="book-primary" :disabled="Boolean(job)" @click="download">下载备份文件</button>
        <p class="book-muted">当前浏览器不能选择保存位置，将用普通下载保存。系统会先逐段校验备份内容，但无法读回已保存的文件；下载后请在“下载”文件夹确认文件存在。想要读回核验，请改用电脑版 Chrome 或 Edge。</p>
      </template>
      <p v-else class="book-muted">当前浏览器不能直接保存到文件夹。请改用电脑版 Chrome 或 Edge 导出，或在手机 App 里导出。</p>
      <button v-if="controller.native && !pending" type="button" :disabled="Boolean(job)" @click="choose()">选择文件并预览</button>
      <label v-else-if="!controller.native">{{ pending ? '重选原文件续办（已有回执时可直接查询）' : '选择账本备份文件' }}
        <input type="file" accept=".ndjson,application/x-ndjson" :disabled="Boolean(job)" @change="selected">
      </label>
    </div>

    <!-- 进行中：阶段说明、用时、已处理字节。服务器备份总大小未知时用不确定进度条；核验所选文件时总大小已知，显示确定进度 -->
    <div v-if="job" class="book-alert book-stack" role="status" aria-live="polite">
      <p class="m-0 font-bold">{{ jobTitle }}，已用 {{ elapsed }} 秒</p>
      <progress v-if="progressTotal && processed" class="h-2 w-full" :aria-label="jobTitle" :value="processed" :max="progressTotal" />
      <progress v-else class="h-2 w-full" :aria-label="jobTitle" />
      <p v-if="processed" class="backup-progress m-0 text-sm tabular-nums" aria-live="off">{{ progressLabel }}</p>
      <p class="m-0 text-sm">{{ jobHint }}</p>
      <button type="button" @click="stopWaiting">取消并停止等待</button>
    </div>

    <p v-if="message" class="backup-message flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold text-emerald-800" role="status"><CheckCircle2 :size="18" class="mt-0.5 shrink-0" aria-hidden="true" /><span class="min-w-0 flex-1">{{ message }}</span></p>
    <p v-if="error" class="backup-error flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-800" role="alert"><AlertTriangle :size="18" class="mt-0.5 shrink-0" aria-hidden="true" /><span class="min-w-0 flex-1">{{ error }}</span></p>

    <div v-if="review && !pending" class="book-alert book-stack">
      <p>已核验 {{ review.memberCount }} 位会员、{{ review.entryCount }} 笔流水。请核对同店备份与目标。</p>
      <p class="book-break">文件 {{ review.fileName }}</p>
      <button type="button" class="backup-detail-toggle min-h-11 self-start text-sm underline" :aria-expanded="showDetail" @click="showDetail = !showDetail">{{ showDetail ? '收起详细信息' : '查看详细信息' }}</button>
      <p v-if="showDetail" class="book-break text-xs">校验摘要（供客服核对）：{{ review.sourceDigest }}</p>
      <button class="book-primary" type="button" :disabled="Boolean(job) || blocked" @click="commit">恢复到空账本…</button>
    </div>
    <div v-if="pending" class="book-alert book-stack">
      <p>有一次恢复没有确认结果。请点“核对原恢复任务”，向服务器查询它是否已经完成；不要重复恢复。</p>
      <button type="button" class="backup-detail-toggle min-h-11 self-start text-sm underline" :aria-expanded="showDetail" @click="showDetail = !showDetail">{{ showDetail ? '收起详细信息' : '查看详细信息' }}</button>
      <p v-if="showDetail" class="book-break text-xs">原恢复任务号（供客服核对）：{{ pending.taskId }}</p>
      <button type="button" :disabled="Boolean(job) || blocked" @click="resume">核对原恢复任务</button>
    </div>
  </section>
  <RelationalOpenings v-if="workspace.reviewOpenings" :workspace="workspace" :native="controller.native" />
  <ConfirmModal :modal="confirmation.modal.value" @accept="confirmation.accept" @cancel="confirmation.cancel" />
</template>

<script setup>
import { ref, shallowRef, computed, onScopeDispose } from 'vue';
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-vue-next';
import RelationalOpenings from './RelationalOpenings.vue';
import ConfirmModal from './ConfirmModal.vue';
import { useSettingsConfirm } from '../settings-confirm.js';
import { BACKUP_STALE_DAYS, backupScopeKey, backupStatus, describeLastBackup, readLastBackup, recordBackup } from '../backup-status.js';
const props = defineProps({ workspace: Object, controller: Object });
// 备份成功并记录后通知外壳刷新备份提醒。
const emit = defineEmits(['backed-up']);
const confirmation = useSettingsConfirm();
const message = ref(''), error = ref(''), job = shallowRef(null), review = shallowRef(null), pending = shallowRef(null), file = shallowRef(null);
const kind = ref(''), elapsed = ref(0), showDetail = ref(false), processed = ref(0), progressTotal = ref(0);
const staleDays = BACKUP_STALE_DAYS;
const blocked = computed(() => props.workspace.state.pending || props.workspace.state.pendingError || props.workspace.state.busy);
let live = true, ticker = null, stopped = false;

function scopeKey() { try { return backupScopeKey(props.workspace.getScope?.()); } catch { return 'default'; } }
const lastBackup = ref(readLastBackup(scopeKey()));
const status = computed(() => backupStatus({ lastBackupAt: lastBackup.value?.at, hasLedgerData: true, now: tickNow.value }));
const tickNow = ref(Date.now());
const lastLabel = computed(() => describeLastBackup(lastBackup.value?.at, tickNow.value));
const statusClass = computed(() => status.value.level === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-300 bg-amber-50 text-amber-900');
const jobTitle = computed(() => ({ save: '正在导出并读回核验', download: '正在接收并校验备份', choose: '正在读取并核验备份文件', restore: '正在恢复到空账本', resume: '正在核对原恢复任务' }[kind.value] || '正在处理'));
const progressLabel = computed(() => {
  if (kind.value === 'choose') return progressTotal.value ? '已核验 ' + megabytes(processed.value) + ' / ' + megabytes(progressTotal.value) : '已核验 ' + megabytes(processed.value);
  return '已接收 ' + megabytes(processed.value);
});
const jobHint = computed(() => ({
  download: '依次完成：接收服务器备份、逐段校验、保存为下载文件。大小事先未知，所以只显示已接收的数据量。请不要离开本页。',
  save: '依次完成：导出账本、写入你选择的文件、读回文件核对。文件较大时需要几十秒，请不要离开本页或关闭应用。',
  choose: '正在读取文件并核对校验，不会改动当前账本。',
  restore: '恢复过程中请不要关闭应用或切换账号。取消只是停止等待，不保证已经停止写入。',
  resume: '正在向服务器查询这次恢复是否已经完成。'
}[kind.value] || ''));

onScopeDispose(() => { live = false; clearInterval(ticker); confirmation.dispose(); job.value?.abort(); void props.controller.forgetPreview?.(); });
// 字节数显示为 MB（保留 1 位小数；不足 0.1 MB 显示 KB）。
function megabytes(bytes) { return bytes < 100 * 1024 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (bytes / 1024 / 1024).toFixed(1) + ' MB'; }
function onProgress(bytes) { if (live && Number.isFinite(bytes)) processed.value = bytes; }
function refreshPending() {
  try { pending.value = props.controller.pending(); }
  catch (cause) { error.value = cause.message; }
}
refreshPending();
function startTicker() {
  elapsed.value = 0; clearInterval(ticker);
  ticker = setInterval(() => { elapsed.value += 1; tickNow.value = Date.now(); }, 1000);
}
async function doFile(name, work, done) {
  if (job.value) return;
  const controller = new AbortController(); job.value = controller; kind.value = name; stopped = false; error.value = ''; message.value = '';
  processed.value = 0; progressTotal.value = 0;
  startTicker();
  try { const result = await work(controller.signal); if (live) await done(result); }
  catch (cause) { if (live && cause.name !== 'AbortError') error.value = cause.message; }
  finally { clearInterval(ticker); if (live) { job.value = null; processed.value = 0; progressTotal.value = 0; refreshPending(); if (stopped) afterStop(name); } }
}
function stopWaiting() { stopped = true; job.value?.abort(); }
function afterStop(name) {
  if (name === 'download') message.value = '已停止等待。本机账本没有改变，也没有保存文件；需要时重新下载即可。';
  else if (name === 'save') message.value = '已停止等待。本机账本没有改变；如果你已经选择了保存位置，可能留下一个没有核验完的文件，请不要使用它，重新导出即可。';
  else if (name === 'restore' || name === 'resume') message.value = '已停止等待。恢复可能仍在后台完成，请先点“核对原恢复任务”确认结果，不要直接重复恢复。';
  else message.value = '已取消选择文件，当前账本没有改变。';
}
function save() {
  void doFile('save', signal => props.controller.save({ signal, onProgress }), value => {
    if (value.status !== 'saved-verified') return;
    message.value = '外部文件已保存并读回核验：' + value.fileName + '，' + value.byteLength + ' 字节。';
    // 备份期间账号或设备已变化时，不把成功记到新身份名下。
    if (!value.contextChanged && recordBackup(scopeKey(), { fileName: value.fileName })) {
      lastBackup.value = readLastBackup(scopeKey());
      emit('backed-up', lastBackup.value);
    }
  });
}
// 浏览器没有“另存为”选择器时的降级：校验后用普通下载保存。结果是“已下载”，不是“已读回核验”，
// 所以不记为一次已核验备份（不更新“上次备份”），是否算备份留给产品决定。
function download() {
  void doFile('download', signal => props.controller.download({ signal, onProgress }), value => {
    if (value.status !== 'downloaded') return;
    message.value = '已下载 ' + value.fileName + '（' + megabytes(value.byteLength) + '）。备份内容已逐段校验，但浏览器无法读回已保存的文件，请到“下载”文件夹确认文件存在并妥善保管。';
  });
}
function choose(value) {
  review.value = null; showDetail.value = false;
  void doFile('choose', signal => { progressTotal.value = Number(value?.size) || 0; return props.controller.chooseRestore(value, { signal, onProgress }); }, result => { if (result.status !== 'cancelled') review.value = result; });
}
function selected(event) {
  const selectedFile = event.target.files?.[0]; event.target.value = '';
  if (!selectedFile) return;
  if (pending.value) file.value = selectedFile; else choose(selectedFile);
}
function restore(id, name = 'restore') {
  void doFile(name, signal => props.controller.restore(id, file.value, { signal }), async value => {
    if (value.status === 'cancelled') return;
    review.value = null; file.value = null; message.value = '原恢复回执已确认：' + value.memberCount + ' 位会员，' + value.entryCount + ' 笔流水。';
    await props.workspace.connect();
  });
}
async function commit() {
  if (!review.value || blocked.value || job.value) return;
  const current = review.value;
  const ok = await confirmation.ask({ title: '恢复到新空账本？', confirmText: '确认恢复', cancelText: '再核对一下',
    message: '将用“' + current.fileName + '”（' + current.memberCount + ' 位会员、' + current.entryCount + ' 笔流水）恢复到当前设备的新空账本。\n'
      + '• 只能恢复同一门店的备份；已有新交易时不会覆盖。\n• 恢复过程中请不要关闭应用。\n• 恢复前请确认选对了文件。' });
  if (ok && live && review.value === current && !blocked.value) restore(current.taskId);
}
function resume() { if (pending.value && !blocked.value) restore(pending.value.taskId, 'resume'); }
</script>
