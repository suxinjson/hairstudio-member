<template>
  <section ref="root" class="book-stack space-y-3.5 @container reports-page" aria-label="经营报表">
    <!-- 打印时才显示的页眉（见 relational-workspace.css 的 B 区块） -->
    <p v-if="loadedRange" class="print-only report-print-title">经营报表 · {{ loadedRange.label }} · 营业日 UTC+8</p>
    <!-- 统计周期快速切换与日期筛选 -->
    <div class="no-print bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-xs">
      <div class="report-filter-toolbar">
        <label for="report-period">统计周期</label>
        <select id="report-period" v-model="period" aria-label="统计周期" @change="selectPeriod(period)">
          <option v-for="p in periodOptions" :key="p.value" :value="p.value">{{ p.label }}</option>
        </select>
        <small>营业日 UTC+8</small>
        <template v-if="desktop && result && (exportable || printable)">
          <button v-if="exportable" type="button" class="report-tool-button" @click="exportReport"><Download :size="14" aria-hidden="true" />导出报表（CSV）</button>
          <button v-if="printable" type="button" class="report-tool-button" @click="printReport"><Printer :size="14" aria-hidden="true" />打印</button>
        </template>
      </div>

      <!-- 自选日期区间 -->
      <form v-if="period === 'custom'" class="report-custom-range mt-2.5 pt-2.5 border-t border-slate-100 gap-2" @submit.prevent="refresh">
        <label class="text-xs font-bold text-slate-600 flex items-center gap-1">
          起<input v-model="first" type="date" required class="text-xs p-1.5 border border-slate-200 rounded-lg bg-slate-50 font-medium" />
        </label>
        <label class="text-xs font-bold text-slate-600 flex items-center gap-1">
          止<input v-model="last" type="date" required class="text-xs p-1.5 border border-slate-200 rounded-lg bg-slate-50 font-medium" />
        </label>
        <button type="submit" class="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold btn-press">
          查询
        </button>
      </form>
    </div>

    <p v-if="error" class="book-panel book-alert" role="alert">{{ error }}</p>
    <p v-if="exportMessage" class="no-print p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700" role="status">{{ exportMessage }}</p>
    <div v-if="loading && !result" class="bg-white border border-slate-200 rounded-2xl p-8 text-center" role="status">
      <span class="inline-block w-6 h-6 border-2 border-slate-300 border-t-emerald-600 rounded-full animate-spin" aria-hidden="true"></span>
      <p class="text-xs text-slate-500 font-medium mt-2">正在计算经营报表…</p>
    </div>
    <!-- 已有结果时刷新不再整页换成转圈，只在顶部提示 -->
    <p v-else-if="loading" class="no-print m-0 text-xs font-bold text-slate-500" role="status">正在更新报表…</p>

    <template v-if="result">
      <p v-if="rangeEdited" class="book-hint" role="status">日期已修改，点击查询后更新。以下仍为 {{ loadedRange.label }} 的结果。</p>
      <DashboardSummary :summary="result.summary" :balances="result.balances" :period-label="loadedRange.label" />
      <p class="book-hint">充值、消费均按当前区间的交易与冲正净额核算。原消费 {{ result.summary.consumeCount }} 笔，冲正消费 {{ result.summary.reversedConsumeCount || 0 }} 笔；新增在用会员 {{ result.summary.newActiveMemberCount }} 人。</p>
      <!-- 2. 充值与消费趋势图表 (SVG 走势图) -->
      <section class="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
        <div class="flex items-center justify-between gap-2 mb-3">
          <h3 class="text-sm font-black text-slate-800 m-0">充值与消费趋势（{{ result.trendUnit === 'month' ? '按月' : '按日' }}）</h3>
          <div class="flex items-center gap-3 text-xs font-bold">
            <span class="flex items-center gap-1 text-emerald-800">
              <svg width="18" height="8" viewBox="0 0 18 8" aria-hidden="true"><line x1="0" x2="18" y1="4" y2="4" stroke="#15803d" stroke-width="2.5" stroke-linecap="round" /><circle cx="9" cy="4" r="3" fill="#15803d" /></svg>
              充值到账
            </span>
            <span class="flex items-center gap-1 text-amber-800">
              <svg width="18" height="8" viewBox="0 0 18 8" aria-hidden="true"><line x1="0" x2="18" y1="4" y2="4" stroke="#b45309" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="5 3" /><rect x="6" y="1" width="6" height="6" fill="#b45309" /></svg>
              消费扣款
            </span>
          </div>
        </div>

        <!-- SVG 折线图：手机上点击数据点查看当天金额；两条线用线型 + 标记形状区分，不只靠颜色 -->
        <div v-if="result.trend && result.trend.length" class="overflow-x-auto no-scrollbar">
          <svg class="w-full h-36 min-w-[280px]" viewBox="0 0 360 140" role="img" aria-label="充值与消费趋势图">
            <!-- 网格参考线 -->
            <line x1="10" x2="350" y1="20" y2="20" stroke="#f1f5f9" stroke-width="1" />
            <line x1="10" x2="350" y1="70" y2="70" stroke="#f1f5f9" stroke-width="1" />
            <line x1="10" x2="350" y1="120" y2="120" stroke="#f1f5f9" stroke-width="1" />
            <line x1="10" x2="350" :y1="chartY('0')" :y2="chartY('0')" stroke="#94a3b8" stroke-width="1" stroke-dasharray="3 3" data-zero-baseline />
            <text v-if="chartRange.min < 0n" x="10" :y="chartY('0') - 4" font-size="9" fill="#64748b">0 元</text>
            <text x="350" y="12" text-anchor="end" font-size="9" fill="#475569">最高 {{ formatYuan(String(chartRange.max)) }}</text>

            <!-- 充值折线 (绿色实线) -->
            <polyline
              :points="chartPoints('netRechargeCreditCents')"
              fill="none"
              stroke="#15803d"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <!-- 消费折线 (琥珀色虚线) -->
            <polyline
              :points="chartPoints('netConsumptionCents')"
              fill="none"
              stroke="#b45309"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-dasharray="6 3"
            />

            <!-- 数据圆点与提示 -->
            <g v-for="(day, idx) in result.trend" :key="day.date">
              <circle :cx="chartX(idx)" :cy="chartY(day.netRechargeCreditCents)" r="3" fill="#15803d">
                <title>{{ day.date }} 充值 ¥{{ displayCents(day.netRechargeCreditCents) }}</title>
              </circle>
              <rect :x="chartX(idx) - 3" :y="chartY(day.netConsumptionCents) - 3" width="6" height="6" fill="#b45309">
                <title>{{ day.date }} 消费 ¥{{ displayCents(day.netConsumptionCents) }}</title>
              </rect>
              <!-- 触屏 / 键盘可点的大热区 -->
              <rect
                :x="chartX(idx) - 12" y="0" width="24" height="132" fill="transparent" class="cursor-pointer"
                role="button" tabindex="0" :aria-label="`查看 ${day.date} 的充值与消费`"
                @click="pickDay(idx)" @keydown.enter.prevent="pickDay(idx)" @keydown.space.prevent="pickDay(idx)"
              />
              <!-- 日期标签 -->
              <text
                v-if="showDateTick(idx)"
                :x="chartX(idx)"
                y="136"
                text-anchor="middle"
                font-size="9"
                fill="#64748b"
                font-weight="600"
              >
                {{ day.date.slice(5) }}
              </text>
            </g>
          </svg>
        </div>
        <p v-else class="text-xs text-slate-500 text-center py-6 m-0">所选周期内暂无变动数据</p>
        <p v-if="activeDay" class="m-0 mt-2 p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 tabular-nums" role="status">
          {{ activeDay.date }} · 充值到账 <span class="text-emerald-800">{{ formatYuan(activeDay.netRechargeCreditCents) }}</span> · 消费扣款 <span class="text-amber-800">{{ formatYuan(activeDay.netConsumptionCents) }}</span>
        </p>

        <!-- 每日明细表格（电脑端默认展开） -->
        <details class="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-600" :open="desktop">
          <summary class="cursor-pointer font-bold text-emerald-800 hover:text-emerald-900 select-none py-1">
            查看每日汇总明细表 ›
          </summary>
          <div class="overflow-x-auto mt-2">
            <table class="w-full text-left border-collapse text-xs selectable">
              <thead>
                <tr class="border-b border-slate-100 text-slate-500 font-bold">
                  <th class="py-1.5 px-2">日期</th>
                  <th class="py-1.5 px-2 text-right">净充值</th>
                  <th class="py-1.5 px-2 text-right">净消费</th>
                  <th class="py-1.5 px-2 text-right">余额变化</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in result.daily" :key="row.date" class="border-b border-slate-50 font-medium">
                  <td class="py-1.5 px-2 text-slate-800 font-semibold">{{ row.date }}</td>
                  <td class="py-1.5 px-2 text-right tabular-nums text-emerald-800">{{ formatYuan(row.netRechargeCreditCents) }}</td>
                  <td class="py-1.5 px-2 text-right tabular-nums text-amber-800">{{ formatYuan(row.netConsumptionCents) }}</td>
                  <td class="py-1.5 px-2 text-right tabular-nums font-bold text-slate-700">{{ formatYuan(row.netChangeCents) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <div class="space-y-3.5 @3xl:grid @3xl:grid-cols-2 @3xl:gap-3.5 @3xl:space-y-0 @3xl:items-start">
      <!-- 4. 会员净消费排行榜 Top 10 -->
      <section class="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
        <div class="flex items-center justify-between gap-2 mb-2.5">
          <h3 class="text-sm font-black text-slate-800 m-0">会员消费排行</h3>
          <span class="text-xs text-slate-500 font-medium">前 10 名 · 按净额 · 点击查看流水</span>
        </div>

        <p v-if="!result.ranking || !result.ranking.length" class="text-xs text-slate-500 text-center py-4 m-0">
          期间没有可列入排行的消费记录
        </p>
        <ol v-else class="space-y-1.5 p-0 m-0 list-none">
          <li v-for="(row, idx) in result.ranking" :key="row.memberId">
            <button
              type="button"
              class="w-full min-h-11 flex items-center justify-between gap-2 p-2 rounded-xl border border-slate-100 hover:bg-slate-50 font-medium text-xs text-left"
              :aria-label="`${row.name}，净消费 ${formatYuan(row.netConsumptionCents)}，查看流水`"
              @click="$emit('view-member', row.memberId, row.name)"
            >
              <span class="flex items-center gap-2 min-w-0">
                <span
                  class="w-5 h-5 rounded-md flex items-center justify-center font-black text-[11px] shrink-0"
                  :class="idx === 0 ? 'bg-amber-100 text-amber-800' : idx === 1 ? 'bg-slate-200 text-slate-700' : idx === 2 ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'"
                >
                  {{ idx + 1 }}
                </span>
                <strong class="text-slate-800 truncate">{{ row.name }}</strong>
              </span>
              <strong class="text-amber-800 font-black shrink-0 tabular-nums">{{ formatYuan(row.netConsumptionCents) }}</strong>
            </button>
          </li>
        </ol>
      </section>

      <!-- 5. 交易核对看板 -->
      <section class="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
        <h3 class="text-sm font-black text-slate-800 m-0 mb-2.5">交易核对与账户平衡</h3>
        <dl class="grid grid-cols-2 gap-2 text-xs">
          <div v-for="[label, amount] in metrics" :key="label" class="flex justify-between items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100">
            <dt class="text-slate-600 font-medium">{{ label }}</dt>
            <dd class="text-slate-800 font-bold m-0 tabular-nums text-right selectable">{{ formatYuan(amount) }}</dd>
          </div>
        </dl>
      </section>
      </div>

      <!-- 6. 成交明细结构分析 (按付款方式 / 按服务项目) -->
      <section class="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
        <div class="flex items-center justify-between gap-2 mb-3">
          <h3 class="text-sm font-black text-slate-800 m-0">成交结构汇总</h3>
          <div class="flex gap-1 bg-slate-100 p-0.5 rounded-xl text-xs font-bold">
            <button
              type="button"
              class="px-2.5 py-1 rounded-lg transition-colors"
              :class="kind === 'payment' ? 'bg-white text-emerald-900 shadow-xs' : 'text-slate-600'"
              :aria-pressed="kind === 'payment'"
              @click="kind = 'payment'; breakdown.load()"
            >
              付款方式
            </button>
            <button
              type="button"
              class="px-2.5 py-1 rounded-lg transition-colors"
              :class="kind === 'service' ? 'bg-white text-emerald-900 shadow-xs' : 'text-slate-600'"
              :aria-pressed="kind === 'service'"
              @click="kind = 'service'; breakdown.load()"
            >
              服务项目
            </button>
          </div>
        </div>

        <p v-if="breakdown.error.value" class="book-alert text-xs" role="alert">{{ breakdown.error.value }}</p>
        <p v-else-if="breakdown.busy.value && !breakdown.rows.value.length" class="text-xs text-slate-500 text-center py-4" role="status">正在查询结构明细…</p>
        <p v-else-if="!breakdown.rows.value.length" class="text-xs text-slate-500 text-center py-4 m-0">没有符合期间的结构明细</p>
        <div v-else class="overflow-x-auto" :aria-busy="breakdown.busy.value">
          <table class="w-full text-left text-xs border-collapse selectable">
            <thead>
              <tr class="border-b border-slate-100 text-slate-500 font-bold">
                <th class="py-2 px-2">名称</th>
                <th v-if="kind === 'service'" class="py-2 px-2 text-right">净数量</th>
                <th class="py-2 px-2 text-right">净额</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in breakdown.rows.value" :key="row.name + ':' + (row.serviceId || '')" class="border-b border-slate-50 font-medium">
                <td class="py-2 px-2 text-slate-800 font-semibold">{{ row.name }}</td>
                <td v-if="kind === 'service'" class="py-2 px-2 text-right tabular-nums text-slate-600">{{ row.quantity }}</td>
                <td class="py-2 px-2 text-right tabular-nums font-black text-amber-800">{{ formatYuan(row.amountCents) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="breakdown.hasPrevious.value || breakdown.next.value" class="no-print flex justify-between items-center mt-3 pt-2 border-t border-slate-100 text-xs">
          <button type="button" class="report-pager-button" :disabled="!breakdown.hasPrevious.value || breakdown.busy.value" @click="breakdown.loadPrevious()">‹ 上一页</button>
          <span class="text-slate-500" aria-live="polite">第 {{ breakdown.pageNumber.value }} 页</span>
          <button type="button" class="report-pager-button" :disabled="!breakdown.next.value || breakdown.busy.value" @click="breakdown.loadMore()">下一页 ›</button>
        </div>
      </section>
    </template>
  </section>
</template>

<script setup>
import { computed, onMounted, onScopeDispose, ref, shallowRef, watch } from 'vue';
import { Download, Printer } from 'lucide-vue-next';
import { displayCents, formatYuan, businessDays, todayBusiness, BUSINESS_OFFSET } from '../relational-presentation.js';
import DashboardSummary from './DashboardSummary.vue';
import { useRelationalPage } from '../composables/useRelationalPage.js';
import { sharedRead } from './business-report-cache.js';
import { canExportFiles, canPrint, csvCell, downloadCsv, printPage, toCsv } from './business-export.js';
import { useDesktop } from '../composables/useDesktop.js';
import { useElementVisible, useStaleRefresh } from './business-view.js';

const props = defineProps({ workspace: Object, initialPeriod: { type: String, default: 'month' } });
defineEmits(['view-member']);

const periodOptions = [
  { value: 'month', label: '本月' },
  { value: 'today', label: '今天' },
  { value: 'yesterday', label: '昨天' },
  { value: 'week', label: '近7天' },
  { value: 'last30', label: '近30天' },
  { value: 'custom', label: '自选' }
];

const root = ref(null);
const visible = useElementVisible(root);
const desktop = useDesktop();
const period = ref(props.initialPeriod);
const initialDay = todayBusiness();
const last = ref(initialDay);
const first = ref(props.initialPeriod === 'today' ? initialDay : initialDay.slice(0, 7) + '-01');
const kind = ref('payment');
const result = shallowRef(null);
const loadedRange = shallowRef(null);
const rangeEdited = computed(() => Boolean(loadedRange.value && (first.value !== loadedRange.value.first || last.value !== loadedRange.value.last)));
const loading = ref(false);
const error = ref('');
const activeIndex = ref(-1);
const exportMessage = ref('');
const exportable = canExportFiles();
const printable = canPrint();

let scope = businessDays(first.value, last.value), sequence = 0, rolloverTimer, lastLoadedAt = 0;
let submittedRange = { first: first.value, last: last.value, label: period.value === 'today' ? '今日 ' + first.value : first.value + ' 至 ' + last.value };
onScopeDispose(() => {
  sequence++;
  clearTimeout(rolloverTimer);
  document.removeEventListener('visibilitychange', onForeground);
  window.removeEventListener('focus', onForeground);
});

// 结构汇总：翻页时保留旧表格直到新页到达，并提供上一页。
const breakdown = useRelationalPage(cursor => props.workspace.read('reportBreakdown', { ...scope, kind: kind.value, cursor, limit: 25 }), { bounded: true });

const metrics = computed(() => {
  const row = result.value?.summary;
  return row ? [
    ['实收充值', row.actualPayCents],
    ['赠送', row.giftCents],
    ['充值毛额（含赠送）', row.rechargeCreditCents],
    ['冲正退回实收', row.reversedActualPayCents],
    ['冲正退回赠送', row.reversedGiftCents],
    ['到账充值（净，含赠送）', row.netRechargeCreditCents],
    ['消费毛额', row.consumptionCents],
    ['冲正退回消费', row.reversedConsumptionCents],
    ['消费扣款（净）', row.netConsumptionCents],
    ['余额净变动', row.netChangeCents]
  ] : [];
});

function computeDates(p) {
  const today = todayBusiness();
  const daysAgo = n => new Date(Date.parse(today + 'T00:00:00Z') - n * 86400000).toISOString().slice(0, 10);

  if (p === 'today') {
    return { start: today, end: today };
  } else if (p === 'yesterday') {
    const yStr = daysAgo(1);
    return { start: yStr, end: yStr };
  } else if (p === 'week') {
    return { start: daysAgo(6), end: today };
  } else if (p === 'last30') {
    return { start: daysAgo(29), end: today };
  } else if (p === 'month') {
    return { start: today.slice(0, 7) + '-01', end: today };
  }
  return { start: first.value, end: last.value };
}

function selectPeriod(p) {
  period.value = p;
  if (p !== 'custom') {
    const range = computeDates(p);
    first.value = range.start;
    last.value = range.end;
    refresh();
  }
}

// 图表辅助计算
const chartRange = computed(() => {
  const list = result.value?.trend || [];
  let min = 0n, max = 0n;
  for (const day of list) for (const key of ['netRechargeCreditCents', 'netConsumptionCents']) {
    const amount = BigInt(day[key] || '0');
    if (amount < min) min = amount;
    if (amount > max) max = amount;
  }
  return { min, max: max === min ? min + 100n : max };
});

function chartX(idx) {
  const list = result.value?.trend || [];
  if (list.length <= 1) return 180;
  return 20 + (idx / (list.length - 1)) * 320;
}

function chartY(amountCents) {
  const val = BigInt(amountCents || '0'), { min, max } = chartRange.value;
  return 120 - Number((val - min) * 9500n / (max - min)) / 100;
}

function chartPoints(field) {
  const list = result.value?.trend || [];
  return list.map((d, i) => `${chartX(i)},${chartY(d[field])}`).join(' ');
}

function showDateTick(idx) {
  const len = result.value?.trend?.length || 0;
  if (len <= 4) return true;
  return idx === 0 || idx === len - 1 || idx % Math.ceil(len / 4) === 0;
}
const activeDay = computed(() => result.value?.trend?.[activeIndex.value] || null);
function pickDay(idx) { activeIndex.value = activeIndex.value === idx ? -1 : idx; }

// keep：同一区间的刷新（账本变化 / 回到前台）保留旧结果，只在后台更新；换区间才清掉旧结果。
async function load(range, { keep = false, shared = false } = {}) {
  const request = ++sequence;
  const requestScope = businessDays(range.first, range.last);
  submittedRange = range;
  scope = requestScope;
  loading.value = true;
  error.value = '';
  try {
    // 自动刷新（账本变化 / 回前台 / 首次打开）与经营概览共用读取；用户主动「查询」始终重新读取。
    const input = { ...requestScope, offsetMinutes: BUSINESS_OFFSET };
    const value = await (shared ? sharedRead(props.workspace, 'reportBusiness', input) : props.workspace.read('reportBusiness', input));
    if (request === sequence) {
      const sameRange = loadedRange.value && loadedRange.value.first === range.first && loadedRange.value.last === range.last;
      loadedRange.value = range;
      result.value = value;
      lastLoadedAt = Date.now();
      if (!sameRange) activeIndex.value = -1;
      void (sameRange ? breakdown.refresh() : breakdown.load());
    }
  } catch (cause) {
    if (request === sequence) {
      error.value = cause.message;
      if (!keep) { result.value = null; loadedRange.value = null; }
    }
  } finally {
    if (request === sequence) loading.value = false;
  }
}

function refresh({ keepWhenSame = false, shared = false } = {}) {
  try {
    if (period.value !== 'custom') {
      const dates = computeDates(period.value);
      first.value = dates.start;
      last.value = dates.end;
    }
    businessDays(first.value, last.value);
    const loaded = loadedRange.value;
    void load(
      { first: first.value, last: last.value, label: period.value === 'today' ? '今日 ' + first.value : first.value + ' 至 ' + last.value },
      { keep: keepWhenSame && Boolean(loaded && loaded.first === first.value && loaded.last === last.value), shared }
    );
  } catch (cause) {
    sequence++;
    loading.value = false;
    result.value = null;
    loadedRange.value = null;
    submittedRange = null;
    error.value = cause.message;
  }
}

// 账本变化：可见则后台刷新（保留旧结果），隐藏则等到再次显示。
function refreshForLedger() {
  if (period.value !== 'custom') refresh({ keepWhenSame: true, shared: true });
  else if (submittedRange) void load(submittedRange, { keep: true, shared: true });
}
const refresher = useStaleRefresh(visible, refreshForLedger);
watch(() => props.workspace.state.revision, () => { if (props.workspace.state.book) refresher.notify(); });
watch(visible, shown => { if (shown) refresher.show(); });
if (props.workspace.state.book) refreshForLedger();

function scheduleRollover() {
  clearTimeout(rolloverTimer);
  const now = Date.now(), next = (Math.floor((now + BUSINESS_OFFSET * 60000) / 86400000) + 1) * 86400000 - BUSINESS_OFFSET * 60000;
  rolloverTimer = setTimeout(() => {
    if (period.value !== 'custom' && props.workspace.state.book) refresh();
    scheduleRollover();
  }, Math.max(1, next - now + 50));
}
// 回到前台 / 窗口获得焦点：营业日换了或已超过 60 秒才重算，避免来回切窗口时整页闪烁。
function onForeground() {
  if (document.visibilityState !== 'hidden' && period.value !== 'custom' && props.workspace.state.book) {
    const dates = computeDates(period.value), loaded = loadedRange.value;
    const rolled = !loaded || loaded.first !== dates.start || loaded.last !== dates.end;
    if (rolled || Date.now() - lastLoadedAt > 60000) refresh({ keepWhenSame: true, shared: true });
  }
  scheduleRollover();
}
onMounted(() => {
  document.addEventListener('visibilitychange', onForeground);
  window.addEventListener('focus', onForeground);
  scheduleRollover();
});

// ---- 电脑端：导出 / 打印（只用已加载的数据） ----
function printReport() { printPage(); }
function exportReport() {
  const data = result.value;
  if (!data) return;
  const yuan = value => displayCents(value || '0');
  const daily = toCsv([
    { label: '日期', value: row => row.date },
    { label: '净充值(元)', value: row => yuan(row.netRechargeCreditCents), numeric: true },
    { label: '净消费(元)', value: row => yuan(row.netConsumptionCents), numeric: true },
    { label: '余额变化(元)', value: row => yuan(row.netChangeCents), numeric: true }
  ], data.daily || []);
  const ranking = toCsv([
    { label: '排名', value: row => row.rank, numeric: true },
    { label: '会员', value: row => row.name },
    { label: '净消费(元)', value: row => yuan(row.netConsumptionCents), numeric: true }
  ], (data.ranking || []).map((row, index) => ({ ...row, rank: index + 1 })));
  const summary = toCsv([
    { label: '指标', value: row => row[0] },
    { label: '金额(元)', value: row => yuan(row[1]), numeric: true }
  ], metrics.value);
  const body = [
    csvCell('经营报表 ' + loadedRange.value.label + '（营业日 UTC+8）'), '', csvCell('每日明细'), daily.replace('\uFEFF', '').trimEnd(),
    '', csvCell('会员消费排行'), ranking.replace('\uFEFF', '').trimEnd(), '', csvCell('交易核对'), summary.replace('\uFEFF', '').trimEnd()
  ].join('\r\n');
  downloadCsv('经营报表-' + loadedRange.value.first + '至' + loadedRange.value.last + '.csv', '\uFEFF' + body + '\r\n');
  exportMessage.value = '已导出 ' + loadedRange.value.label + ' 的经营报表。';
}
</script>

<style scoped>
.report-filter-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 14px; }
.report-filter-toolbar select { flex: 1; min-width: 80px; min-height: 44px; border: 1px solid #e2e8f0; border-radius: 12px; background: #f8fafc; padding: 8px; }
.report-filter-toolbar small { color: #64748b; font-size: 12px; }
.report-tool-button { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 6px 12px; border: 1px solid #cbd5e1; border-radius: 10px; background: white; color: #1e293b; font-size: 12px; font-weight: 700; }
@media (hover: hover) and (pointer: fine) {
  .report-tool-button:hover { background: #f8fafc; }
}
.report-pager-button { min-height: 40px; padding: 6px 12px; border: 1px solid #e2e8f0; border-radius: 10px; background: white; color: #047857; font-weight: 700; }
.report-pager-button:disabled { opacity: .4; }
</style>
