<template>
  <section ref="root" class="financial-overview space-y-4" aria-label="经营概览">
    <!-- 关键指标卡片区 -->
    <div class="hero-cards-grid">
      <!-- 今日收支卡片 -->
      <div class="hero-card today-card">
        <div class="card-header">
          <h3 class="card-title">今日收支</h3>
          <time class="card-date">{{ todayDate }}</time>
        </div>
        
        <div v-if="todayLoading" class="card-loading" role="status">
          <span class="spinner-ring" aria-hidden="true"></span>
          <p>加载中…</p>
        </div>
        
        <template v-else-if="todayData">
          <div class="metrics-grid">
            <!-- 实收充值 -->
            <div class="metric-box success">
              <span class="metric-label">实收充值</span>
              <strong class="metric-value">{{ formatYuan(todayData.netActualPayCents) }}</strong>
              <span class="metric-sub">赠送 {{ formatYuan(todayData.netGiftCents) }}</span>
            </div>
            
            <!-- 消费扣款 -->
            <div class="metric-box warning">
              <span class="metric-label">消费扣款</span>
              <strong class="metric-value">{{ formatYuan(todayData.netConsumptionCents) }}</strong>
              <span class="metric-sub">{{ todayData.consumeCount }} 笔交易</span>
            </div>
          </div>
          
          <!-- 两项相加的合计：口径待业务确认，标签只描述计算内容，不称「收益」 -->
          <div class="profit-indicator neutral">
            <span class="profit-label">实收充值 + 消费扣款<small>两项相加，不代表利润或现金流</small></span>
            <strong class="profit-value">{{ formatYuan(todayProfit) }}</strong>
          </div>
        </template>
        
        <p v-if="todayError" class="card-error" role="alert">{{ todayData ? '刷新失败，当前显示的是上一次结果：' : '' }}{{ todayError }}</p>
      </div>

      <!-- 本月汇总卡片 -->
      <div class="summary-card month-card">
        <h3 class="card-title">本月汇总 ({{ currentMonth }})</h3>
        
        <div v-if="monthLoading" class="card-loading" role="status">
          <span class="spinner-ring" aria-hidden="true"></span>
          <p>加载中…</p>
        </div>
        
        <template v-else-if="monthData">
          <div class="month-metrics">
            <div class="metric-item">
              <span class="metric-label">本月实收充值</span>
              <strong class="metric-value">{{ formatYuan(monthData.netActualPayCents) }}</strong>
            </div>
            <div class="metric-item">
              <span class="metric-label">本月消费扣款</span>
              <strong class="metric-value consume">{{ formatYuan(monthData.netConsumptionCents) }}</strong>
            </div>
            <div class="metric-item">
              <span class="metric-label">实收 + 消费 合计<small>两项相加，口径待确认</small></span>
              <strong class="metric-value">{{ formatYuan(monthProfit) }}</strong>
            </div>
          </div>
        </template>
        
        <p v-if="monthError" class="card-error" role="alert">{{ monthData ? '刷新失败，当前显示的是上一次结果：' : '' }}{{ monthError }}</p>
      </div>
    </div>

    <!-- 账户健康卡片 -->
    <div class="health-card">
      <h3 class="card-title">账户健康</h3>
      
      <div v-if="balances" class="health-grid">
        <div class="health-item">
          <div class="health-icon"><Wallet :size="24" aria-hidden="true" /></div>
          <div class="health-content">
            <span class="health-label">会员余额总计</span>
            <strong class="health-value">{{ formatYuan(balances.storedCents) }}</strong>
          </div>
        </div>
        
        <div class="health-item" :class="{ warning: hasDebt }">
          <div class="health-icon">
            <TriangleAlert v-if="hasDebt" :size="24" aria-hidden="true" />
            <CircleCheck v-else :size="24" aria-hidden="true" />
          </div>
          <div class="health-content">
            <span class="health-label">待收欠款{{ balances.debtCount > 0 ? ` · ${balances.debtCount}人` : '' }}</span>
            <strong class="health-value" :class="{ danger: hasDebt }">{{ formatYuanAbs(balances.debtCents) }}</strong>
          </div>
        </div>
        
        <div class="health-item">
          <div class="health-icon"><Users :size="24" aria-hidden="true" /></div>
          <div class="health-content">
            <span class="health-label">在用会员</span>
            <strong class="health-value">{{ balances.memberCount }}<small> 人</small></strong>
          </div>
        </div>
      </div>
    </div>

    <!-- 快速洞察区 -->
    <div class="insights-section">
      <h3 class="section-title">快速洞察</h3>
      
      <div class="insights-grid">
        <!-- 7日趋势 -->
        <div class="insight-card trend-card" @click="$emit('view-reports')">
          <h4 class="insight-title">近7日趋势</h4>
          <div v-if="weekTrend && weekTrend.length" class="mini-chart-wrapper">
            <svg class="mini-chart" viewBox="0 0 280 60" role="img" aria-label="近7日收支趋势">
              <!-- 零基线 -->
              <line x1="10" x2="270" :y1="chartY('0')" :y2="chartY('0')" 
                stroke="#cbd5e1" stroke-width="1" stroke-dasharray="2 2" />
              
              <!-- 充值线 (绿色实线) -->
              <polyline 
                :points="chartPoints('netRechargeCreditCents')" 
                fill="none" 
                stroke="#10b981" 
                stroke-width="2" 
                stroke-linecap="round" 
              />
              
              <!-- 消费线 (琥珀色虚线) -->
              <polyline 
                :points="chartPoints('netConsumptionCents')" 
                fill="none" 
                stroke="#b45309"
                stroke-width="2" 
                stroke-linecap="round" 
                stroke-dasharray="5 3"
              />
            </svg>
            <div class="chart-legend">
              <span class="legend-item success"><span class="dot"></span>充值</span>
              <span class="legend-item warning"><span class="dot"></span>消费</span>
            </div>
          </div>
          <p v-else-if="weekLoading" class="insight-empty" role="status">加载中…</p>
          <p v-else-if="weekError" class="insight-empty insight-error" role="alert">读取失败：{{ weekError }}</p>
          <p v-else class="insight-empty">暂无数据</p>
          <button type="button" class="insight-action">查看完整报表 →</button>
        </div>

        <!-- 热门项目 Top3 -->
        <div class="insight-card top-services" @click="$emit('view-reports')">
          <h4 class="insight-title">本周热门项目</h4>
          <ol v-if="topServices.length" class="ranking-list">
            <li v-for="(item, idx) in topServices" :key="item.name" class="ranking-item">
              <span class="rank" :class="rankClass(idx)">{{ idx + 1 }}</span>
              <span class="name">{{ item.name }}</span>
              <strong class="count">{{ item.quantity }}次</strong>
            </li>
          </ol>
          <p v-else-if="servicesLoading" class="insight-empty" role="status">加载中…</p>
          <p v-else-if="servicesError" class="insight-empty insight-error" role="alert">读取失败：{{ servicesError }}</p>
          <p v-else class="insight-empty">暂无数据</p>
          <button type="button" class="insight-action">查看项目报表 →</button>
        </div>

        <!-- 活跃会员 Top3 -->
        <div class="insight-card top-members">
          <h4 class="insight-title">本周活跃会员</h4>
          <ol v-if="topMembers.length" class="ranking-list">
            <li v-for="(member, idx) in topMembers" :key="member.memberId" class="ranking-item clickable">
              <button type="button" class="ranking-button" :aria-label="`${member.name}，本周消费 ${formatYuanAbs(member.netConsumptionCents)}，查看流水`" @click="$emit('view-member', member.memberId, member.name)">
                <span class="rank" :class="rankClass(idx)">{{ idx + 1 }}</span>
                <span class="name">{{ member.name }}</span>
                <strong class="amount">{{ formatYuanAbs(member.netConsumptionCents) }}</strong>
              </button>
            </li>
          </ol>
          <p v-else-if="weekLoading" class="insight-empty" role="status">加载中…</p>
          <p v-else-if="weekError" class="insight-empty insight-error" role="alert">读取失败：{{ weekError }}</p>
          <p v-else class="insight-empty">暂无数据</p>
        </div>
      </div>
    </div>

    <!-- 快捷入口 -->
    <div class="quick-actions">
      <button type="button" class="action-btn primary" @click="$emit('view-ledger')">
        <Receipt :size="20" aria-hidden="true" />
        <span>查看流水明细</span>
      </button>
      <button type="button" class="action-btn secondary" @click="$emit('view-reports')">
        <BarChart3 :size="20" aria-hidden="true" />
        <span>完整经营报表</span>
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch, onMounted, onScopeDispose } from 'vue';
import { BarChart3, CircleCheck, Receipt, TriangleAlert, Users, Wallet } from 'lucide-vue-next';
import { formatYuan, formatYuanAbs, todayBusiness, businessDays } from '../relational-presentation.js';
import { sharedRead } from './business-report-cache.js';
import { useElementVisible, useStaleRefresh } from './business-view.js';

