<template>
  <section ref="root" class="book-stack space-y-3 ledger-page" aria-label="财务流水">
    <!-- 打印时才显示的页眉（见 relational-workspace.css 的 B 区块） -->
    <p class="print-only ledger-print-title">财务流水 · {{ filterSummary }} · 打印于 {{ printedAt }}</p>
    <!-- 聚合筛选与多条件面板 -->
    <div class="no-print bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-xs space-y-2.5">
      <!-- 会员指定筛选横幅 -->
      <div v-if="memberId" class="flex items-center justify-between p-2 bg-emerald-50/80 rounded-xl border border-emerald-200/60 text-xs">
        <span class="text-emerald-900 font-bold flex items-center gap-1.5">
          <User :size="14" aria-hidden="true" />
          <span>当前筛选会员：<strong>{{ memberName || memberId }}</strong></span>
        </span>
        <button
          type="button"
          class="px-2.5 py-1 bg-white border border-emerald-300 text-emerald-800 rounded-lg font-bold text-xs hover:bg-emerald-50 btn-press"
          @click="$emit('all-members')"
        >
          查看全部
        </button>
      </div>

      <div class="ledger-filter-toolbar">
        <label class="sr-only" for="ledger-kind">流水类型</label>
        <select id="ledger-kind" v-model="kind" aria-label="流水类型" @change="selectKind(kind)"><option v-for="t in typeOptions" :key="t.value" :value="t.value">{{ t.label }}</option></select>
        <label class="sr-only" for="ledger-period">流水时间</label>
        <select id="ledger-period" v-model="period" aria-label="流水时间" @change="selectPeriod(period)"><option v-for="p in periodOptions" :key="p.value" :value="p.value">{{ p.label }}</option></select>
      </div>
      <!-- 自选起止日期面板 -->
      <form v-if="period === 'custom'" class="report-custom-range pt-2 border-t border-slate-100 gap-2" @submit.prevent="search">
        <label class="text-xs font-bold text-slate-600 flex items-center gap-1">
          起<input v-model="from" type="date" class="text-xs p-1.5 border border-slate-200 rounded-lg bg-slate-50 font-medium" />
        </label>
        <label class="text-xs font-bold text-slate-600 flex items-center gap-1">
          止<input v-model="to" type="date" class="text-xs p-1.5 border border-slate-200 rounded-lg bg-slate-50 font-medium" />
        </label>
        <button type="submit" class="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold btn-press">
          查询
        </button>
      </form>
      <!-- 电脑端：导出 / 打印 -->
      <div v-if="desktop && (exportable || printable)" class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
        <button v-if="exportable" type="button" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 font-bold hover:bg-slate-50 disabled:opacity-50" :disabled="exporting || blocked" @click="exportLedger">
          <Download :size="14" aria-hidden="true" />{{ exporting ? `正在导出… 已读取 ${exportCount} 条` : '导出当前筛选（CSV）' }}
        </button>
        <button v-if="printable" type="button" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 font-bold hover:bg-slate-50" @click="printLedger">
          <Printer :size="14" aria-hidden="true" />打印本页
        </button>
        <span class="text-slate-500">CSV 按当前类型、时间、搜索条件导出，最多 {{ EXPORT_LIMIT }} 条，可用 Excel 打开。</span>
      </div>
    </div>

    <p v-if="error" class="book-panel book-alert" role="alert">{{ error }}</p>
    <p v-if="exportMessage" class="p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold text-slate-700" role="status">{{ exportMessage }}</p>
    <p v-if="receipt" class="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs font-bold text-emerald-800 flex items-start justify-between gap-2" role="status">
      <span>{{ receipt }}</span>
      <button type="button" class="shrink-0 text-emerald-900 underline" aria-label="关闭提示" @click="receipt = ''">知道了</button>
    </p>

    <!-- 冲正弹窗 -->
    <ModalTransition>
    <RelationalSale v-if="reversing" ref="saleForm" v-bind="reversing" :key="reversing.entry.id" :workspace="workspace" :offline="offline" type="reverse" @close="reversing = null" @done="reversed" />
    </ModalTransition>

    <div v-if="page.error.value" class="book-panel book-alert" role="alert"><p>{{ page.error.value }}</p><button type="button" :disabled="page.busy.value" @click="search">重试查询流水</button></div>
    <div v-if="page.busy.value && !page.rows.value.length && !page.error.value" class="bg-white border border-slate-200 rounded-2xl p-8 text-center" role="status">
      <span class="inline-block w-6 h-6 border-2 border-slate-300 border-t-emerald-600 rounded-full animate-spin" aria-hidden="true"></span>
      <p class="text-xs text-slate-500 font-medium mt-2">正在查询流水记录…</p>
    </div>
    <div v-else-if="page.rows.value.length || page.hasPrevious.value" class="space-y-2.5" :aria-busy="page.busy.value">
      <!-- 本页合计 -->
      <dl v-if="page.rows.value.length" class="ledger-totals grid grid-cols-3 gap-2 p-3 bg-white border border-slate-200/90 rounded-2xl text-xs shadow-xs">
        <div><dt class="text-slate-500 font-medium">本页充值入账</dt><dd class="m-0 font-black tabular-nums text-emerald-700">{{ formatYuan(pageTotals.recharge) }}</dd></div>
        <div><dt class="text-slate-500 font-medium">本页消费扣款</dt><dd class="m-0 font-black tabular-nums text-amber-700">{{ formatYuan(pageTotals.consume) }}</dd></div>
        <div><dt class="text-slate-500 font-medium">本页冲正净额</dt><dd class="m-0 font-black tabular-nums text-purple-700">{{ formatYuan(pageTotals.reversal) }}</dd></div>
      </dl>

      <!-- 电脑端：数据表格 -->
      <div v-if="desktop" class="ledger-table-wrap bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-auto max-h-[68vh]">
        <table class="ledger-table w-full text-left border-collapse text-sm selectable">
          <caption class="sr-only">财务流水（本页，可点击表头排序，仅对本页生效）</caption>
          <thead>
            <tr class="text-xs text-slate-600">
              <th v-for="column in columns" :key="column.key" scope="col" class="px-3 py-2.5 font-bold whitespace-nowrap" :class="column.align" :aria-sort="column.sortable ? ariaSort(sort, column.key) : undefined">
                <button v-if="column.sortable" type="button" class="inline-flex items-center gap-1 font-bold text-slate-700 hover:text-slate-900" :aria-label="`${column.label}，点击排序（仅本页）`" @click="sortBy(column.key)">
                  {{ column.label }}<ArrowUpDown :size="12" aria-hidden="true" />
                </button>
                <template v-else>{{ column.label }}</template>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="entry in sortedRows" :key="entry.id" class="border-t border-slate-100 hover:bg-slate-50/80" :class="{ 'opacity-70': entry.reversed }">
              <td class="px-3 py-2 whitespace-nowrap tabular-nums text-slate-700">{{ formatBusinessStamp(entry.occurredAt) }}</td>
              <td class="px-3 py-2 font-bold text-slate-900 max-w-[10rem] truncate" :title="entry.memberName || memberName || entry.memberId">{{ entry.memberName || memberName || entry.memberId }}</td>
              <td class="px-3 py-2 whitespace-nowrap"><span class="ledger-kind" :class="'ledger-kind-' + entry.type">{{ typeText(entry) }}</span></td>
              <td class="px-3 py-2 text-slate-700 max-w-[16rem] truncate" :title="summaryOf(entry)">{{ summaryOf(entry) }}</td>
              <td class="px-3 py-2 text-right font-black tabular-nums whitespace-nowrap" :class="amountColor(entry)">{{ formatSignedYuan(entry.deltaCents || '0') }}</td>
              <td class="px-3 py-2 text-right tabular-nums whitespace-nowrap" :class="BigInt(entry.balanceAfterCents || '0') < 0n ? 'text-rose-700 font-bold' : 'text-slate-700'">{{ formatYuan(entry.balanceAfterCents || '0') }}</td>
              <td class="px-3 py-2 whitespace-nowrap text-slate-700">{{ paymentOf(entry) || '—' }}</td>
              <td class="px-3 py-2 whitespace-nowrap text-xs font-bold">
                <span v-if="entry.reversed" class="text-purple-800">已冲正</span>
                <span v-else-if="workspace.mode === 'cloud' && !entry.confirmedAt" class="text-amber-800">待确认</span>
                <span v-else class="text-slate-500">正常</span>
              </td>
              <td class="px-3 py-2 font-mono text-[11px] text-slate-500 max-w-[9rem] truncate" :title="entry.id">{{ entry.id }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap no-print">
                <button v-if="owner && entry.type !== 'reversal' && !entry.reversed" type="button" class="px-2.5 py-1.5 rounded-lg border border-purple-300 bg-purple-50 text-purple-800 text-xs font-bold hover:bg-purple-100 disabled:opacity-50" :disabled="blocked" :aria-label="`冲正 ${entry.memberName || memberName || ''} ${formatBusinessStamp(entry.occurredAt)} 的流水`" @click="reverse(entry)">账务冲正</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- 手机：现代化流水卡片列表 -->
      <ul v-else class="space-y-2.5 p-0 m-0 list-none">
        <li v-for="entry in page.rows.value" :key="entry.id">
          <TransactionCard
            :entry="entry"
            :workspace="workspace"
            :owner="owner"
            :member-name="memberName"
            :disabled="blocked"
            :copy-text="copyText"
            @reverse="reverse"
          />
        </li>
      </ul>

      <!-- 分页控制 -->
      <nav class="ledger-pagination no-print flex items-center justify-between gap-2 p-3 bg-white border border-slate-200/90 rounded-2xl text-xs font-bold text-slate-600 shadow-xs" aria-label="流水分页">
        <div class="flex items-center gap-1.5">
          <button type="button" class="ledger-pager-button" :disabled="!page.hasPrevious.value || page.busy.value" @click="goPage('previous')">‹ 上一页</button>
          <button v-if="page.pageNumber.value > 1" type="button" class="ledger-pager-button" :disabled="page.busy.value" aria-label="回到第一页" @click="goFirst">首页</button>
        </div>
        <span class="text-[11px] text-slate-500 text-center" aria-live="polite">第 {{ page.pageNumber.value }} 页 · 本页 {{ page.rows.value.length }} 条 · 营业日 UTC+8<template v-if="page.busy.value"> · 更新中…</template></span>
        <button type="button" class="ledger-pager-button" :disabled="!page.next.value || page.busy.value" aria-label="下一页" @click="goPage('next')">下一页 ›</button>
      </nav>
    </div>
    <div v-else-if="!page.error.value" class="bg-white border border-slate-200/90 rounded-2xl p-8 text-center">
      <p class="text-xs text-slate-500 font-medium m-0">没有符合条件的交易流水记录</p>
      <button v-if="hasFilters" type="button" class="mt-3 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold btn-press" @click="clearFilters">清除筛选，查看全部流水</button>
    </div>
  </section>
</template>

<script setup>
import ModalTransition from './ModalTransition.vue';
import { ref, shallowRef, computed, watch, onScopeDispose } from 'vue';
import { ArrowUpDown, Download, Printer, User } from 'lucide-vue-next';
import { useRelationalPage } from '../composables/useRelationalPage.js';
import { useBusinessDay } from '../composables/useBusinessDay.js';
import { consumptionLabel, businessDays, formatBusinessStamp, formatSignedYuan, formatYuan, displayCents, todayBusiness } from '../relational-presentation.js';
import RelationalSale from './RelationalSale.vue';
import TransactionCard from './TransactionCard.vue';
import { canExportFiles, canPrint, downloadCsv, printPage, toCsv } from './business-export.js';
import { useDesktop } from '../composables/useDesktop.js';
import { ariaSort, nextSort, sortRows, useElementVisible, useStaleRefresh } from './business-view.js';

const props = defineProps({
  workspace: Object,
  owner: Boolean,
  offline: Boolean,
  memberId: String,
  memberName: String,
  searchQuery: { type: String, default: '' },
  copyText: Function
});
const emit = defineEmits(['all-members']);

const typeOptions = [
  { value: '', label: '全部' },
  { value: 'consume', label: '消费扣款' },
  { value: 'recharge', label: '充值入账' },
  { value: 'reversal', label: '撤销冲正' }
];

const periodOptions = [
  { value: 'all', label: '全部时间' },
  { value: 'today', label: '今天' },
  { value: 'week', label: '近7天' },
  { value: 'month', label: '本月' },
  { value: 'custom', label: '自选' }
];

const root = ref(null);
const visible = useElementVisible(root);
const desktop = useDesktop();
const query = ref(props.searchQuery || '');
const kind = ref('');
const period = ref('all');
const businessDay = useBusinessDay();
const from = ref('');
const to = ref('');
const error = ref('');
const receipt = ref('');
const reversing = shallowRef(null);
const loading = ref(false);
const saleForm = ref(null);
const sort = ref({ key: '', direction: 'asc' });
const exporting = ref(false), exportCount = ref(0), exportMessage = ref('');
const EXPORT_LIMIT = 5000;
const exportable = computed(() => canExportFiles() && props.owner);
const printable = canPrint();

const hasOpenAction = computed(() => Boolean(reversing.value || loading.value));
const blocked = computed(() => loading.value || !props.workspace.state.book || props.workspace.state.pending || props.workspace.state.pendingError || props.workspace.state.busy);

let criteria = { search: query.value }, alive = true, searchTimer, selection = 0, criteriaError = null, receiptTimer, exportToken = 0;
onScopeDispose(() => { alive = false; selection++; exportToken++; clearTimeout(searchTimer); clearTimeout(receiptTimer); });

// bounded：翻页时保留旧列表直到新一页到达，并提供上一页；筛选条件变化才清空重来。
const page = useRelationalPage(cursor => {
  if (criteriaError) return Promise.reject(criteriaError);
  return props.workspace.read('listLedger', { ...criteria, memberId: props.memberId || '', cursor, limit: desktop.value ? 50 : 25 });
}, { bounded: true });
defineExpose({
  hasOpenAction,
  search,
  goBack: () => {
    if (reversing.value) { saleForm.value?.goBack(); return true; }
    if (loading.value) { selection++; loading.value = false; return true; }
    return false;
  }
});

const columns = [
  { key: 'time', label: '时间', sortable: true, align: 'text-left' },
  { key: 'member', label: '会员', sortable: true, align: 'text-left' },
  { key: 'type', label: '类型', sortable: false, align: 'text-left' },
  { key: 'summary', label: '项目 / 摘要', sortable: false, align: 'text-left' },
  { key: 'amount', label: '变动金额', sortable: true, align: 'text-right' },
  { key: 'balance', label: '变动后余额', sortable: false, align: 'text-right' },
  { key: 'payment', label: '付款方式', sortable: false, align: 'text-left' },
  { key: 'status', label: '状态', sortable: false, align: 'text-left' },
  { key: 'id', label: '单号', sortable: false, align: 'text-left' },
  { key: 'actions', label: '操作', sortable: false, align: 'text-right no-print' }
];
const sortValue = (entry, key) => key === 'amount' ? BigInt(entry.deltaCents || '0')
  : key === 'member' ? (entry.memberName || props.memberName || entry.memberId || '') : (entry.occurredAt || '');
const sortedRows = computed(() => sortRows(page.rows.value, sort.value, sortValue));
function sortBy(key) { sort.value = nextSort(sort.value, key); }

const typeText = entry => entry.type === 'recharge' ? '充值' : entry.type === 'consume' ? '消费' : '冲正';
const paymentOf = entry => (entry.payments || []).map(item => item.method).filter(Boolean).join('、');
function summaryOf(entry) {
  if (entry.type === 'recharge' && entry.recharge) return '充值 ' + formatYuan(entry.recharge.actualPayCents) + (BigInt(entry.recharge.giftCents || '0') > 0n ? ' + 赠送 ' + formatYuan(entry.recharge.giftCents) : '');
  return entry.type === 'consume' ? consumptionLabel(entry) : entry.itemsSummary || entry.remark || (entry.type === 'recharge' ? '充值' : '账务冲正');
}
const amountColor = entry => entry.type === 'recharge' ? 'text-emerald-700' : entry.type === 'consume' ? 'text-amber-700' : 'text-purple-700';

// 本页合计只汇总当前已加载的一页（含已被冲正的原单与冲正单），不代表整个筛选范围。
const pageTotals = computed(() => {
  let recharge = 0n, consume = 0n, reversal = 0n;
  for (const entry of page.rows.value) {
    const delta = BigInt(entry.deltaCents || '0');
    if (entry.type === 'recharge') recharge += delta;
    else if (entry.type === 'consume') consume += delta < 0n ? -delta : delta;
    else reversal += delta;
  }
  return { recharge: String(recharge), consume: String(consume), reversal: String(reversal) };
});

const hasFilters = computed(() => Boolean(kind.value || period.value !== 'all' || props.memberId));
function clearFilters() {
  kind.value = ''; period.value = 'all';
  if (props.memberId) emit('all-members');
  search();
}

function selectKind(val) {
  kind.value = val;
  search();
}

function selectPeriod(val) {
  period.value = val;
  if (val !== 'custom') search();
}

function applyPreset() {
  const today = todayBusiness();
  if (period.value === 'all') {
    from.value = '';
    to.value = '';
  } else if (period.value === 'today') {
    from.value = today;
    to.value = today;
  } else if (period.value === 'week') {
    from.value = new Date(Date.parse(today + 'T00:00:00.000Z') - 6 * 86400000).toISOString().slice(0, 10);
    to.value = today;
  } else if (period.value === 'month') {
    from.value = today.slice(0, 7) + '-01';
    to.value = today;
  }
}

function search() {
  clearTimeout(searchTimer);
  if (period.value !== 'custom') applyPreset();
  error.value = '';
  criteriaError = null;
  try {
    if (period.value === 'custom' && (!from.value || !to.value)) throw new Error('请选择完整的起止日期。');
    criteria = { search: query.value, kind: kind.value, ...(from.value && to.value ? businessDays(from.value, to.value) : {}) };
  } catch (cause) { criteriaError = cause; }
  sort.value = { key: '', direction: 'asc' };
  void page.load();
}

async function goPage(direction) {
  if (direction === 'previous') await page.loadPrevious(); else await page.loadMore();
  root.value?.scrollIntoView?.({ block: 'start' });
}
function goFirst() { void page.load(); root.value?.scrollIntoView?.({ block: 'start' }); }

watch(businessDay, () => {
  if (['today', 'week', 'month'].includes(period.value)) search();
});

watch(() => props.searchQuery, val => {
  if (val !== undefined && val !== query.value) {
    query.value = val;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { if (alive) search(); }, 150);
  }
});

