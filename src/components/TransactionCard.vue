<template>
  <div 
    class="transaction-card" 
    :class="[typeClass, { expanded: isExpanded, reversed: entry.reversed }]"
    @click="toggleDetail"
  >
    <!-- 卡片主区域 -->
    <div class="card-main">
      <!-- 左侧：类型徽章 + 会员信息 + 项目摘要 -->
      <div class="card-left">
        <div class="type-badge" :class="typeClass">
          <span class="icon">{{ typeIcon }}</span>
        </div>
        <div class="transaction-info">
          <strong class="member-name">{{ entry.memberName || memberName || entry.memberId }}</strong>
          <p class="transaction-summary">{{ summaryText }}</p>
          <time class="transaction-time">{{ formatTime(entry.occurredAt) }}</time>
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
          <ChevronDown :size="16" />
        </div>
      </div>
    </div>
    
    <!-- 展开详情面板 -->
    <Transition name="expand">
      <div v-if="isExpanded" class="card-detail">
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
                <dd class="success">¥{{ displayCents(entry.recharge.actualPayCents) }}</dd>
              </div>
              <div class="detail-item highlight">
                <dt>赠送金额</dt>
                <dd class="success">¥{{ displayCents(entry.recharge.giftCents) }}</dd>
              </div>
              <div class="detail-item" v-if="entry.payments?.length">
                <dt>付款方式</dt>
                <dd>{{ entry.payments[0].method }}</dd>
              </div>
            </template>
            
            <!-- 消费详情 -->
            <template v-if="entry.type === 'consume' && entry.items?.length">
              <div class="detail-item full-width">
                <dt>消费项目</dt>
                <dd>
                  <ul class="items-list">
                    <li v-for="(item, idx) in entry.items" :key="idx">
                      <span class="item-name">{{ item.name }}</span>
                      <span class="item-detail">× {{ item.quantity }}</span>
                      <span class="item-price">¥{{ displayCents(item.lineTotalCents) }}</span>
                    </li>
                  </ul>
                </dd>
              </div>
              <div class="detail-item full-width" v-if="entry.remark">
                <dt>服务备注</dt>
                <dd class="remark">{{ entry.remark }}</dd>
              </div>
              <div class="detail-item" v-if="entry.payments?.length">
                <dt>付款方式</dt>
                <dd>{{ entry.payments.map(p => p.method).join(', ') }}</dd>
              </div>
            </template>
          </dl>
        </div>
        
        <!-- 技术信息 (折叠) -->
        <details class="tech-info">
          <summary>技术信息</summary>
          <dl class="tech-list">
            <div><dt>流水单号</dt><dd class="mono">{{ entry.id }}</dd></div>
            <div v-if="entry.originalEntryId">
              <dt>原单号</dt>
              <dd class="mono">{{ entry.originalEntryId }}</dd>
            </div>
            <div v-if="entry.reversalEntryId">
              <dt>冲正单号</dt>
              <dd class="mono">{{ entry.reversalEntryId }}</dd>
            </div>
          </dl>
        </details>
        
        <!-- 操作按钮区 -->
        <div class="card-actions">
          <button 
            v-if="canReverse" 
            type="button"
            class="btn-reverse"
            :disabled="disabled"
            @click.stop="$emit('reverse', entry)"
          >
            账务冲正
          </button>
          <button 
            type="button"
            class="btn-copy" 
            @click.stop="handleCopy"
          >
            复制单号
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, ref, nextTick } from 'vue';
import { ChevronDown } from 'lucide-vue-next';
import { displayCents, displayAbsoluteCents } from '../relational-presentation.js';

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
const cardRef = ref(null);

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

const amountClass = computed(() => {
  if (props.entry.type === 'recharge') return 'amount-positive';
  if (props.entry.type === 'consume') return 'amount-negative';
  return 'amount-neutral';
});

const summaryText = computed(() => {
  if (props.entry.type === 'recharge' && props.entry.recharge) {
    return `充值 ¥${displayCents(props.entry.recharge.actualPayCents)}`;
  } else if (props.entry.type === 'consume') {
    return props.entry.itemsSummary || '消费扣款';
  } else {
    return '账务冲正';
  }
});