const props = defineProps({
  workspace: { type: Object, required: true }
});

defineEmits(['view-ledger', 'view-reports', 'view-member']);

const root = ref(null);
const visible = useElementVisible(root);

const todayLoading = ref(false);
const todayError = ref('');
const todayData = ref(null);

const monthLoading = ref(false);
const monthError = ref('');
const monthData = ref(null);

const weekTrend = ref([]);
const topServices = ref([]);
const topMembers = ref([]);
const weekLoading = ref(false), weekError = ref('');
const servicesLoading = ref(false), servicesError = ref('');

const balances = computed(() => todayData.value?.balances || null);
const hasDebt = computed(() => balances.value && BigInt(balances.value.debtCents || '0') < 0n);

const displayedDay = ref(todayBusiness());
const todayDate = computed(() => {
  const date = new Date(displayedDay.value + 'T00:00:00Z');
  return date.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', weekday: 'short' });
});

const currentMonth = computed(() => {
  return `${Number(displayedDay.value.slice(5, 7))}月`;
});

// 注意：这是「实收充值 + 消费扣款」的直接相加（公式保持原状），是否是正确的经营口径待业务确认，
// 见 docs/review/FIXES-B.md「待决策」B-47。界面只如实描述这个计算，不称之为收益。
const todayProfit = computed(() => {
  if (!todayData.value) return '0';
  const recharge = BigInt(todayData.value.netActualPayCents || '0');
  const consume = BigInt(todayData.value.netConsumptionCents || '0');
  return String(recharge + consume);
});