// 账本变化：只刷新当前可见的页，并停留在当前页；隐藏页等到再次显示时才刷新。
const refresher = useStaleRefresh(visible, () => { void page.refresh(); });
watch(visible, shown => { if (shown) refresher.show(); });
watch(() => props.memberId, () => { refresher.clear(); if (props.workspace.state.book) void page.load(); });
watch(() => props.workspace.state.revision, () => { if (props.workspace.state.book) refresher.notify(); });
if (props.workspace.state.book) void page.load();

async function reverse(entry) {
  if (blocked.value) return;
  error.value = '';
  receipt.value = '';
  loading.value = true;
  const request = ++selection;
  try {
    const member = await props.workspace.read('getMember', entry.memberId);
    if (!alive || request !== selection) return;
    reversing.value = { entry, member, scope: props.workspace.getScope() };
  } catch (cause) {
    if (alive && request === selection) error.value = cause.message;
  } finally {
    if (alive && request === selection) loading.value = false;
  }
}

function reversed(result) {
  reversing.value = null;
  receipt.value = '冲正成功，单号 ' + result.entryId + ' · 恢复后余额 ' + formatYuan(result.balanceAfterCents);
  clearTimeout(receiptTimer);
  receiptTimer = setTimeout(() => { receipt.value = ''; }, 10000);
}

