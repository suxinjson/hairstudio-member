<template>
  <section class="financial-overview space-y-4" aria-label="经营概览">
    <!-- 关键指标卡片区 -->
    <div class="hero-cards-grid">
      <!-- 今日收支卡片 -->
      <div class="hero-card today-card">
        <div class="card-header">
          <h3 class="card-title">今日收支</h3>
          <time class="card-date">{{ todayDate }}</time>
        </div>
        
        <div v-if="todayLoading" class="card-loading">
          <div class="spinner">⏳</div>
          <p>加载中...</p>
        </div>
        
        <template v-else-if="todayData">
          <div class="metrics-grid">
            <!-- 实收充值 -->
            <div class="metric-box success">
              <span class="metric-label">实收充值</span>
              <strong class="metric-value">¥{{ displayCents(todayData.netActualPayCents) }}</strong>
              <span class="metric-sub">赠送 ¥{{ displayCents(todayData.netGiftCents) }}</span>
            </div>
            
            <!-- 消费扣款 -->
            <div class="metric-box warning">
              <span class="metric-label">消费扣款</span>
              <strong class="metric-value">¥{{ displayCents(todayData.netConsumptionCents) }}</strong>
              <span class="metric-sub">{{ todayData.consumeCount }} 笔交易</span>
            </div>
          </div>
          
          <!-- 净收益指示器 -->
          <div class="profit-indicator" :class="profitClass">
            <span class="profit-label">净收益</span>
            <strong class="profit-value">{{ profitSign }}¥{{ displayAbsoluteCents(todayProfit) }}</strong>
          </div>
        </template>
        
        <p v-else-if="todayError" class="card-error">{{ todayError }}</p>
      </div>

      <!-- 本月汇总卡片 -->
      <div class="summary-card month-card">
        <h3 class="card-title">本月汇总 ({{ currentMonth }})</h3>
        
        <div v-if="monthLoading" class="card-loading">
          <div class="spinner">⏳</div>
        </div>
        
        <template v-else-if="monthData">
          <div class="month-metrics">
            <div class="metric-item">
              <span class="metric-label">累计实收</span>
              <strong class="metric-value">¥{{ displayCents(monthData.netActualPayCents) }}</strong>
            </div>
            <div class="metric-item">
              <span class="metric-label">累计消费</span>
              <strong class="metric-value">¥{{ displayCents(monthData.netConsumptionCents) }}</strong>
            </div>
            <div class="metric-item highlight">
              <span class="metric-label">本月净收益</span>
              <strong class="metric-value positive">¥{{ displayCents(monthProfit) }}</strong>
            </div>
          </div>
        </template>
        
        <p v-else-if="monthError" class="card-error">{{ monthError }}</p>
      </div>
    </div>

    <!-- 账户健康卡片 -->
    <div class="health-card">
      <h3 class="card-title">账户健康</h3>
      
      <div v-if="balances" class="health-grid">
        <div class="health-item">
          <div class="health-icon">💰</div>
          <div class="health-content">
            <span class="health-label">会员余额总计</span>
            <strong class="health-value">¥{{ displayCents(balances.storedCents) }}</strong>
          </div>
        </div>
        
        <div class="health-item" :class="{ warning: hasDebt }">
          <div class="health-icon">{{ hasDebt ? '⚠️' : '✅' }}</div>
          <div class="health-content">
            <span class="health-label">待收欠款{{ balances.debtCount > 0 ? ` · ${balances.debtCount}人` : '' }}</span>
            <strong class="health-value" :class="{ danger: hasDebt }">¥{{ displayAbsoluteCents(balances.debtCents) }}</strong>
          </div>
        </div>
        
        <div class="health-item">
          <div class="health-icon">👥</div>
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
              
              <!-- 充值线 (绿色) -->
              <polyline 
                :points="chartPoints('netRechargeCreditCents')" 
                fill="none" 
                stroke="#10b981" 
                stroke-width="2" 
                stroke-linecap="round" 
              />
              
              <!-- 消费线 (橙色) -->
              <polyline 
                :points="chartPoints('netConsumptionCents')" 
                fill="none" 
                stroke="#f59e0b" 
                stroke-width="2" 
                stroke-linecap="round" 
              />
            </svg>
            <div class="chart-legend">
              <span class="legend-item success"><span class="dot"></span>充值</span>
              <span class="legend-item warning"><span class="dot"></span>消费</span>
            </div>
          </div>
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
          <p v-else class="insight-empty">暂无数据</p>
        </div>

        <!-- 活跃会员 Top3 -->
        <div class="insight-card top-members">
          <h4 class="insight-title">本周活跃会员</h4>
          <ol v-if="topMembers.length" class="ranking-list">
            <li 
              v-for="(member, idx) in topMembers" 
              :key="member.memberId" 
              class="ranking-item clickable"
              @click="$emit('view-member', member.memberId, member.name)"
            >
              <span class="rank" :class="rankClass(idx)">{{ rankEmoji(idx) }}</span>
              <span class="name">{{ member.name }}</span>
              <strong class="amount">¥{{ displayAbsoluteCents(member.netConsumptionCents) }}</strong>
            </li>
          </ol>
          <p v-else class="insight-empty">暂无数据</p>
        </div>
      </div>
    </div>

    <!-- 快捷入口 -->
    <div class="quick-actions">
      <button type="button" class="action-btn primary" @click="$emit('view-ledger')">
        <Receipt :size="20" />
        <span>查看流水明细</span>
      </button>
      <button type="button" class="action-btn secondary" @click="$emit('view-reports')">
        <BarChart3 :size="20" />
        <span>完整经营报表</span>
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch, onMounted, onScopeDispose } from 'vue';
import { Receipt, BarChart3 } from 'lucide-vue-next';
import { displayCents, displayAbsoluteCents, todayBusiness, businessDays } from '../relational-presentation.js';