const monthProfit = computed(() => {
  if (!monthData.value) return '0';
  const recharge = BigInt(monthData.value.netActualPayCents || '0');
  const consume = BigInt(monthData.value.netConsumptionCents || '0');
  return String(recharge + consume);
});

// 图表计算
const chartRange = computed(() => {
  if (!weekTrend.value.length) return { min: 0n, max: 100n };
  let min = 0n, max = 0n;
  for (const day of weekTrend.value) {
    for (const key of ['netRechargeCreditCents', 'netConsumptionCents']) {
      const amount = BigInt(day[key] || '0');
      if (amount < min) min = amount;
      if (amount > max) max = amount;
    }
  }
  return { min, max: max === min ? min + 100n : max };
});

function chartY(amountCents) {
  const val = BigInt(amountCents || '0');
  const { min, max } = chartRange.value;
  return 50 - Number((val - min) * 4000n / (max - min)) / 100;
}

function chartX(idx) {
  const len = weekTrend.value.length;
  if (len <= 1) return 140;
  return 20 + (idx / (len - 1)) * 240;
}

function chartPoints(field) {
  return weekTrend.value.map((d, i) => `${chartX(i)},${chartY(d[field])}`).join(' ');
}

function rankClass(idx) {
  if (idx === 0) return 'gold';
  if (idx === 1) return 'silver';
  if (idx === 2) return 'bronze';
  return '';
}

// 每个读取都带请求序号：连续刷新时旧响应不能覆盖新数据；刷新期间保留旧值，不再把卡片换成转圈。
const sequences = { today: 0, month: 0, week: 0, services: 0 };
const weekRange = () => {
  const today = todayBusiness();
  const weekAgo = new Date(Date.parse(today + 'T00:00:00Z') - 6 * 86400000).toISOString().slice(0, 10);
  return businessDays(weekAgo, today);
};

// 加载今日数据
async function loadTodayData() {
  const request = ++sequences.today;
  todayLoading.value = !todayData.value;
  todayError.value = '';
  try {
    const today = todayBusiness();
    const scope = businessDays(today, today);
    const result = await sharedRead(props.workspace, 'reportBusiness', { ...scope, offsetMinutes: 480 });
    if (request !== sequences.today) return;
    todayData.value = result.summary ? { ...result.summary, balances: result.balances } : null;
  } catch (error) {
    if (request === sequences.today) todayError.value = error.message;
  } finally {
    if (request === sequences.today) todayLoading.value = false;
  }
}

