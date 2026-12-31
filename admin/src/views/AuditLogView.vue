<template>
  <section class="space-y-4" aria-label="安全审计日志">
    <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
      <div class="min-w-0">
        <h3 class="font-black text-slate-900 text-base flex items-center gap-2"><ScrollText :size="18" aria-hidden="true" /> 系统安全与操作审计日志</h3>
        <p class="text-xs text-slate-600 mt-0.5">全量不可篡改记录，包括员工登录、会员建档、扣款充值、批量导入与冲正。时间按北京时间显示。</p>
      </div>
      <div class="flex items-center gap-2">
        <button
          v-if="isExporting"
          type="button"
          class="h-10 px-4 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-black transition"
          @click="cancelExport"
        >取消导出</button>
        <button
          type="button"
          @click="exportLogs"
          :disabled="isExporting"
          class="h-10 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black shadow transition flex items-center gap-1.5 disabled:opacity-60"
        >
          <Download :size="15" aria-hidden="true" />
          {{ isExporting ? exportLabel : '导出全部审计 Excel 归档' }}
        </button>
      </div>
    </div>

    <p v-if="exportWait" role="status" class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
      服务器暂时限制了请求频率，已收集 {{ exportCount }} 条，将在 {{ exportWait }} 秒后自动继续。可随时点击“取消导出”。
    </p>
    <p v-if="exportMessage" :role="exportFailed ? 'alert' : 'status'" class="p-3 rounded-xl text-xs font-bold border"
      :class="exportFailed ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-900'">{{ exportMessage }}</p>

    <form class="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-end gap-3" role="search" aria-label="筛选审计日志" @submit.prevent>
      <label class="flex flex-col gap-1 text-xs font-bold text-slate-700 grow basis-56">关键词
        <span class="relative block">
          <Search :size="14" class="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <input v-model.trim="filters.q" type="search" placeholder="操作人、事件、设备、详情内容" class="w-full h-9 pl-8 pr-2 border border-slate-300 rounded-lg text-xs font-medium bg-white" />
        </span>
      </label>
      <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">事件类型
        <select v-model="filters.event" class="h-9 px-2 border border-slate-300 rounded-lg text-xs font-medium bg-white min-w-36">
          <option value="">全部事件</option>
          <option v-for="option in eventOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </label>
      <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">操作人
        <select v-model="filters.operator" class="h-9 px-2 border border-slate-300 rounded-lg text-xs font-medium bg-white min-w-28">
          <option value="">全部操作人</option>
          <option v-for="name in operatorOptions" :key="name" :value="name">{{ name }}</option>
        </select>
      </label>
      <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">起始日期
        <input v-model="filters.from" type="date" class="h-9 px-2 border border-slate-300 rounded-lg text-xs font-medium bg-white" />
      </label>
      <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">截止日期
        <input v-model="filters.to" type="date" class="h-9 px-2 border border-slate-300 rounded-lg text-xs font-medium bg-white" />
      </label>
      <button type="button" class="h-9 px-3 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50" :disabled="!filtered" @click="resetFilters">清除筛选</button>
    </form>

    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div v-if="loadError" role="alert" class="p-4 text-sm font-bold text-rose-800 bg-rose-50 border-b border-rose-200 flex items-center justify-between gap-3">
        <span>{{ loadError }}</span>
        <button type="button" class="h-8 px-3 rounded-lg bg-white border border-rose-300 text-xs" :disabled="loading || loadingMore" @click="loadLogs(logs.length > 0)">重试</button>
      </div>
      <div v-if="loading && !logs.length" class="text-center py-12 text-slate-600 text-sm" role="status">正在拉取安全审计流...</div>
      <div v-else-if="!logs.length && !loadError" class="text-center py-12 text-slate-600 text-sm">暂无安全审计日志</div>
      <template v-else-if="logs.length">
        <div class="overflow-auto max-h-[calc(100vh-22rem)] min-h-48" tabindex="0" aria-label="审计日志表格,可上下左右滚动">
          <table class="w-full text-left border-collapse text-sm min-w-[880px]">
            <caption class="sr-only">审计日志，已加载 {{ logs.length }} 条，当前显示 {{ rows.length }} 条</caption>
            <thead class="sticky top-0 z-10">
              <tr class="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold text-xs">
                <th scope="col" class="py-3 px-4 w-20 font-bold bg-slate-50">编号</th>
                <th v-for="column in sortable" :key="column.key" scope="col" class="py-3 px-4 font-bold bg-slate-50" :class="column.width" :aria-sort="ariaSort(column.key)">
                  <button type="button" class="inline-flex items-center gap-1 font-bold hover:text-emerald-800" @click="sortBy(column.key)">
                    {{ column.label }}
                    <component :is="sortIcon(column.key)" :size="13" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" class="py-3 px-4 w-40 font-bold bg-slate-50">客户端设备</th>
                <th scope="col" class="py-3 px-4 font-bold bg-slate-50">操作详情与变更快照</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 font-medium">
              <template v-for="l in rows" :key="l.id">
                <tr class="hover:bg-slate-50 focus-within:bg-slate-50 transition cursor-pointer" @click="toggle(l.id)">
                  <td class="py-2.5 px-4 font-mono text-xs text-slate-600">
                    <button type="button" class="inline-flex items-center gap-1 rounded hover:text-emerald-800" :aria-expanded="isOpen(l.id)" :aria-controls="'audit-detail-' + l.id"
                      :aria-label="(isOpen(l.id) ? '收起' : '展开') + '第 ' + l.id + ' 号日志详情'" @click.stop="toggle(l.id)">
                      <component :is="isOpen(l.id) ? ChevronDown : ChevronRight" :size="14" aria-hidden="true" />#{{ l.id }}
                    </button>
                  </td>
                  <td class="py-2.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">{{ l._time }}</td>
                  <td class="py-2.5 px-4 font-black text-slate-900">{{ l.display_name || '系统自动' }}</td>
                  <td class="py-2.5 px-4">
                    <span class="px-2 py-0.5 rounded text-xs font-bold bg-slate-100 text-slate-800" :title="l.event">{{ l._label }}</span>
                  </td>
                  <td class="py-2.5 px-4 font-mono text-xs text-slate-600 truncate max-w-[160px]" :title="l.device_id">{{ l.device_id || '—' }}</td>
                  <td class="py-2.5 px-4 text-xs font-mono text-slate-700 max-w-md truncate" :title="l._summary">{{ l._summary || '—' }}</td>
                </tr>
                <tr v-if="isOpen(l.id)" :id="'audit-detail-' + l.id" class="bg-slate-50">
                  <td colspan="6" class="px-4 py-3">
                    <div class="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-slate-700 mb-2">
                      <span>事件标识：<code class="font-mono">{{ l.event }}</code></span>
                      <span v-if="l.occurred_at">设备发生时间：{{ formatAuditTime(l.occurred_at) }}</span>
                      <span v-if="l.device_id">设备：<code class="font-mono">{{ l.device_id }}</code></span>
                      <button type="button" class="ml-auto inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold hover:bg-slate-100" @click="copyDetails(l)">
                        <Copy :size="12" aria-hidden="true" />{{ copiedId === l.id ? '已复制' : '复制详情' }}
                      </button>
                    </div>
                    <pre class="bg-white border border-slate-200 rounded-lg p-3 text-xs font-mono text-slate-800 whitespace-pre-wrap break-all max-h-72 overflow-auto select-text">{{ l._full || '（无详情）' }}</pre>
                  </td>
                </tr>
              </template>
              <tr v-if="!rows.length">
                <td colspan="6" class="text-center py-10 text-sm text-slate-600">
                  已加载的 {{ logs.length }} 条记录中没有符合筛选条件的内容。<template v-if="hasMore">可点击下方“加载更早记录”继续查找。</template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 bg-slate-50 text-xs text-slate-700">
          <span role="status" aria-live="polite">已加载 {{ logs.length }} 条<template v-if="filtered">，符合筛选 {{ rows.length }} 条（筛选只作用于已加载的记录）</template><template v-if="!hasMore">，已到最早一条</template></span>
          <span class="flex items-center gap-2">
            <button v-if="hasMore && needsOlderForDate" type="button" :disabled="loadingMore" class="h-8 px-3 rounded-lg border border-emerald-700 text-emerald-800 font-bold hover:bg-emerald-50 disabled:opacity-60" @click="loadLogs(true, { untilDate: true })">加载到起始日期</button>
            <button v-if="hasMore" type="button" :disabled="loadingMore" class="h-8 px-3 rounded-lg bg-white border border-slate-300 font-bold hover:bg-slate-100 disabled:opacity-60" @click="loadLogs(true)">
              {{ loadingMore ? '正在加载…' : '加载更早记录' }}
            </button>
          </span>
        </div>
      </template>
    </div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronRight, Copy, Download, ScrollText, Search } from 'lucide-vue-next';