const props = defineProps({
  workspace: { type: Object, required: true }
});

defineEmits(['view-ledger', 'view-reports', 'view-member']);

const todayLoading = ref(false);
const todayError = ref('');
const todayData = ref(null);

const monthLoading = ref(false);
const monthError = ref('');
const monthData = ref(null);

const weekTrend = ref([]);
const topServices = ref([]);
const topMembers = ref([]);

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

const profitClass = computed(() => {
  const profit = BigInt(todayProfit.value);
  if (profit > 0n) return 'positive';
  if (profit < 0n) return 'negative';
  return 'neutral';
});

const profitSign = computed(() => {
  const profit = BigInt(todayProfit.value);
  if (profit > 0n) return '+';
  if (profit < 0n) return '−';
  return '';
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

function rankEmoji(idx) {
  if (idx === 0) return '🥇';
  if (idx === 1) return '🥈';
  if (idx === 2) return '🥉';
  return String(idx + 1);
}

// 加载今日数据
async function loadTodayData() {
  todayLoading.value = true;
  todayError.value = '';
  try {
    const today = todayBusiness();
    const scope = businessDays(today, today);
    const result = await props.workspace.read('reportBusiness', { ...scope, offsetMinutes: 480 });
    todayData.value = result.summary ? { ...result.summary, balances: result.balances } : null;
  } catch (error) {
    todayError.value = error.message;
  } finally {
    todayLoading.value = false;
  }
}

// 加载本月数据
async function loadMonthData() {
  monthLoading.value = true;
  monthError.value = '';
  try {
    const today = todayBusiness();
    const monthStart = today.slice(0, 7) + '-01';
    const scope = businessDays(monthStart, today);
    const result = await props.workspace.read('reportBusiness', { ...scope, offsetMinutes: 480 });
    monthData.value = result.summary || null;
  } catch (error) {
    monthError.value = error.message;
  } finally {
    monthLoading.value = false;
  }
}

// 加载7日趋势
async function loadWeekTrend() {
  try {
    const today = todayBusiness();
    const weekAgo = new Date(Date.parse(today + 'T00:00:00Z') - 6 * 86400000).toISOString().slice(0, 10);
    const scope = businessDays(weekAgo, today);
    const result = await props.workspace.read('reportBusiness', { ...scope, offsetMinutes: 480 });
    weekTrend.value = result.trend || [];
    topMembers.value = (result.ranking || []).slice(0, 3);
  } catch (error) {
    console.error('Failed to load week trend:', error);
  }
}

// 加载热门项目
async function loadTopServices() {
  try {
    const today = todayBusiness();
    const weekAgo = new Date(Date.parse(today + 'T00:00:00Z') - 6 * 86400000).toISOString().slice(0, 10);
    const scope = businessDays(weekAgo, today);
    const result = await props.workspace.read('reportBreakdown', { ...scope, kind: 'service', limit: 3 });
    topServices.value = (result.items || []).map(item => ({
      name: item.name,
      quantity: item.quantity,
      amount: item.amountCents
    }));
  } catch (error) {
    console.error('Failed to load top services:', error);
  }
}

function loadAll() {
  displayedDay.value = todayBusiness();
  loadTodayData();
  loadMonthData();
  loadWeekTrend();
  loadTopServices();
}

watch(() => props.workspace.state.revision, () => {
  if (props.workspace.state.book) loadAll();
});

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
});
</script>

<style scoped>
.financial-overview {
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
  color: #d97706;
}

.metric-sub {
  font-size: 0.6875rem;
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
  color: #64748b;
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

.metric-item .metric-value.positive {
  color: #047857;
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
  transition: all 0.2s;
}

.insight-card:hover {
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.07);
  transform: translateY(-1px);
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
  font-size: 0.6875rem;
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
  color: #d97706;
}

.legend-item.warning .dot {
  background: #f59e0b;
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
  cursor: pointer;
  transition: background 0.2s;
}

.ranking-item.clickable:hover {
  background: #f1f5f9;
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
  color: #d97706;
}

.rank.silver {
  background: #e2e8f0;
  color: #475569;
}

.rank.bronze {
  background: rgb(254 243 199 / 0.5);
  color: #d97706;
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

.insight-empty {
  text-align: center;
  color: #94a3b8;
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

.insight-action:hover {
  background: #f0fdf4;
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
  transition: all 0.2s;
}

.action-btn.primary {
  background: #047857;
  color: white;
  box-shadow: 0 2px 4px rgba(16, 185, 129, 0.2);
}

.action-btn.primary:hover {
  background: #065f46;
  box-shadow: 0 4px 6px rgba(16, 185, 129, 0.3);
}

.action-btn.primary:active {
  transform: translateY(1px);
}

.action-btn.secondary {
  background: white;
  color: #047857;
  border: 2px solid #10b981;
}

.action-btn.secondary:hover {
  background: #f0fdf4;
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
  color: #94a3b8;
  font-size: 0.875rem;
}

.spinner {
  font-size: 2rem;
  animation: spin 2s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.card-error {
  color: #ef4444;
  font-size: 0.75rem;
  text-align: center;
  padding: 1rem;
  margin: 0;
}

/* 响应式 */
@media (min-width: 640px) {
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

@media (min-width: 768px) {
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