// 加载本月数据
async function loadMonthData() {
  const request = ++sequences.month;
  monthLoading.value = !monthData.value;
  monthError.value = '';
  try {
    const today = todayBusiness();
    const monthStart = today.slice(0, 7) + '-01';
    const scope = businessDays(monthStart, today);
    const result = await sharedRead(props.workspace, 'reportBusiness', { ...scope, offsetMinutes: 480 });
    if (request !== sequences.month) return;
    monthData.value = result.summary || null;
  } catch (error) {
    if (request === sequences.month) monthError.value = error.message;
  } finally {
    if (request === sequences.month) monthLoading.value = false;
  }
}

// 加载7日趋势
async function loadWeekTrend() {
  const request = ++sequences.week;
  weekLoading.value = !weekTrend.value.length;
  weekError.value = '';
  try {
    const result = await sharedRead(props.workspace, 'reportBusiness', { ...weekRange(), offsetMinutes: 480 });
    if (request !== sequences.week) return;
    weekTrend.value = result.trend || [];
    topMembers.value = (result.ranking || []).slice(0, 3);
  } catch (error) {
    if (request === sequences.week) weekError.value = error.message;
  } finally {
    if (request === sequences.week) weekLoading.value = false;
  }
}

// 加载热门项目
async function loadTopServices() {
  const request = ++sequences.services;
  servicesLoading.value = !topServices.value.length;
  servicesError.value = '';
  try {
    const result = await sharedRead(props.workspace, 'reportBreakdown', { ...weekRange(), kind: 'service', limit: 3 });
    if (request !== sequences.services) return;
    topServices.value = (result.items || []).map(item => ({
      name: item.name,
      quantity: item.quantity,
      amount: item.amountCents
    }));
  } catch (error) {
    if (request === sequences.services) servicesError.value = error.message;
  } finally {
    if (request === sequences.services) servicesLoading.value = false;
  }
}

function loadAll() {
  displayedDay.value = todayBusiness();
  loadTodayData();
  loadMonthData();
  loadWeekTrend();
  loadTopServices();
}

// 账本变化只刷新可见的概览；隐藏时标记过期，切回来再刷新。
const refresher = useStaleRefresh(visible, loadAll);
watch(() => props.workspace.state.revision, () => {
  if (props.workspace.state.book) refresher.notify();
});
watch(visible, shown => { if (shown) refresher.show(); });

let dayTimer;
function checkDay() {
  if (document.visibilityState !== 'hidden' && props.workspace.state.book && displayedDay.value !== todayBusiness()) loadAll();
}
onMounted(() => {
  if (props.workspace.state.book) loadAll();
  window.addEventListener('focus', checkDay); document.addEventListener('visibilitychange', checkDay);
  dayTimer = setInterval(checkDay, 60000);
});
onScopeDispose(() => {
  clearInterval(dayTimer); window.removeEventListener('focus', checkDay); document.removeEventListener('visibilitychange', checkDay);
  for (const key of Object.keys(sequences)) sequences[key]++;
});
</script>

<style scoped>
.financial-overview {
  container-type: inline-size;
  max-width: 100%;
  padding-bottom: 1rem;
}

/* 今日收支卡片 */
.hero-cards-grid {
  display: grid;
  gap: 1rem;
  grid-template-columns: 1fr;
}