import { storeFilePrefix } from '../../../src/store-profile.js';
import { adminApi } from '../api/session.js';
import { exportAuditLogsToExcel } from '../utils/exporter.js';
import { auditDetailsSummary, auditDetailsText, auditEventLabel, chinaDayEnd, chinaDayStart, formatAuditTime } from '../utils/audit-events.js';

const PAGE = 100, DATE_PAGES = 30;
const logs = shallowRef([]);
const loading = ref(false), loadingMore = ref(false), hasMore = ref(false), loadError = ref('');
const filters = reactive({ q: '', event: '', operator: '', from: '', to: '' });
const sort = reactive({ key: 'time', dir: 'desc' });
const open = ref({});
const copiedId = ref('');
const sortable = [
  { key: 'time', label: '操作时间(北京时间)', width: 'w-48' },
  { key: 'operator', label: '操作人', width: 'w-32' },
  { key: 'event', label: '事件类型', width: 'w-48' }
];

const isExporting = ref(false), exportCount = ref(0), exportWait = ref(0), exportMessage = ref(''), exportFailed = ref(false);
let exportController = null, waitTimer = null, closed = false;
const exportLabel = computed(() => exportWait.value ? '限流等待中…' : `正在收集 ${exportCount.value} 条日志…`);

// 每行只序列化一次,并缓存检索文本。
function decorate(row) {
  const summary = auditDetailsSummary(row.details), full = auditDetailsText(row.details), label = auditEventLabel(row.event);
  return { ...row, _time: formatAuditTime(row.received_at), _ms: Date.parse(row.received_at) || 0, _label: label, _summary: summary, _full: full,
    _search: [row.id, row.display_name, row.event, label, row.device_id, JSON.stringify(row.details ?? '')].join('\n').toLowerCase() };
}
const filtered = computed(() => Boolean(filters.q || filters.event || filters.operator || filters.from || filters.to));
const eventOptions = computed(() => [...new Set(logs.value.map(row => row.event).filter(Boolean))]
  .map(value => ({ value, label: auditEventLabel(value) })).sort((a, b) => a.label.localeCompare(b.label, 'zh-CN')));
