<template>
  <div class="demo-wrapper">
    <!-- 顶部提示 -->
    <div class="demo-notice">
      <span>📱 财务模块重构 - 演示模式</span>
    </div>

    <!-- 模拟底部导航 -->
    <nav class="demo-nav">
      <button 
        v-for="tab in tabs" 
        :key="tab.id"
        :class="{ active: activeTab === tab.id }"
        @click="activeTab = tab.id"
      >
        {{ tab.icon }} {{ tab.label }}
      </button>
    </nav>

    <!-- 账务内容 -->
    <div v-if="activeTab === 'ledger'" class="demo-content">
      <!-- 账务分栏切换 -->
      <div class="ledger-tabs flex gap-1 p-1 bg-slate-200/80 rounded-2xl mb-4">
        <button 
          v-for="view in ledgerViews" 
          :key="view.key"
          class="flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-colors"
          :class="ledgerView === view.key ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600'"
          @click="ledgerView = view.key"
        >
          {{ view.label }}
        </button>
      </div>

      <!-- 经营概览 -->
      <FinancialOverview 
        v-if="ledgerView === 'overview'"
        :workspace="demoWorkspace"
        @view-ledger="ledgerView = 'transactions'"
        @view-reports="ledgerView = 'reports'"
      />

      <!-- 财务流水 -->
      <div v-else-if="ledgerView === 'transactions'" class="space-y-3">
        <div class="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-xs">
          <h3 class="text-sm font-bold text-slate-800 mb-2">财务流水演示</h3>
          <p class="text-xs text-slate-500">点击下方交易卡片查看详情</p>
        </div>
        
        <ul class="space-y-2.5 p-0 m-0 list-none">
          <li v-for="entry in demoTransactions" :key="entry.id">
            <TransactionCard
              :entry="entry"
              :workspace="demoWorkspace"
              :owner="true"
              :copy-text="copyText"
            />
          </li>
        </ul>
      </div>

      <!-- 完整报表 -->
      <div v-else class="bg-white border border-slate-200/90 rounded-2xl p-6 text-center">
        <p class="text-slate-500">完整报表页面（原有功能保持不变）</p>
      </div>
    </div>

    <!-- 其他标签 -->
    <div v-else class="demo-content">
      <div class="bg-white border border-slate-200/90 rounded-2xl p-6 text-center">
        <p class="text-slate-500">{{ tabs.find(t => t.id === activeTab)?.label }}</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import FinancialOverview from './components/FinancialOverview.vue';
import TransactionCard from './components/TransactionCard.vue';

const activeTab = ref('ledger');
const ledgerView = ref('overview');

const tabs = [
  { id: 'members', label: '会员', icon: '👥' },
  { id: 'ledger', label: '账务', icon: '💰' },
  { id: 'settings', label: '设置', icon: '⚙️' }
];

const ledgerViews = [
  { key: 'overview', label: '经营概览' },
  { key: 'transactions', label: '财务流水' },
  { key: 'reports', label: '完整报表' }
];

// 模拟工作空间
const demoWorkspace = {
  mode: 'demo',
  state: {
    book: { ledgerEpoch: '1' },
    revision: 0
  },
  async read(method, params) {
    if (method === 'reportBusiness') {
      return {
        summary: {
          actualPayCents: '158000',
          giftCents: '15800',
          rechargeCreditCents: '173800',
          reversedActualPayCents: '0',
          reversedGiftCents: '0',
          reversedConsumptionCents: '2000',
          netActualPayCents: '158000',
          netGiftCents: '15800',
          netRechargeCreditCents: '173800',
          consumptionCents: '84000',
          netConsumptionCents: '82000',
          netChangeCents: '91800',
          consumeCount: 25,
          reversedConsumeCount: 1,
          newActiveMemberCount: 8
        },
        balances: {
          storedCents: '523000',
          debtCents: '-32500',
          debtCount: 8,
          memberCount: 156,
          fundedCount: 98,
          lowCount: 42,
          zeroCount: 8
        },
        trend: [
          { date: '2024-01-09', netRechargeCreditCents: '15000', netConsumptionCents: '8000' },
          { date: '2024-01-10', netRechargeCreditCents: '28000', netConsumptionCents: '12000' },
          { date: '2024-01-11', netRechargeCreditCents: '32000', netConsumptionCents: '15000' },
          { date: '2024-01-12', netRechargeCreditCents: '25000', netConsumptionCents: '11000' },
          { date: '2024-01-13', netRechargeCreditCents: '31000', netConsumptionCents: '14000' },
          { date: '2024-01-14', netRechargeCreditCents: '23000', netConsumptionCents: '10000' },
          { date: '2024-01-15', netRechargeCreditCents: '19800', netConsumptionCents: '12000' }
        ],
        ranking: [
          { memberId: '001', name: '张女士', netConsumptionCents: '6800' },
          { memberId: '002', name: '李先生', netConsumptionCents: '5200' },
          { memberId: '003', name: '王女士', netConsumptionCents: '4500' }
        ]
      };
    }
    if (method === 'reportBreakdown') {
      return {
        items: [
          { name: '精剪', quantity: '68', amountCents: '34000' },
          { name: '烫发', quantity: '25', amountCents: '28000' },
          { name: '染发', quantity: '18', amountCents: '20000' }
        ]
      };
    }
    return {};
  }
};