.hero-card, .summary-card, .health-card {
  background: white;
  border: 1px solid rgb(226 232 240 / 0.9);
  border-radius: 1rem;
  padding: 1.25rem;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.card-title {
  font-size: 1rem;
  font-weight: 800;
  color: #0f172a;
  margin: 0;
}

.card-date {
  font-size: 0.75rem;
  color: #64748b;
  font-weight: 500;
}

.metrics-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.metric-box {
  padding: 1rem;
  border-radius: 0.75rem;
  border: 1px solid;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.metric-box.success {
  background: rgb(236 253 245 / 0.7);
  border-color: rgb(167 243 208);
}

.metric-box.warning {
  background: rgb(255 251 235 / 0.7);
  border-color: rgb(253 224 71);
}

.metric-label {
  font-size: 0.75rem;
  font-weight: 700;
  color: #475569;
}

.metric-value {
  font-size: 1.5rem;
  font-weight: 900;
  color: #0f172a;
  line-height: 1;
}

.metric-box.success .metric-value {
  color: #047857;
}

.metric-box.warning .metric-value {
  color: #b45309;
}

.metric-sub {
  font-size: 0.75rem;
  font-weight: 600;
  color: #64748b;
}

/* 净收益指示器 */
.profit-indicator {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  border-radius: 0.75rem;
  border: 2px solid;
  font-weight: 700;
}

.profit-indicator.positive {
  background: rgb(240 253 244);
  border-color: #10b981;
  color: #047857;
}

.profit-indicator.negative {
  background: rgb(254 242 242);
  border-color: #ef4444;
  color: #dc2626;
}

.profit-indicator.neutral {
  background: #f8fafc;
  border-color: #cbd5e1;
  color: #334155;
}

.profit-label {
  font-size: 0.875rem;
}

.profit-value {
  font-size: 1.25rem;
  font-weight: 900;
}

/* 本月汇总 */
.month-metrics {
  display: grid;
  gap: 0.75rem;
}

.metric-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.625rem;
  background: #f8fafc;
  border-radius: 0.5rem;
  border: 1px solid #e2e8f0;
}

.metric-item.highlight {
  background: rgb(240 253 244);
  border-color: rgb(167 243 208);
}

.metric-item .metric-label {
  font-size: 0.75rem;
  color: #64748b;
}

.metric-item .metric-value {
  font-size: 1rem;
  font-weight: 900;
  color: #0f172a;
}

.metric-item .metric-value.consume {
  color: #b45309;
}

.metric-item .metric-label small,
.profit-label small {
  display: block;
  font-size: 0.6875rem;
  font-weight: 500;
  color: #64748b;
}

.metric-value,
.profit-value,
.health-value,
.amount,
.count {
  font-variant-numeric: tabular-nums;
}

/* 账户健康 */
.health-grid {
  display: grid;
  gap: 0.75rem;
}

.health-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  background: #f8fafc;
  border-radius: 0.75rem;
  border: 1px solid #e2e8f0;
}

.health-item.warning {
  background: rgb(255 251 235 / 0.7);
  border-color: rgb(253 224 71);
}

.health-icon {
  font-size: 1.5rem;
  flex-shrink: 0;
}

.health-content {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  flex: 1;
  min-width: 0;
}

.health-label {
  font-size: 0.75rem;
  color: #64748b;
  font-weight: 600;
}

.health-value {
  font-size: 1.125rem;
  font-weight: 900;
  color: #0f172a;
}

.health-value.danger {
  color: #dc2626;
}

.health-value small {
  font-size: 0.75rem;
  font-weight: 500;
  color: #64748b;
}

/* 快速洞察 */
.insights-section {
  margin-top: 1.5rem;
}

.section-title {
  font-size: 0.875rem;
  font-weight: 800;
  color: #475569;
  margin: 0 0 0.75rem 0;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.insights-grid {
  display: grid;
  gap: 0.75rem;
}

.insight-card {
  background: white;
  border: 1px solid rgb(226 232 240 / 0.9);
  border-radius: 1rem;
  padding: 1rem;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
  cursor: pointer;
  transition: transform 150ms ease, box-shadow 150ms ease;
}

@media (hover: hover) and (pointer: fine) {
  .insight-card:hover {
    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.07);
    transform: translateY(-1px);
  }
}

.insight-title {
  font-size: 0.8125rem;
  font-weight: 800;
  color: #1e293b;
  margin: 0 0 0.75rem 0;
}

/* 趋势图 */
.mini-chart-wrapper {
  margin-bottom: 0.75rem;
}

.mini-chart {
  width: 100%;
  height: 60px;
}

.chart-legend {
  display: flex;
  justify-content: center;
  gap: 1rem;
  margin-top: 0.5rem;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.75rem;
  font-weight: 700;
}

.legend-item .dot {
  width: 0.5rem;
  height: 0.25rem;
  border-radius: 999px;
  display: block;
}

.legend-item.success {
  color: #047857;
}

