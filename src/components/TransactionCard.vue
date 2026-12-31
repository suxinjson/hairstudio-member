<template>
  <div 
    class="transaction-card" 
    :class="[typeClass, { expanded: isExpanded, reversed: entry.reversed }]"
  >
    <!-- 卡片主区域：整块是一个可展开的按钮（键盘 Enter / 空格，读屏播报展开状态） -->
    <div
      class="card-main"
      role="button"
      tabindex="0"
      :aria-expanded="isExpanded"
      :aria-controls="detailId"
      @click="toggleDetail"
      @keydown.enter.self.prevent="toggleDetail"
      @keydown.space.self.prevent="toggleDetail"
    >
      <!-- 左侧：类型徽章 + 会员信息 + 项目摘要 -->
      <div class="card-left">
        <div class="type-badge" :class="typeClass">
          <span class="icon" aria-hidden="true">{{ typeIcon }}</span>
          <span class="sr-only">{{ typeLabel }}</span>
        </div>
        <div class="transaction-info">
          <strong class="member-name">{{ entry.memberName || memberName || entry.memberId }}</strong>
          <p class="transaction-summary">{{ summaryText }}</p>
          <time class="transaction-time" :datetime="entry.occurredAt">{{ formatBusinessTime(entry.occurredAt) }}</time>
        </div>
      </div>
      
      <!-- 右侧：金额 + 状态 + 展开指示器 -->
      <div class="card-right">
        <div class="amount-section">
          <strong class="amount" :class="amountClass">
            {{ formatAmount }}
          </strong>
          <div class="status-badges">
            <span v-if="entry.reversed" class="badge reversed">已冲正</span>
            <span v-else-if="workspace.mode === 'cloud' && !entry.confirmedAt" class="badge pending">待确认</span>
          </div>
        </div>
        <!-- 展开指示器 -->
        <div class="expand-indicator" :class="{ rotated: isExpanded }">
          <ChevronDown :size="16" aria-hidden="true" />
        </div>
      </div>
    </div>
    
    <!-- 展开详情面板 -->
    <Transition name="expand">
      <div v-if="isExpanded" :id="detailId" class="card-detail">
        <!-- 交易详情 -->
        <div class="detail-section">
          <h5 class="detail-title">交易详情</h5>
          <dl class="detail-list">
            <div class="detail-item">
              <dt>变动后{{ balanceLabel }}</dt>
              <dd :class="balanceClass">{{ formatBalance }}</dd>
            </div>
            
            <!-- 充值详情 -->
            <template v-if="entry.type === 'recharge' && entry.recharge">
              <div class="detail-item highlight">
                <dt>实际支付</dt>
                <dd class="success">{{ formatYuan(entry.recharge.actualPayCents) }}</dd>
              </div>
              <div class="detail-item highlight">
                <dt>赠送金额</dt>
                <dd class="success">{{ formatYuan(entry.recharge.giftCents) }}</dd>
              </div>
            </template>
            
            <!-- 消费详情 -->
            <template v-if="entry.type === 'consume' && entry.items?.length">
              <div class="detail-item full-width">
                <dt>消费项目</dt>
                <dd>
                  <ul class="items-list">
                    <li v-for="(item, idx) in entry.items" :key="idx">
                      <span class="item-name">{{ consumptionLineName(item, entry) }}</span>
                      <span class="item-detail">× {{ item.quantity }}</span>
                      <span class="item-price">{{ formatYuan(item.lineTotalCents) }}</span>
                    </li>
                  </ul>
                </dd>
              </div>
            </template>
            <div class="detail-item full-width" v-if="entry.remark">
              <dt>{{ entry.type === 'consume' ? '服务备注' : entry.type === 'recharge' ? '充值备注' : '冲正原因' }}</dt>
              <dd class="remark selectable">{{ entry.remark }}</dd>
            </div>
            <div class="detail-item full-width" v-if="entry.payments?.length || entry.payMethod">
              <dt>付款方式</dt>
              <dd>{{ entry.payments?.map(p => p.method).join('、') || entry.payMethod }}</dd>
            </div>
          </dl>
        </div>
        
        <!-- 技术信息 (折叠) -->
        <details class="tech-info">
          <summary>技术信息</summary>
          <dl class="tech-list">
            <div><dt>流水单号</dt><dd class="mono selectable">{{ entry.id }}</dd></div>
            <div v-if="entry.originalEntryId">
              <dt>原单号</dt>
              <dd class="mono selectable">{{ entry.originalEntryId }}</dd>
            </div>
            <div v-if="entry.reversalEntryId">
              <dt>冲正单号</dt>
              <dd class="mono selectable">{{ entry.reversalEntryId }}</dd>
            </div>
          </dl>
        </details>
        
        <!-- 操作按钮区 -->
        <div v-if="canReverse || canCopy" class="card-actions">
          <button v-if="canCopy" type="button" class="btn-copy" @click.stop="handleCopy">
            {{ copyState === 'done' ? '已复制单号' : copyState === 'failed' ? '复制失败，请长按单号' : '复制单号' }}
          </button>
          <button 
            v-if="canReverse" 
            type="button"
            class="btn-reverse"
            :disabled="disabled"
            @click.stop="$emit('reverse', entry)"
          >
            账务冲正
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, onScopeDispose, ref } from 'vue';
import { ChevronDown } from 'lucide-vue-next';
import { consumptionLineName, consumptionLabel, formatBusinessTime, formatSignedYuan, formatYuan, formatYuanAbs } from '../relational-presentation.js';

