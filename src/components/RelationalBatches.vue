<template>
  <section class="book-stack" aria-label="资料批次">
    <div class="book-panel book-stack">
      <h3>资料批次</h3>
      <p>用表格一次登记或修改最多 500 位会员的资料，支持 CSV 或 Excel。表头用“姓名（必填）、电话、备注、标签”；如果是修改已有会员，还要同时有“会员编号”和“档案版本”两列。批次只改资料，不会动余额。</p>
      <div v-if="templatesAvailable" class="book-actions">
        <button type="button" @click="downloadTemplate(false)">下载「新增会员」模板</button>
        <button type="button" @click="downloadTemplate(true)">下载「修改资料」模板</button>
      </div>
      <p v-if="captured" class="book-alert">上次捕获的批次还没有处理完：{{ captured.id }}。重新选择原来的表格，可以按原批次继续。</p>
      <label v-if="writable">选择资料表格<input type="file" accept=".csv,.xlsx,.xls" :disabled="busy" @change="choose"></label>
      <!-- 选完文件立刻显示解析阶段，可随时取消 -->
      <div v-if="parsing" class="book-alert book-stack" role="status" aria-live="polite">
        <p class="m-0 font-bold">{{ parsingLabel }}</p>
        <progress class="h-2 w-full" :aria-label="parsingLabel" />
        <button type="button" @click="cancelParse">取消解析</button>
      </div>
      <div v-if="preview" class="book-stack">
        <p>预检通过：{{ preview.rows.length }} 行（新增 {{ newCount }}，修改 {{ preview.rows.length - newCount }}）。</p>
        <!-- 行级预览：先看清前 20 行再捕获 -->
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs border-collapse selectable" aria-label="资料预览（前 20 行）">
            <thead><tr class="border-b border-slate-200 text-slate-600"><th class="py-1 pr-2">表格行</th><th class="py-1 pr-2">操作</th><th class="py-1 pr-2">姓名</th><th class="py-1 pr-2">电话</th><th class="py-1 pr-2">标签</th><th class="py-1">备注</th></tr></thead>
            <tbody>
              <tr v-for="row in previewRows" :key="row.row" class="border-b border-slate-100">
                <td class="py-1 pr-2 tabular-nums">{{ row.row }}</td><td class="py-1 pr-2">{{ row.action }}</td><td class="py-1 pr-2">{{ row.name }}</td><td class="py-1 pr-2">{{ row.phone }}</td><td class="py-1 pr-2">{{ row.tags }}</td><td class="py-1 max-w-[14rem] truncate" :title="row.notes">{{ row.notes }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="preview.rows.length > previewRows.length" class="book-hint">仅显示前 {{ previewRows.length }} 行，共 {{ preview.rows.length }} 行。</p>
        <div v-if="review?.positions.length" class="book-alert" role="alert">
          <p>有 {{ review.positions.length }} 行未留手机号，且与在用档案或表格中的其他行同名。请核对表格第 {{ review.positions.slice(0, 10).join('、') }}{{ review.positions.length > 10 ? ' 等' : '' }} 行。</p>
          <label class="book-inline"><input v-model="namesApproved" type="checkbox">这些同名记录已逐行核对，确认保留各自档案</label>
        </div>
        <button class="book-primary" type="button" :disabled="captureBlocked" @click="capture">确认捕获为暂停批次</button>
        <p v-if="captureHint" class="book-hint" role="status">{{ captureHint }}</p>
      </div>
      <p v-if="message" role="status">{{ message }}</p>
      <div v-if="error" role="alert">
        <p class="m-0 whitespace-pre-line">{{ error }}</p>
        <button v-if="issues.length && templatesAvailable" type="button" @click="downloadIssues">下载问题清单（CSV）</button>
      </div>
    </div>
    <div class="book-panel book-stack">
      <h3>当前账号与设备的批次</h3>
      <p v-if="!list.length">暂无批次。</p>
      <ul v-else class="book-list batch-list">
        <li v-for="row in list" :key="row.batchId">
          <button type="button" class="book-link" :aria-label="`打开批次 ${row.batchId}`" @click="open(row.batchId)">
            {{ row.createdAt ? formatBusinessStamp(row.createdAt) + ' 创建' : '批次' }}
            <span v-if="fileNames[row.batchId]" class="batch-file book-break">{{ fileNames[row.batchId] }}</span>
            <small class="book-break">{{ row.batchId }}</small>
          </button>
          <span class="batch-meta"><span class="batch-state">{{ listStatus(row) }}</span><span>{{ row.itemCount }} 行</span></span>
        </li>
      </ul>
      <p v-if="list.some(row => !fileNames[row.batchId])" class="book-hint">文件名只记录在本设备上：此前捕获的批次，或在其他设备上捕获的批次没有文件名。</p>
      <div class="book-actions">
        <button type="button" :disabled="busy" @click="load()">刷新批次</button>
        <button v-if="next" type="button" :disabled="busy" @click="load(next)">下一页</button>
      </div>
    </div>
    <div v-if="current" class="book-panel book-stack">
      <h3 class="book-break">批次 {{ current.batchId }}</h3>
      <p>状态：{{ stateText(current) }}<template v-if="fileNames[current.batchId]"> · 文件 {{ fileNames[current.batchId] }}</template></p>
      <p>已确认 {{ current.completedCount }} / {{ current.itemCount }} · 待执行 {{ current.pendingCount }} · 已取消 {{ current.cancelledCount }}</p>
      <div class="batch-progress" role="progressbar" aria-label="批次进度" aria-valuemin="0" :aria-valuemax="current.itemCount" :aria-valuenow="current.completedCount">
        <div class="batch-progress-bar" :style="{ width: progressPercent + '%' }"></div>
      </div>
      <p v-if="working" class="book-hint" role="status">正在逐行写入，请保持本页打开。</p>
      <div class="book-actions">
        <button v-if="writable && current.pendingCount && !working" type="button" class="book-primary" :disabled="busy || Boolean(workspace.state.pending)" @click="resume">继续原批次</button>
        <button v-if="writable && current.state === 'active' && current.pendingCount" type="button" :disabled="busy" @click="control('paused')">暂停</button>
        <button v-if="writable && current.pendingCount" type="button" :disabled="busy" @click="cancel">取消剩余行</button>
        <button v-if="current.nextAfter !== null && !working" type="button" :disabled="busy" @click="open(current.batchId, current.nextAfter)">下一页进度</button>
      </div>
      <div v-if="namesAvailable && current.items.length" class="book-actions">
        <button type="button" :disabled="Boolean(working) || loadingNames" @click="loadNames">{{ loadingNames ? '正在读取姓名…' : namesShown ? '刷新本页姓名' : '显示本页会员姓名' }}</button>
      </div>
      <ul class="book-list"><li v-for="row in current.items" :key="row.taskId"><span>第 {{ row.position + 1 }} 行 · {{ row.type === 'member.create' ? '新增' : row.type === 'member.update' ? '修改' : '归档' }}<template v-if="names[row.taskId]"> · {{ names[row.taskId] }}</template></span><span>{{ states[row.state] }}</span></li></ul>
    </div>
    <!-- 应用内二次确认，替代原生 confirm -->
    <ConfirmModal :modal="confirmation.modal.value" @accept="confirmation.accept" @cancel="confirmation.cancel" />
  </section>
</template>
<script setup>
import { computed, inject, onMounted, onScopeDispose, ref, shallowRef } from 'vue';
import { PROFILE_BATCH_ROWS, batchIntake, profileBatchTemplate, profileIssuesCsv, profilePreviewRows, readProfileBatch, reviewBatchNames } from '../relational-profile-batches.js';
import { createBatchRunner } from '../relational-batch-runner.js';
import { formatBusinessStamp } from '../relational-presentation.js';
import ConfirmModal from './ConfirmModal.vue';
import { useBusinessConfirm } from './business-confirm.js';
import { canExportFiles, downloadCsv } from './business-export.js';
const props = defineProps({ workspace: Object, writable: Boolean });
// 电脑端后台提供“长任务登记”，批量执行期间顺延自动锁屏；手机端没有提供者，默认 null。
const holdIdle = inject('holdIdle', null);
const intake = batchIntake(props.workspace), batch = props.workspace.batch;
const runner = createBatchRunner({ repository: batch, getScope: props.workspace.getScope });
const confirmation = useBusinessConfirm();
const busy = ref(false), working = shallowRef(null), preview = shallowRef(null), captured = shallowRef(null), list = shallowRef([]), next = shallowRef(null);
const current = shallowRef(null), error = ref(''), message = ref('');
const issues = shallowRef([]);
const review = shallowRef(null), namesApproved = ref(false);
// 解析阶段：{ name, stage: 'parsing' | 'checking' | 'names' }
const parsing = shallowRef(null);
const parsingLabel = computed(() => {
  if (!parsing.value) return '';
  const label = { parsing: '正在解析', checking: '正在逐行检查', names: '正在核对同名会员' }[parsing.value.stage] || '正在解析';
  return label + '「' + parsing.value.name + '」…';
});
// 本设备记录的批次文件名、批次状态摘要、会员姓名（姓名需要逐行读取，按需加载）。
const fileNames = ref({}), summaries = ref({}), names = ref({}), loadingNames = ref(false), namesShown = ref(false);
const namesAvailable = typeof batch.getBatchItem === 'function';
const STATUS_LOOKUPS = 10, NAME_CONCURRENCY = 4, MAX_FILE_NAMES = 200;
const states = { completed: '已确认', pending: '待执行', cancelled: '已取消' };
const templatesAvailable = canExportFiles();
const newCount = computed(() => preview.value?.rows.filter(row => row.type === 'member.create').length ?? 0);
const previewRows = computed(() => preview.value ? profilePreviewRows(preview.value, 20) : []);
const progressPercent = computed(() => current.value && current.value.itemCount ? Math.min(100, Math.round(current.value.completedCount * 100 / current.value.itemCount)) : 0);
const captureBlocked = computed(() => busy.value || props.workspace.state.busy || Boolean(props.workspace.state.pending) || !review.value || Boolean(review.value.positions.length && !namesApproved.value));
// 按钮灰着时说明原因。
const captureHint = computed(() => {
  if (!captureBlocked.value) return '';
  if (busy.value || props.workspace.state.busy) return '正在处理，请稍候。';
  if (props.workspace.state.pending) return '账本里有一笔待确认的操作，请先处理后再捕获。';
  if (!review.value) return '正在核对同名会员…';
  if (review.value.positions.length && !namesApproved.value) return '请先勾选上方的同名核对确认。';
  return '';
});
let active = true, selection, selectedScope, selectedName = '', releaseHold = null, nameRun = 0;
onScopeDispose(() => { active = false; selection?.abort(); working.value?.abort(); nameRun++; release(); });
function hold() { release(); try { releaseHold = typeof holdIdle === 'function' ? holdIdle('批量资料执行') : null; } catch { releaseHold = null; } }
function release() { const done = releaseHold; releaseHold = null; try { if (typeof done === 'function') done(); } catch { /* 释放失败不影响批次结果 */ } }
// 文件名只在本设备记录（服务端批次没有文件名字段），键含门店、账号、设备，与“当前账号与设备的批次”范围一致。
function nameKey(scope = props.workspace.getScope()) { return scope ? 'hairstudio_v2_batch_files:' + [scope.storeId, scope.actorId, scope.deviceId].join(':') : ''; }
function readFileNames() {
  try { const key = nameKey(), raw = key && props.workspace.storage?.getItem(key); const value = raw ? JSON.parse(raw) : {}; return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; }
}
function rememberFileName(scope, id, name) {
  if (!name) return;
  try {
    const key = nameKey(scope), storage = props.workspace.storage; if (!key || !storage) return;
    const all = { ...readFileNames(), [id]: String(name).slice(0, 120) }, ids = Object.keys(all);
    for (const old of ids.slice(0, Math.max(0, ids.length - MAX_FILE_NAMES))) delete all[old];
    storage.setItem(key, JSON.stringify(all));
  } catch { /* 存储不可用时只是不显示文件名 */ }
  fileNames.value = readFileNames();
}
// 批次状态文字：服务端状态 + 进度。
function stateText(summary) {
  if (!summary) return '';
  if (summary.state === 'cancelled') return summary.cancelledCount ? '已取消（' + summary.cancelledCount + ' 行未执行）' : '已取消';
  if (!summary.pendingCount) return '已完成';
  if (summary.state === 'paused') return summary.completedCount ? '已暂停（已确认 ' + summary.completedCount + ' / ' + summary.itemCount + '）' : '已捕获，等待继续';
  return '执行中（已确认 ' + summary.completedCount + ' / ' + summary.itemCount + '）';
}
function listStatus(row) { return summaries.value[row.batchId] ? stateText(summaries.value[row.batchId]) : '打开查看状态'; }
function remember(value) { if (value?.batchId) summaries.value = { ...summaries.value, [value.batchId]: { state: value.state, itemCount: value.itemCount, completedCount: value.completedCount, pendingCount: value.pendingCount, cancelledCount: value.cancelledCount } }; }
// 只读取每个批次的头部（limit 1），依次进行，失败静默：列表状态是辅助信息。
async function lookupStatuses(items) {
  for (const row of items.slice(0, STATUS_LOOKUPS)) {
    if (!active) return;
    try { const scope = { ...props.workspace.getScope(), id: row.batchId }; const value = await batch.getBatch(scope, { limit: 1 }); if (active) remember(value); } catch { /* 忽略 */ }
  }
}
// 把耗时的解析和读取变成可立即取消：取消后不等底层任务结束。
function abortable(work, signal) {
  if (signal.aborted) return Promise.reject(Object.assign(new Error('已取消'), { name: 'AbortError' }));
  return new Promise((resolve, reject) => {
    const stop = () => reject(Object.assign(new Error('已取消'), { name: 'AbortError' }));
    signal.addEventListener('abort', stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}
function cancelParse() { selection?.abort(); parsing.value = null; message.value = '已取消解析，没有选择任何文件。'; }
function describeError(cause) {
  // 超过 500 行：给出行数和需要拆成几个文件
  if (cause?.code === 'PROFILE_ROWS_LIMIT') return '一次最多 ' + PROFILE_BATCH_ROWS + ' 行，当前 ' + Number(cause.rows).toLocaleString() + ' 行，请拆成 ' + cause.files + ' 个文件，每个文件单独捕获并执行。';
  return cause.message;
}
function downloadTemplate(editing) { const file = profileBatchTemplate({ editing }); downloadCsv(file.name, file.content); }
function downloadIssues() { downloadCsv('资料问题清单.csv', profileIssuesCsv(issues.value)); }
function pending() { try { captured.value = intake.pending(); } catch (cause) { error.value = cause.message; } }
async function action(work) {
  if (busy.value) return;
  busy.value = true; error.value = ''; message.value = ''; issues.value = [];
  try { await work(); } catch (cause) { if (active && cause.name !== 'AbortError') { error.value = describeError(cause); issues.value = Array.isArray(cause.issues) ? cause.issues : []; } }
  finally { busy.value = false; if (active) pending(); }
}
async function loadList(after) {
  const page = await batch.listBatches({ ...(after ? { after } : {}), limit: 25 });
  if (active) { list.value = page.items; next.value = page.nextAfter; fileNames.value = readFileNames(); void lookupStatuses(page.items); }
}
function load(after) { void action(() => loadList(after)); }
async function loadBatch(scope, after) {
  const value = await batch.getBatch(scope, { ...(after === undefined ? {} : { after }), limit: 25 });
  if (!active) return;
  if (current.value?.batchId !== value.batchId) { names.value = {}; namesShown.value = false; }
  current.value = value; remember(value);
}
// 逐行读取当前页的会员姓名（getBatchItem 每行一次请求，所以由用户点击触发，并限制并发）。
async function loadNames() {
  const row = current.value; if (!row || loadingNames.value || working.value) return;
  const scope = scopeFor(row), run = ++nameRun, todo = row.items.filter(item => !names.value[item.taskId]);
  loadingNames.value = true; namesShown.value = true; error.value = '';
  let cursor = 0, failed = 0;
  async function worker() {
    while (cursor < todo.length && active && run === nameRun) {
      const item = todo[cursor++];
      try { const request = await batch.getBatchItem(scope, item.taskId); const name = request?.data?.name; if (active && run === nameRun) names.value = { ...names.value, [item.taskId]: name || (request?.memberId ? '会员 ' + String(request.memberId).slice(0, 8) : '—') }; }
      catch { failed++; }
    }
  }
  try { await Promise.all(Array.from({ length: Math.min(NAME_CONCURRENCY, todo.length) }, worker)); }
  finally { if (run === nameRun) loadingNames.value = false; }
  if (active && run === nameRun && failed) error.value = failed + ' 行姓名读取失败，可点“刷新本页姓名”重试。';
}
function open(id, after) {
  if (working.value) return;
  void action(() => loadBatch({ ...props.workspace.getScope(), id }, after));
}
function choose(event) {
  const file = event.target.files?.[0]; event.target.value = '';
  selection?.abort(); preview.value = null; review.value = null; namesApproved.value = false; parsing.value = null;
  if (!file) return;
  const verify = new AbortController(); selection = verify; const scope = props.workspace.getScope();
  // 选完文件立刻进入“正在解析”，各阶段由 readProfileBatch 的 onStage 回调更新。
  parsing.value = { name: file.name || '资料表格', stage: 'parsing' };
  const stage = value => { if (active && selection === verify) parsing.value = { name: file.name || '资料表格', stage: value }; };
  void action(async () => {
    try {
      const result = await abortable(readProfileBatch(file, { signal: verify.signal, onStage: stage }), verify.signal);
      stage('names');
      const sameNames = captured.value ? { positions: [], signature: '' } : await abortable(reviewBatchNames(result, props.workspace.read), verify.signal);
      if (active && selection === verify && !verify.signal.aborted) { preview.value = result; review.value = sameNames; selectedScope = scope; selectedName = file.name || ''; }
    } finally { if (selection === verify) parsing.value = null; }
  });
}
async function capture() {
  const file = preview.value;
  if (!file || !review.value || review.value.positions.length && !namesApproved.value) return;
  const accepted = await confirmation.ask({
    type: 'warning',
    title: '捕获这批资料？',
    message: '系统会先把这 ' + file.rows.length + ' 行保存为“暂停批次”，此时不会改动会员档案。\n之后点“继续原批次”，才会逐行写入。',
    confirmText: '捕获批次',
    cancelText: '再看看'
  });
  if (!accepted || !active || preview.value !== file) return;
  void action(async () => {
    if (!captured.value) {
      const latest = await reviewBatchNames(file, props.workspace.read);
      if (!active) return;
      if (latest.signature !== review.value.signature) {
        review.value = latest; namesApproved.value = false;
        throw new Error('同名档案已变化，请按新结果重新核对。');
      }
    }
    const value = await intake.capture(file, selectedScope); if (!active) return;
    rememberFileName(selectedScope, value.batchId, selectedName);
    preview.value = null; await loadList(); await loadBatch({ ...selectedScope, id: value.batchId });
    message.value = '已捕获原批次，等待明确继续。';
  });
}
const scopeFor = value => ({ ...props.workspace.getScope(), id: value.batchId });
function control(state) {
  const initial = current.value;
  working.value?.abort();
  void action(async () => {
    const scope = scopeFor(initial); await batch.controlBatch({ ...scope, expectedVersion: initial.version, state });
    await loadBatch(scope);
  });
}
async function cancel() {
  const accepted = await confirmation.ask({
    type: 'danger',
    title: '取消这个批次的剩余行？',
    message: '已经确认的行会保留。取消后，剩下还没写入的行不能再继续。',
    confirmText: '取消剩余行',
    cancelText: '先不取消'
  });
  if (accepted && active) control('cancelled');
}
async function resume() {
  const row = current.value, scope = scopeFor(row); if (!active || working.value || busy.value) return;
  error.value = ''; message.value = '';
  const run = new AbortController(); working.value = run;
  hold();
  try {
    if (row.state !== 'active') await batch.controlBatch({ ...scope, expectedVersion: row.version, state: 'active' });
    await runner.run(scope, { signal: run.signal, onProgress: value => { if (active && !run.signal.aborted) current.value = value; } });
    if (active && !run.signal.aborted) await loadBatch(scope);
  } catch (cause) { if (active && !run.signal.aborted) error.value = '批次保留原进度：' + cause.message; }
  finally { working.value = null; release(); if (active && !run.signal.aborted) { try { await loadBatch(scope); } catch {} } }
}
onMounted(() => { fileNames.value = readFileNames(); pending(); load(); });
</script>
<style scoped>
.batch-progress { height: 8px; border-radius: 999px; background: #e2e8f0; overflow: hidden; }
.batch-progress-bar { height: 100%; background: #047857; transition: width .2s; }
.batch-file { display: block; font-weight: 600; }
.batch-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; text-align: right; font-size: 12px; }
.batch-state { font-weight: 700; color: #334155; }
</style>