const formatAmount = computed(() => {
  const delta = BigInt(props.entry.deltaCents || '0');
  const prefix = delta > 0n ? '+' : delta < 0n ? '−' : '';
  return `${prefix}¥${displayAbsoluteCents(props.entry.deltaCents)}`;
});

const balanceLabel = computed(() => {
  const balance = BigInt(props.entry.balanceAfterCents || '0');
  return balance < 0n ? '欠款' : '余额';
});

const balanceClass = computed(() => {
  const balance = BigInt(props.entry.balanceAfterCents || '0');
  return balance < 0n ? 'danger' : '';
});

const formatBalance = computed(() => {
  return `¥${displayAbsoluteCents(props.entry.balanceAfterCents)}`;
});

const canReverse = computed(() => {
  return props.owner && 
         props.entry.type !== 'reversal' && 
         !props.entry.reversed;
});

function formatTime(isoString) {
  const date = new Date(isoString);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today - 86400000);
  const entryDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  
  const timeStr = date.toLocaleTimeString('zh-CN', { 
    hour: '2-digit', 
    minute: '2-digit',
    hour12: false 
  });
  
  if (entryDate.getTime() === today.getTime()) {
    return `今天 ${timeStr}`;
  } else if (entryDate.getTime() === yesterday.getTime()) {
    return `昨天 ${timeStr}`;
  } else {
    return date.toLocaleString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
  }
}

function toggleDetail() {
  isExpanded.value = !isExpanded.value;
  if (isExpanded.value) {
    nextTick(() => {
      // 确保展开的卡片可见
      const card = cardRef.value?.$el || cardRef.value;
      card?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    });
  }
}

async function handleCopy() {
  if (!props.copyText) return;
  try {
    await props.copyText(props.entry.id);
    // 可以添加一个临时的提示
  } catch (error) {
    console.error('Copy failed:', error);
  }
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
  transition: all 0.2s;
  cursor: pointer;
}

.transaction-card:hover {
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.07);
}

.transaction-card.expanded {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.transaction-card.reversed {
  opacity: 0.75;
}

/* 卡片主区域 */
.card-main {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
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

.type-badge.type-recharge {
  background: rgb(236 253 245);
  color: #047857;
}

.type-badge.type-consume {
  background: rgb(255 251 235);
  color: #d97706;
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
  font-size: 0.8125rem;
  color: #64748b;
  font-weight: 500;
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.transaction-time {
  font-size: 0.75rem;
  color: #94a3b8;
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
}

.amount-positive {
  color: #047857;
}

.amount-negative {
  color: #dc2626;
}

.amount-neutral {
  color: #7c3aed;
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
  background: rgb(254 242 242);
  color: #dc2626;
}

.badge.pending {
  background: rgb(255 251 235);
  color: #d97706;
}

.expand-indicator {
  width: 1.25rem;
  height: 1.25rem;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #94a3b8;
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
  font-size: 0.8125rem;
  font-weight: 700;
  color: #0f172a;
  margin: 0;
}

.detail-item dd.success {
  color: #047857;
}

.detail-item dd.danger {
  color: #dc2626;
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
  color: #047857;
  font-weight: 700;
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

.tech-info summary:hover {
  color: #065f46;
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
  font-size: 0.625rem;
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
  transition: all 0.2s;
}

.btn-reverse {
  background: rgb(254 242 242);
  color: #dc2626;
  border: 1px solid rgb(252 165 165);
}

.btn-reverse:hover:not(:disabled) {
  background: rgb(254 226 226);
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

.btn-copy:hover {
  background: #f0fdf4;
}

.btn-reverse:active, .btn-copy:active {
  transform: translateY(1px);
}

/* 展开动画 */
.expand-enter-active, .expand-leave-active {
  transition: all 0.3s ease;
  overflow: hidden;
}

.expand-enter-from, .expand-leave-to {
  opacity: 0;
  max-height: 0;
  margin-top: 0;
  padding-top: 0;
}

.expand-enter-to, .expand-leave-from {
  opacity: 1;
  max-height: 1000px;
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