let sequence = 0;
const props = defineProps({
  entry: { type: Object, required: true },
  workspace: { type: Object, required: true },
  owner: Boolean,
  memberName: String,
  disabled: Boolean,
  copyText: Function
});

const emit = defineEmits(['reverse']);

const isExpanded = ref(false);
const detailId = 'transaction-detail-' + (++sequence);
const copyState = ref('');
let copyTimer;
onScopeDispose(() => clearTimeout(copyTimer));

const typeClass = computed(() => {
  if (props.entry.type === 'recharge') return 'type-recharge';
  if (props.entry.type === 'consume') return 'type-consume';
  return 'type-reversal';
});

const typeIcon = computed(() => {
  if (props.entry.type === 'recharge') return '充';
  if (props.entry.type === 'consume') return '消';
  return '冲';
});
const typeLabel = computed(() => props.entry.type === 'recharge' ? '充值' : props.entry.type === 'consume' ? '消费' : '冲正');

const amountClass = computed(() => {
  if (props.entry.type === 'recharge') return 'amount-positive';
  if (props.entry.type === 'consume') return 'amount-negative';
  return 'amount-neutral';
});

const summaryText = computed(() => {
  if (props.entry.type === 'recharge') {
    return props.entry.recharge ? '充值 ' + formatYuan(props.entry.recharge.actualPayCents) : '会员充值';
  } else if (props.entry.type === 'consume') {
    return consumptionLabel(props.entry);
  } else {
    return '账务冲正';
  }
});

const formatAmount = computed(() => formatSignedYuan(props.entry.deltaCents || '0'));

const balanceLabel = computed(() => {
  const balance = BigInt(props.entry.balanceAfterCents || '0');
  return balance < 0n ? '欠款' : '余额';
});

const balanceClass = computed(() => {
  const balance = BigInt(props.entry.balanceAfterCents || '0');
  return balance < 0n ? 'danger' : '';
});

const formatBalance = computed(() => formatYuanAbs(props.entry.balanceAfterCents || '0'));

const canReverse = computed(() => {
  return props.owner && 
         props.entry.type !== 'reversal' && 
         !props.entry.reversed;
});
const canCopy = computed(() => Boolean(props.copyText || globalThis.navigator?.clipboard?.writeText));

function toggleDetail() {
  isExpanded.value = !isExpanded.value;
}

async function handleCopy() {
  try {
    if (props.copyText) await props.copyText(props.entry.id);
    else await globalThis.navigator.clipboard.writeText(props.entry.id);
    copyState.value = 'done';
  } catch {
    copyState.value = 'failed';
  }
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => { copyState.value = ''; }, 2500);
}

defineExpose({ isExpanded });
</script>

<style scoped>
.transaction-card {
  background: white;
  border: 1px solid rgb(226 232 240 / 0.9);
  border-radius: 1rem;
  padding: 1rem;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  transition: box-shadow 160ms ease;
}

@media (hover: hover) and (pointer: fine) {
  .transaction-card:hover {
    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.07);
  }
}

.transaction-card.expanded {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.transaction-card.reversed {
  opacity: 0.75;
}

/* 卡片主区域：可展开的按钮，键盘聚焦时显示焦点环 */
.card-main {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
  cursor: pointer;
  border-radius: 0.75rem;
}

.card-main:focus-visible {
  outline: 2px solid #047857;
  outline-offset: 3px;
}

.card-left {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  flex: 1;
  min-width: 0;
}

.type-badge {
  width: 2rem;
  height: 2rem;
  border-radius: 0.625rem;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-size: 0.875rem;
  font-weight: 900;
}

/* 语义色：充值 = 绿，消费 = 琥珀，冲正 = 紫；红色只留给欠款 / 负余额。 */
.type-badge.type-recharge {
  background: rgb(236 253 245);
  color: #047857;
}

.type-badge.type-consume {
  background: rgb(255 251 235);
  color: #b45309;
}

.type-badge.type-reversal {
  background: rgb(243 232 255);
  color: #7c3aed;
}

.transaction-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
  min-width: 0;
}

.member-name {
  font-size: 0.9375rem;
  font-weight: 700;
  color: #0f172a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.transaction-summary {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow-wrap: anywhere;
  white-space: normal;
  overflow: hidden;
  color: #35544e;
  font-weight: 600;
  font-size: 0.875rem;
  margin: 0;
}

.transaction-time {
  font-size: 0.75rem;
  color: #64748b;
  font-weight: 500;
}

/* 右侧金额区 */
.card-right {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
}

.amount-section {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.25rem;
}