// 模拟交易数据
const demoTransactions = [
  {
    id: 'txn-demo-001',
    memberId: 'mem-001',
    memberName: '张女士',
    type: 'recharge',
    deltaCents: '10000',
    balanceAfterCents: '50000',
    occurredAt: new Date().toISOString(),
    confirmedAt: new Date().toISOString(),
    reversed: false,
    recharge: {
      actualPayCents: '10000',
      giftCents: '1000'
    },
    payments: [{ method: '微信支付', amountCents: '10000' }],
    items: [],
    itemsSummary: '充值 ¥100.00'
  },
  {
    id: 'txn-demo-002',
    memberId: 'mem-002',
    memberName: '李先生',
    type: 'consume',
    deltaCents: '-5000',
    balanceAfterCents: '15000',
    occurredAt: new Date(Date.now() - 3600000).toISOString(),
    confirmedAt: new Date(Date.now() - 3600000).toISOString(),
    reversed: false,
    items: [
      { name: '精剪', quantity: 1, lineTotalCents: '5000' }
    ],
    payments: [],
    itemsSummary: '精剪'
  },
  {
    id: 'txn-demo-003',
    memberId: 'mem-003',
    memberName: '王女士',
    type: 'consume',
    deltaCents: '-8000',
    balanceAfterCents: '22000',
    occurredAt: new Date(Date.now() - 86400000).toISOString(),
    confirmedAt: new Date(Date.now() - 86400000).toISOString(),
    reversed: false,
    items: [
      { name: '烫发', quantity: 1, lineTotalCents: '8000' }
    ],
    payments: [],
    remark: '客人很满意',
    itemsSummary: '烫发'
  },
  {
    id: 'txn-demo-004',
    memberId: 'mem-004',
    memberName: '赵女士',
    type: 'reversal',
    deltaCents: '5000',
    balanceAfterCents: '20000',
    originalEntryId: 'txn-demo-005',
    occurredAt: new Date(Date.now() - 172800000).toISOString(),
    confirmedAt: new Date(Date.now() - 172800000).toISOString(),
    reversed: false,
    items: [],
    payments: [],
    itemsSummary: '账务冲正'
  }
];

function copyText(text) {
  console.log('复制:', text);
  alert('已复制: ' + text);
}
</script>

<style scoped>
.demo-wrapper {
  min-height: 100vh;
  background: #f8fafc;
  padding-bottom: 80px;
}

.demo-notice {
  background: linear-gradient(135deg, #10b981 0%, #059669 100%);
  color: white;
  padding: 12px 20px;
  text-align: center;
  font-size: 14px;
  font-weight: 700;
  box-shadow: 0 2px 8px rgba(16, 185, 129, 0.2);
}

.demo-content {
  max-width: 1024px;
  margin: 20px auto;
  padding: 0 16px;
}

.demo-nav {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  background: white;
  border-top: 1px solid #e2e8f0;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  padding: 8px;
  gap: 8px;
  z-index: 100;
}

.demo-nav button {
  padding: 12px;
  background: transparent;
  border: none;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 600;
  color: #64748b;
  cursor: pointer;
  transition: color 0.2s, background-color 0.2s;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

@media (hover: hover) and (pointer: fine) {
  .demo-nav button:hover { background: #f1f5f9; }
}

.demo-nav button.active {
  background: #f0fdf4;
  color: #047857;
}

.ledger-tabs {
  margin: 0 auto;
  max-width: 100%;
}
</style>