const operatorOptions = computed(() => [...new Set(logs.value.map(row => row.display_name).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN')));
const rows = computed(() => {
  const q = filters.q.toLowerCase(), from = chinaDayStart(filters.from), to = chinaDayEnd(filters.to);
  const list = logs.value.filter(row => (!q || row._search.includes(q)) && (!filters.event || row.event === filters.event)
    && (!filters.operator || row.display_name === filters.operator) && (from === null || row._ms >= from) && (to === null || row._ms < to));
  const sign = sort.dir === 'asc' ? 1 : -1;
  const compare = sort.key === 'operator' ? (a, b) => (a.display_name || '').localeCompare(b.display_name || '', 'zh-CN')
    : sort.key === 'event' ? (a, b) => a._label.localeCompare(b._label, 'zh-CN') : (a, b) => a._ms - b._ms;
  // 同值时按编号(自增主键)排,保证排序稳定。
  return list.slice().sort((a, b) => sign * (compare(a, b) || (BigInt(a.id) < BigInt(b.id) ? -1 : BigInt(a.id) > BigInt(b.id) ? 1 : 0)));
});
const needsOlderForDate = computed(() => {
  const from = chinaDayStart(filters.from), oldest = logs.value.reduce((min, row) => Math.min(min, row._ms || Infinity), Infinity);
  return from !== null && oldest > from;
});

function sortBy(key) {
  if (sort.key === key) sort.dir = sort.dir === 'asc' ? 'desc' : 'asc';
  else { sort.key = key; sort.dir = key === 'time' ? 'desc' : 'asc'; }
}
const sortIcon = key => sort.key !== key ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
const ariaSort = key => sort.key !== key ? 'none' : sort.dir === 'asc' ? 'ascending' : 'descending';
function resetFilters() { Object.assign(filters, { q: '', event: '', operator: '', from: '', to: '' }); }
const isOpen = id => Boolean(open.value[id]);
function toggle(id) {
  if (window.getSelection?.()?.toString()) return;
  open.value = { ...open.value, [id]: !open.value[id] };
}
async function copyDetails(row) {
  const text = row._full || '';
  try { await navigator.clipboard.writeText(text); }
  catch {
    const area = document.createElement('textarea');
    area.value = text; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0';
    document.body.append(area); area.select();
    try { document.execCommand('copy'); } finally { area.remove(); }
  }
  copiedId.value = row.id; setTimeout(() => { if (copiedId.value === row.id) copiedId.value = ''; }, 1500);
}

function describe(error) {
  if (error?.status === 403) return '只有店主可以查看审计日志。';
  if (error?.status === 429) return '请求过于频繁，请稍后再试。';
  return '加载审计日志失败：' + (error?.message || '未知错误');
}

// 追加加载时保留已显示的表格,只在按钮上显示加载状态。
async function loadLogs(append = false, { untilDate = false } = {}) {
  if (loading.value || loadingMore.value) return;
  const target = append ? loadingMore : loading;
  target.value = true; loadError.value = '';
  try {
    let list = append ? logs.value : [], more = hasMore.value;
    const from = untilDate ? chinaDayStart(filters.from) : null;
    for (let pages = 0; pages < (untilDate ? DATE_PAGES : 1); pages++) {
      const page = await adminApi.getActivity({ before: list.length ? list.at(-1).id : undefined, limit: PAGE });
      list = [...list, ...page.map(decorate)];
      more = page.length === PAGE;
      logs.value = list; hasMore.value = more;
      if (!more || from === null || (list.at(-1)?._ms ?? 0) <= from || closed) break;
    }
  } catch (error) { loadError.value = describe(error); }
  finally { target.value = false; }
}

function cancelExport() { exportController?.abort(); }
function setWait(seconds) {
  clearInterval(waitTimer); waitTimer = null; exportWait.value = seconds;
  if (seconds > 0) waitTimer = setInterval(() => { if (exportWait.value > 0) exportWait.value--; }, 1000);
}
async function exportLogs() {
  if (isExporting.value) return;
  isExporting.value = true; exportCount.value = 0; exportMessage.value = ''; exportFailed.value = false; setWait(0);
  const controller = exportController = new AbortController(), signal = controller.signal;
  // 导出期间不让自动锁屏中断任务;进度提示见页面顶部。
  const release = adminApi.holdIdle('审计日志导出');
  try {
    const all = await adminApi.getAllActivity(count => { exportCount.value = count; }, { signal, onWait: setWait });
    const { rows: total, sheets } = await exportAuditLogsToExcel(all, storeFilePrefix(adminApi.storeProfile.value) + '_安全审计日志', { signal });
    exportMessage.value = `已导出 ${total.toLocaleString()} 条审计日志` + (sheets > 1 ? `，分为 ${sheets} 张工作表（Excel 单表上限约 104 万行）。` : '。');
  } catch (error) {
    if (signal.aborted) exportMessage.value = '已取消导出，未生成文件。';
    else { exportFailed.value = true; exportMessage.value = '完整审计导出失败：' + error.message; }
  } finally { release(); setWait(0); isExporting.value = false; exportController = null; }
}

onMounted(() => { loadLogs(); });
onBeforeUnmount(() => { closed = true; exportController?.abort(); clearInterval(waitTimer); });
</script>