.legend-item.success .dot {
  background: #10b981;
}

.legend-item.warning {
  color: #b45309;
}

.legend-item.warning .dot {
  background: #b45309;
}

/* 排行榜 */
.ranking-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.ranking-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem;
  background: #f8fafc;
  border-radius: 0.5rem;
  font-size: 0.8125rem;
  border: 1px solid #e2e8f0;
}

.ranking-item.clickable {
  padding: 0;
  transition: background 0.2s;
}

.ranking-button {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  min-height: 44px;
  padding: 0.5rem;
  border-radius: 0.5rem;
  text-align: left;
  font: inherit;
  color: inherit;
}

.ranking-button:focus-visible {
  outline: 2px solid #047857;
  outline-offset: 2px;
}

@media (hover: hover) and (pointer: fine) {
  .ranking-item.clickable:hover {
    background: #f1f5f9;
  }
}

.rank {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 0.375rem;
  font-size: 0.6875rem;
  font-weight: 900;
  flex-shrink: 0;
}

.rank.gold {
  background: rgb(254 243 199);
  color: #b45309;
}

.rank.silver {
  background: #e2e8f0;
  color: #475569;
}

.rank.bronze {
  background: rgb(254 243 199 / 0.5);
  color: #b45309;
}

.name {
  flex: 1;
  font-weight: 600;
  color: #1e293b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.count, .amount {
  font-weight: 900;
  color: #047857;
  flex-shrink: 0;
}

.insight-error {
  color: #b42318 !important;
}

.insight-empty {
  text-align: center;
  color: #64748b;
  font-size: 0.75rem;
  margin: 1rem 0;
}

.insight-action {
  width: 100%;
  padding: 0.5rem;
  background: transparent;
  border: none;
  color: #047857;
  font-size: 0.75rem;
  font-weight: 700;
  cursor: pointer;
  border-radius: 0.5rem;
  transition: background 0.2s;
}

@media (hover: hover) and (pointer: fine) {
  .insight-action:hover {
    background: #f0fdf4;
  }
}

/* 快捷入口 */
.quick-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
  margin-top: 1rem;
}

.action-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.875rem 1rem;
  border-radius: 0.75rem;
  font-size: 0.875rem;
  font-weight: 700;
  border: none;
  cursor: pointer;
  transition: background-color 120ms ease, transform 120ms ease;
}

.action-btn.primary {
  background: #047857;
  color: white;
  box-shadow: 0 2px 4px rgba(16, 185, 129, 0.2);
}

@media (hover: hover) and (pointer: fine) {
  .action-btn.primary:hover {
    background: #065f46;
    box-shadow: 0 4px 6px rgba(16, 185, 129, 0.3);
  }
}

.action-btn.primary:active {
  transform: translateY(1px);
}

.action-btn.secondary {
  background: white;
  color: #047857;
  border: 2px solid #10b981;
}

@media (hover: hover) and (pointer: fine) {
  .action-btn.secondary:hover {
    background: #f0fdf4;
  }
}

.action-btn.secondary:active {
  transform: translateY(1px);
}

/* 加载和错误状态 */
.card-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 2rem;
  color: #64748b;
  font-size: 0.875rem;
}

.spinner-ring {
  width: 1.75rem;
  height: 1.75rem;
  border: 2px solid #cbd5e1;
  border-top-color: #047857;
  border-radius: 999px;
  animation: spin 0.9s linear infinite;
  margin-bottom: 0.5rem;
}

@media (prefers-reduced-motion: reduce) {
  .spinner-ring { animation-duration: 3s; }
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.card-error {
  color: #b42318;
  font-size: 0.75rem;
  text-align: center;
  padding: 1rem;
  margin: 0;
}

/* 响应式：按卡片自身所在容器的宽度排版（手机 / 窄栏 / 宽屏通用），不再依赖视口宽度 */
@container (min-width: 520px) {
  .hero-cards-grid {
    grid-template-columns: 1fr 1fr;
  }
  .insights-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .trend-card {
    grid-column: 1 / -1;
  }
}
@container (min-width: 760px) {
  .health-grid {
    grid-template-columns: repeat(3, 1fr);
  }
  .insights-grid {
    grid-template-columns: repeat(3, 1fr);
  }
  .trend-card {
    grid-column: auto;
  }
}
</style>