.amount {
  font-size: 1.125rem;
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.amount-positive {
  color: #047857;
}

.amount-negative {
  color: #b45309;
}

.amount-neutral {
  color: #6d28d9;
}

.status-badges {
  display: flex;
  gap: 0.25rem;
}

.badge {
  font-size: 0.6875rem;
  font-weight: 800;
  padding: 0.125rem 0.375rem;
  border-radius: 0.25rem;
  line-height: 1;
}

.badge.reversed {
  background: rgb(245 243 255);
  color: #6d28d9;
}

.badge.pending {
  background: rgb(255 251 235);
  color: #92400e;
}

.expand-indicator {
  width: 1.25rem;
  height: 1.25rem;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #64748b;
  transition: transform 0.2s;
}

.expand-indicator.rotated {
  transform: rotate(180deg);
}

/* 展开详情 */
.card-detail {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid #e2e8f0;
}

.detail-section {
  margin-bottom: 0.75rem;
}

.detail-title {
  font-size: 0.8125rem;
  font-weight: 800;
  color: #475569;
  margin: 0 0 0.5rem 0;
  text-transform: uppercase;
  letter-spacing: 0.025em;
}

.detail-list {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
  margin: 0;
}

.detail-item {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.5rem;
  background: #f8fafc;
  border-radius: 0.5rem;
  border: 1px solid #e2e8f0;
}

.detail-item.full-width {
  grid-column: 1 / -1;
}

.detail-item.highlight {
  background: rgb(240 253 244);
  border-color: rgb(167 243 208);
}

.detail-item dt {
  font-size: 0.6875rem;
  font-weight: 600;
  color: #64748b;
  margin: 0;
}

.detail-item dd {
  overflow-wrap: anywhere;
  font-size: 0.8125rem;
  font-weight: 700;
  color: #0f172a;
  margin: 0;
  font-variant-numeric: tabular-nums;
}

.detail-item dd.success {
  color: #047857;
}

.detail-item dd.danger {
  color: #b42318;
}

.detail-item dd.remark {
  font-weight: 600;
  color: #1e293b;
}

/* 消费项目列表 */
.items-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.items-list li > .item-name { min-width: 0; overflow-wrap: anywhere; white-space: normal; }
.items-list li > :is(.item-price,.item-detail) { flex: none; }
.items-list li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.75rem;
}

.item-name {
  font-weight: 600;
  color: #1e293b;
  flex: 1;
}

.item-detail {
  color: #64748b;
  font-weight: 500;
}

.item-price {
  color: #b45309;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

/* 技术信息 */
.tech-info {
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid #e2e8f0;
}

.tech-info summary {
  font-size: 0.75rem;
  font-weight: 700;
  color: #047857;
  cursor: pointer;
  user-select: none;
  padding: 0.25rem 0;
}

@media (hover: hover) and (pointer: fine) {
  .tech-info summary:hover {
    color: #065f46;
  }
}

.tech-list {
  margin: 0.5rem 0 0 0;
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.tech-list > div {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.6875rem;
}

.tech-list dt {
  color: #64748b;
  font-weight: 600;
}

.tech-list dd {
  color: #475569;
  font-weight: 500;
  margin: 0;
  word-break: break-all;
  text-align: right;
}

.tech-list dd.mono {
  font-family: 'SF Mono', 'Monaco', 'Consolas', monospace;
  font-size: 0.6875rem;
}

.selectable {
  user-select: text;
  -webkit-user-select: text;
  cursor: text;
}

/* 操作按钮 */
.card-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.btn-reverse, .btn-copy {
  padding: 0.5rem 0.875rem;
  border-radius: 0.5rem;
  font-size: 0.75rem;
  font-weight: 700;
  border: none;
  cursor: pointer;
  transition: background-color 120ms ease, transform 120ms ease;
}

.btn-reverse {
  background: rgb(245 243 255);
  color: #6d28d9;
  border: 1px solid rgb(196 181 253);
}

@media (hover: hover) and (pointer: fine) {
  .btn-reverse:hover:not(:disabled) {
    background: rgb(237 233 254);
  }
}

.btn-reverse:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-copy {
  background: white;
  color: #047857;
  border: 1px solid #10b981;
}

@media (hover: hover) and (pointer: fine) {
  .btn-copy:hover {
    background: #f0fdf4;
  }
}

.btn-reverse:active, .btn-copy:active {
  transform: translateY(1px);
}

/* Let long receipts use their full natural height without animating a guessed limit. */
.card-main:active { opacity: .76; }
.expand-enter-active { transition: opacity 155ms ease, transform 155ms ease-out; }
.expand-leave-active { transition: opacity 95ms ease; pointer-events: none; }
.expand-enter-from { opacity: 0; transform: translateY(-5px); }
.expand-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .expand-enter-active, .expand-leave-active { transition: none; }
}

@media (max-width: 640px) {
  .amount {
    font-size: 1rem;
  }
  
  .member-name {
    font-size: 0.875rem;
  }
  
  .detail-list {
    grid-template-columns: 1fr;
  }
}
</style>