// ---- 导出 / 打印（电脑端，仅用现有读接口） ----
const filterSummary = computed(() => [
  props.memberId ? '会员 ' + (props.memberName || props.memberId) : '全部会员',
  typeOptions.find(item => item.value === kind.value)?.label || '全部类型',
  period.value === 'custom' ? (from.value + ' 至 ' + to.value) : periodOptions.find(item => item.value === period.value)?.label
].join(' · '));
const printedAt = computed(() => formatBusinessStamp(new Date(Date.now()).toISOString()));
function printLedger() { printPage(); }

const exportColumns = [
  { label: '时间', value: entry => formatBusinessStamp(entry.occurredAt) },
  { label: '单号', value: entry => entry.id },
  { label: '会员', value: entry => entry.memberName || props.memberName || entry.memberId },
  { label: '类型', value: typeText },
  { label: '项目/摘要', value: entry => entry.type === 'consume' ? consumptionLabel(entry) : entry.itemsSummary || entry.remark || '' },
  { label: '变动金额(元)', value: entry => displayCents(entry.deltaCents || '0'), numeric: true },
  { label: '变动后余额(元)', value: entry => displayCents(entry.balanceAfterCents || '0'), numeric: true },
  { label: '实收(元)', value: entry => entry.recharge ? displayCents(entry.recharge.actualPayCents) : '', numeric: true },
  { label: '赠送(元)', value: entry => entry.recharge ? displayCents(entry.recharge.giftCents) : '', numeric: true },
  { label: '付款方式', value: paymentOf },
  { label: '备注', value: entry => entry.remark || '' },
  { label: '状态', value: entry => entry.reversed ? '已冲正' : entry.type === 'reversal' ? '冲正单' : '正常' },
  { label: '原单号', value: entry => entry.originalEntryId || '' }
];
async function exportLedger() {
  if (exporting.value || blocked.value) return;
  if (criteriaError) { exportMessage.value = criteriaError.message; return; }
  const token = ++exportToken, rows = [];
  exporting.value = true; exportCount.value = 0; exportMessage.value = '';
  try {
    let cursor = null, truncated = false;
    do {
      const result = await props.workspace.read('listLedger', { ...criteria, memberId: props.memberId || '', cursor, limit: 100 });
      if (!alive || token !== exportToken) return;
      rows.push(...result.items);
      exportCount.value = rows.length;
      cursor = result.nextCursor;
      if (cursor && rows.length >= EXPORT_LIMIT) { truncated = true; break; }
    } while (cursor);
    if (!rows.length) { exportMessage.value = '当前筛选没有可导出的流水。'; return; }
    downloadCsv('财务流水-' + formatBusinessStamp(new Date(Date.now()).toISOString()).slice(0, 10) + '.csv', toCsv(exportColumns, rows));
    exportMessage.value = '已导出 ' + rows.length + ' 条流水。' + (truncated ? '已达到 ' + EXPORT_LIMIT + ' 条上限，请缩小时间范围后分批导出。' : '');
  } catch (cause) {
    if (alive && token === exportToken) exportMessage.value = '导出失败：' + cause.message;
  } finally {
    if (alive && token === exportToken) exporting.value = false;
  }
}
</script>

<style scoped>
.ledger-pager-button { white-space: nowrap; min-height: 44px; padding: 8px 14px; border: 1px solid #e2e8f0; border-radius: 12px; background: white; color: #047857; font-weight: 700; }
.ledger-pager-button:disabled { color: #667b74; background: #f6f8f7; }
@media (max-width: 500px) {
  .ledger-pagination { display: grid; grid-template-columns: 1fr auto; gap: 6px; padding: 10px; }
  .ledger-pagination > span { grid-area: 1 / 1 / 2 / -1; }
  .ledger-pagination > div { justify-content: space-between; }
  .ledger-pagination .ledger-pager-button { min-width: 70px; font-size: 13px; padding-inline: 10px; }
}
.ledger-table thead th { position: sticky; top: 0; z-index: 1; background: #f8fafc; border-bottom: 1px solid #e2e8f0; }
.ledger-kind { display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 12px; font-weight: 800; }
.ledger-kind-recharge { background: #ecfdf5; color: #047857; }
.ledger-kind-consume { background: #fffbeb; color: #92400e; }
.ledger-kind-reversal { background: #f5f3ff; color: #6d28d9; }
</style>
