<template>
  <div class="book-workspace-root">
  <div class="book-workbench book-stack max-w-full overflow-x-hidden" :key="bookKey">
    <RelationalPending v-if="workspace.state.book" :workspace="workspace" :owner="owner" :copy-text="copyText" />
    <p v-if="workspace.state.financialMessage" class="book-panel book-success" role="status">{{ workspace.state.financialMessage }}</p>
    <p v-if="workspace.state.financialError" class="book-panel book-alert" role="alert">{{ workspace.state.financialError }}</p>
    <slot name="connection" />
    <p v-if="workspace.state.busy" class="busy-pill" role="status">正在处理，请稍候…</p>

    <div v-if="active !== 'settings' && !workspace.state.book" class="book-panel book-stack">
      <p :role="workspace.state.error ? 'alert' : 'status'">{{ workspace.state.error || '正在打开账本…' }}</p>
      <button v-if="workspace.state.status !== 'loading'" type="button" @click="workspace.connect()">重试连接</button>
    </div>

    <!-- 1. 会员中心主视图 -->
    <RelationalMembers 
      v-if="workspace.state.book && showMembers && visitedPages.has('members')" v-show="active === 'members'"
      ref="memberPage" 
      :workspace="workspace" 
      :owner="owner" 
      :writable="profileWritable"
      :cashier-writable="writable"
      :offline="workspace.mode !== 'standalone' && !online"
      :feature="feature" 
      :announce="announce" 
      :copy-text="copyText"
      :member-notes-label="memberNotesLabel"
      :balance-filter="balanceFilter || memberFilter" 
      :search-query="searchQuery"
      @update:balance-filter="memberFilter = $event; $emit('update:balanceFilter', $event)"
      @update:search-query="$emit('update:searchQuery', $event)"
      @history="openHistory"
      @manage-services="handleManageServices"
    />

    <!-- 2. 账务中心：经营概览与财务流水 -->
    <div v-if="workspace.state.book && showLedger && visitedPages.has('ledger')" v-show="active === 'ledger'" class="space-y-3.5">
      <!-- 账务分栏切换器 -->
      <div class="ledger-tabs flex gap-1 p-1 bg-slate-200/80 rounded-2xl" role="group" aria-label="账务视图">
        <button 
          v-for="view in ledgerViews" 
          :key="view.key" 
          type="button" 
          class="ledger-tab-btn flex-1 flex flex-col items-center gap-1 py-2 px-3 rounded-xl text-xs font-bold transition-colors"
          :class="ledgerView === view.key ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'"
          :aria-pressed="ledgerView === view.key"
          @click="ledgerView = view.key"
        >
          <component :is="view.icon" :size="18" aria-hidden="true" />
          <span class="text-[11px]">{{ view.label }}</span>
        </button>
      </div>

      <!-- 经营概览 (新首页) -->
      <FinancialOverview 
        v-if="feature('reports') && visitedLedger.has('overview')" v-show="ledgerView === 'overview'"
        :workspace="workspace"
        @view-ledger="ledgerView = 'transactions'"
        @view-reports="ledgerView = 'reports'"
        @view-member="openHistory"
      />

      <!-- 完整经营报表 -->
      <RelationalReports v-if="feature('reports') && visitedLedger.has('reports')" v-show="ledgerView === 'reports'" :workspace="workspace" initial-period="today" />

      <!-- 财务流水明细 -->
      <RelationalLedger 
        v-if="feature('cashier') && visitedLedger.has('transactions')" v-show="ledgerView === 'transactions'"
        ref="ledgerPage" 
        :workspace="workspace" 
        :owner="owner && writable"
        :offline="workspace.mode !== 'standalone' && !online"
        :member-id="history.id"
        :member-name="history.name" 
        :search-query="searchQuery"
        :copy-text="copyText"
        @all-members="history = {}" 
      />

    </div>

    <!-- 3. 设置中心主视图 (分类聚合概览与独立二级页面) -->
    <!-- 手机：分类列表与详情二选一（下钻）；桌面（≥1024px）：左侧分类 + 右侧详情（.settings-layout） -->
    <div v-show="active === 'settings'" class="settings-layout">
      <!-- 分类聚合菜单：手机进入子页后隐藏，桌面常驻左侧 -->
      <SettingsOverview
        class="settings-nav"
        :class="{ 'settings-nav-collapsed': settingsSubTab !== 'overview' }"
        :groups="settingsGroups"
        :active-page="settingsSubTab"
        :store-name="storeName"
        :connection-label="connectionLabel"
        :cloud-online="online"
        :dirty-pages="dirtyList"
        @navigate="settingsSubTab = $event"
      />

      <!-- 二级设置项主视图 (手机带顶部返回条；桌面只显示标题) -->
      <div v-show="settingsSubTab !== 'overview'" class="settings-detail space-y-3">
        <div class="settings-page-heading flex items-center justify-between p-3 bg-white rounded-2xl border border-slate-200/90 shadow-xs mb-3">
          <button
            type="button"
            class="settings-back mobile-only flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl btn-press"
            :disabled="workspace.state.busy"
            @click="settingsSubTab = 'overview'"
          >
            <ChevronLeft :size="16" aria-hidden="true" />
            <span>返回设置</span>
          </button>
          <h2 class="text-sm font-black text-slate-800 m-0">{{ currentSettingsTitle }}</h2>
        </div>

        <RelationalConfiguration
          v-if="visitedSettings.has('configuration')" v-show="settingsSubTab === 'configuration'"
          :workspace="workspace"
          :owner="owner && profileWritable"
          @dirty-change="setDirty('configuration', $event)"
        />

        <RelationalBatches
          v-if="visitedSettings.has('batches')" v-show="settingsSubTab === 'batches'"
          :workspace="workspace"
          :writable="profileWritable"
        />

        <div v-if="visitedSettings.has('backup') && owner && backup && feature('backup')" v-show="settingsSubTab === 'backup'" class="book-stack">
          <RelationalBackup
            :workspace="workspace"
            :controller="backup"
            @backed-up="emit('backed-up', $event)"
          />
        </div>

        <div v-if="visitedSettings.has('store')" v-show="settingsSubTab === 'store'">
          <slot name="store" :set-dirty="value => setDirty('store', value)"><slot /></slot>
        </div>

        <div v-if="visitedSettings.has('voice')" v-show="settingsSubTab === 'voice'">
          <slot name="voice" :active="active === 'settings' && settingsSubTab === 'voice'" :set-dirty="value => setDirty('voice', value)"><slot /></slot>
        </div>

        <div v-if="settingsSubTab === 'account'">
          <slot name="account" />
          <slot />
        </div>
        <div v-else-if="settingsSubTab === 'update'">
          <slot name="update" />
        </div>

        <div v-else-if="settingsSubTab === 'help'" class="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-3">
          <h3 class="text-base font-black text-slate-900 m-0">使用帮助</h3>
          <div class="space-y-2.5 text-xs text-slate-600 leading-relaxed">
            <p v-if="workspace.mode === 'standalone'" class="m-0"><strong>独立离线：</strong>在离线授权有效期内，本机可读取资料与记账。独立账本不会自动上传云端，请定期保存并核验外部备份。</p>
            <p v-else-if="workspace.mode === 'cloud'" class="m-0"><strong>云账本：</strong>断网时可以查看本机已同步的资料，充值和消费需要联网。如果提示“结果不确定”，先点顶部的「提醒中心」（铃铛图标）查看这笔有没有记上，再决定要不要重记。</p>
            <p v-else class="m-0"><strong>网页收银：</strong>需要连接服务器才能查看资料和记账。如果提示“结果不确定”，先点顶部的「提醒中心」（铃铛图标）查看这笔有没有记上，再记下一笔。</p>
            <p class="m-0"><strong>欠款与冲正：</strong>消费超过余额会形成欠款，需要勾选确认后才能记账。记错的流水由店主冲正：原记录会保留，只是把账调回来；已经付给顾客的钱要另外处理。</p>
            <p class="m-0"><strong>备份：</strong>{{ workspace.mode === 'standalone' ? '从数据备份与恢复保存账本，并确认外部文件读回核验成功。' : '店主可在商家后台执行云端备份，备份结果需核验。' }}</p>
            <p v-if="feature('voice')" class="m-0"><strong>语音：</strong>交易成功后按门店配置播报，是否入账以交易回执为准。</p>
          </div>
        </div>

        <div v-else class="space-y-3">
          <slot />
        </div>
      </div>
    </div>
  </div>

  <!-- 4. 底部主入口导航栏 (固定居底，三个主功能区，手势安全区适配) -->
  <nav class="app-nav fixed bottom-0 left-0 right-0 z-30 bg-white/95 border-t border-slate-200/90 shadow-lg pb-gesture-safe" aria-label="主导航">
    <!-- 桌面侧边栏的品牌区（手机隐藏） -->
    <div class="app-nav-brand desktop-only" aria-hidden="true">
      <img src="/member-light.svg" alt="" width="36" height="36" class="app-nav-brand-icon" />
      <span class="app-nav-brand-name">会员管家</span>
    </div>
    <div class="grid h-16 max-w-lg mx-auto" :style="{ gridTemplateColumns: 'repeat(' + navigationCount + ', minmax(0, 1fr))' }">
      <button 
        type="button" 
        v-if="showMembers"
        @click="openPage('members')"
        :disabled="workspace.state.busy"
        :aria-current="active === 'members' ? 'page' : undefined" 
        aria-label="会员收银" 
        :class="{ 'nav-active': active === 'members' }" 
        class="app-nav-item flex flex-col items-center justify-center gap-1 text-slate-500 font-bold text-xs btn-press"
      >
        <UsersRound :size="22" aria-hidden="true" />
        <span>会员收银</span>
      </button>

      <button 
        type="button" 
        @click="openLedgerView('transactions')" 
        v-if="showLedger"
        :disabled="workspace.state.busy"
        :aria-current="active === 'ledger' ? 'page' : undefined" 
        aria-label="财务流水" 
        :class="{ 'nav-active': active === 'ledger' }" 
        class="app-nav-item flex flex-col items-center justify-center gap-1 text-slate-500 font-bold text-xs btn-press"
      >
        <ChartNoAxesCombined :size="22" aria-hidden="true" />
        <span>财务流水</span>
      </button>

      <button 
        type="button" 
        @click="openSettings"
        :disabled="workspace.state.busy"
        :aria-current="active === 'settings' ? 'page' : undefined" 
        aria-label="账号与设置" 
        :class="{ 'nav-active': active === 'settings' }" 
        class="app-nav-item flex flex-col items-center justify-center gap-1 text-slate-500 font-bold text-xs btn-press"
      >
        <Settings :size="22" aria-hidden="true" />
        <span>账号与设置</span>
      </button>
    </div>
    <p class="app-nav-foot desktop-only"><kbd>/</kbd> 搜索　<kbd>Esc</kbd> 返回上一级</p>
  </nav>
  <ConfirmModal :modal="confirmation" @cancel="finish(false)" @accept="finish(true)" />
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, nextTick, reactive, ref, watch } from 'vue';
import { UsersRound, ChartNoAxesCombined, Settings, Receipt, BarChart3, ChevronLeft, LayoutDashboard } from 'lucide-vue-next';
import { useDesktop } from '../composables/useDesktop.js';
import RelationalMembers from './RelationalMembers.vue';
import RelationalLedger from './RelationalLedger.vue';
import FinancialOverview from './FinancialOverview.vue';
const RelationalReports = defineAsyncComponent(() => import('./RelationalReports.vue'));
const RelationalConfiguration = defineAsyncComponent(() => import('./RelationalConfiguration.vue'));
import RelationalPending from './RelationalPending.vue';
const RelationalBatches = defineAsyncComponent(() => import('./RelationalBatches.vue'));
const RelationalBackup = defineAsyncComponent(() => import('./RelationalBackup.vue'));
import SettingsOverview from './SettingsOverview.vue';
import ConfirmModal from './ConfirmModal.vue';
import { useConfirm } from '../composables/useConfirm.js';

const props = defineProps({
  workspace: { type: Object, required: true },
  owner: Boolean,
  profileWritable: Boolean,
  writable: Boolean,
  feature: { type: Function, required: true },
  announce: Function,
  backup: Object,
  identity: String,
  searchQuery: { type: String, default: '' },
  balanceFilter: { type: String, default: 'all' },
  storeName: { type: String, default: '我的门店' },
  memberNotesLabel: { type: String, default: '会员偏好与备注' },
  connectionLabel: { type: String, default: '' },
  online: { type: Boolean, default: true },
  canUpdate: Boolean,
  copyText: Function
});

const emit = defineEmits(['update:searchQuery', 'update:balanceFilter', 'backed-up']);

const active = ref('members');
const history = ref({});
const memberFilter = ref('all');
const ledgerView = ref('overview');
const settingsSubTab = ref('overview');
const isDesktop = useDesktop();
const visitedSettings = reactive(new Set());
const visitedPages = reactive(new Set()), visitedLedger = reactive(new Set());
watch(active, page => visitedPages.add(page), { immediate: true, flush: 'sync' });
watch(ledgerView, page => visitedLedger.add(page), { immediate: true, flush: 'sync' });
watch(settingsSubTab, page => { if (page !== 'overview') visitedSettings.add(page); }, { flush: 'sync' });

const memberPage = ref(null);
const ledgerPage = ref(null);
const showMembers = computed(() => props.feature('members'));
const showLedger = computed(() => props.feature('cashier') || props.feature('reports'));
const homePage = computed(() => showMembers.value ? 'members' : showLedger.value ? 'ledger' : 'settings');
const navigationCount = computed(() => 1 + Number(showMembers.value) + Number(showLedger.value));
watch([showMembers, showLedger], () => {
  if ((active.value === 'members' && !showMembers.value) || (active.value === 'ledger' && !showLedger.value)) {
    active.value = homePage.value;
  }
}, { immediate: true });

const ledgerViews = computed(() => [
  ...(props.feature('reports') ? [{ key: 'overview', label: '经营概览', icon: LayoutDashboard }] : []),
  ...(props.feature('cashier') ? [{ key: 'transactions', label: '财务流水', icon: Receipt }] : []),
  ...(props.feature('reports') ? [{ key: 'reports', label: '完整报表', icon: BarChart3 }] : [])
]);
watch(ledgerViews, views => {
  if (views.length && !views.some(view => view.key === ledgerView.value)) ledgerView.value = views[0].key;
}, { immediate: true });

const settingsGroups = computed(() => [
  {
    title: '日常经营',
    items: [
      ...(props.feature('settings') ? [{ page: 'configuration', title: '服务与价格', description: '常用项目、充值套餐与赠送规则', icon: 'scissors' }] : []),
      ...(props.feature('settings') ? [{ page: 'store', title: '门店设置', description: '门店名称与联系方式', icon: 'store' }] : []),
      ...(props.feature('voice') ? [{ page: 'voice', title: '语音播报设置', description: '播报开关、音色与试听', icon: 'voice' }] : [])
    ]
  },
  {
    title: '账号与云端',
    items: [
      { page: 'account', title: '账号与连接', description: '设备授权、连接状态与账号管理', icon: 'account' }
    ]
  },
  {
    title: '数据安全',
    items: [
      ...(props.owner && props.backup && props.feature('backup') ? [{ page: 'backup', title: '数据备份与恢复', description: '保存、核验完整账本与恢复文件', icon: 'backup' }] : []),
      ...(props.workspace.batch && props.feature('members') ? [{ page: 'batches', title: '批量资料管理', description: '导入会员资料并核对批次进度', icon: 'batches' }] : [])
    ]
  },
  {
    title: '系统与帮助',
    items: [
      ...(props.canUpdate ? [{ page: 'update', title: '检查更新', description: '查看新版本与安装进度', icon: 'update' }] : []),
      { page: 'help', title: '使用帮助', description: '记账、原单核对与备份说明', icon: 'help' }
    ]
  }
].filter(g => g.items.length > 0));

const settingsTitles = {
  configuration: '服务与价格',
  store: '门店设置',
  voice: '语音播报设置',
  account: '账号与连接',
  backup: '数据备份与恢复',
  batches: '批量资料管理',
  update: '检查更新',
  help: '使用帮助'
};

const currentSettingsTitle = computed(() => settingsTitles[settingsSubTab.value] || '设置');

// ---- 未保存修改（C-06）----
// 服务与价格 / 门店设置 / 语音播报设置会发出 dirty-change(boolean)。这里记录哪些设置页有未保存修改。
// 设置子页用 v-if + v-show 保活：在应用内返回、切页签、Esc、Android 返回键时草稿都还在（tests/mobile-product-ui 有用例固定该行为），
// 所以这些操作不弹确认；真正会丢草稿的是退出登录 / 切换账号（工作区随之卸载），在那之前用 confirmDiscardAll 确认。
// 设置概览的入口上显示“未保存”标记，让人知道哪一页还有没保存的修改。
const { confirmation, ask, finish } = useConfirm();
const dirtyPages = reactive(new Set());
const dirtyList = computed(() => [...dirtyPages]);
function setDirty(page, value) { if (value) dirtyPages.add(page); else dirtyPages.delete(page); }
function confirmDiscard(pages) {
  const names = pages.map(page => settingsTitles[page] || page).join('、');
  return ask({ title: '有未保存的修改', message: '「' + names + '」里有未保存的修改，退出登录将丢弃。', confirmText: '退出并丢弃', cancelText: '继续编辑' });
}
watch([active, settingsSubTab, ledgerView], async () => {
  await nextTick();
  globalThis.scrollTo?.(0, 0);
});
watch(settingsGroups, groups => {
  if (settingsSubTab.value !== 'overview' && !groups.some(group => group.items.some(item => item.page === settingsSubTab.value))) settingsSubTab.value = 'overview';
});
// 桌面是“左侧分类 + 右侧详情”，右侧不能空着：进入设置页时默认选中第一项。手机仍从分类列表下钻。
const firstSettingsPage = computed(() => settingsGroups.value[0]?.items[0]?.page || 'overview');
watch([isDesktop, active, settingsSubTab, firstSettingsPage], () => {
  if (isDesktop.value && active.value === 'settings' && settingsSubTab.value === 'overview') settingsSubTab.value = firstSettingsPage.value;
}, { flush: 'sync' });

const hasOpenAction = computed(() => Boolean(active.value === 'members' && memberPage.value?.hasOpenAction ||
  active.value === 'ledger' && ledgerView.value === 'transactions' && ledgerPage.value?.hasOpenAction || active.value === 'settings' && !isDesktop.value && settingsSubTab.value !== 'overview'));
const bookKey = computed(() => JSON.stringify([props.identity, props.workspace.state.book?.ledgerEpoch]));

watch(() => props.identity, () => {
  active.value = homePage.value;
  memberFilter.value = 'all';
  ledgerView.value = ledgerViews.value[0]?.key || 'summary';
  settingsSubTab.value = 'overview';
  visitedSettings.clear();
  finish(false); dirtyPages.clear();
  visitedPages.clear(); visitedPages.add(active.value); visitedLedger.clear(); visitedLedger.add(ledgerView.value);
});

watch(bookKey, () => {
  history.value = {};
});

function openHistory(id, name) {
  history.value = { id, name };
  active.value = 'ledger';
  emit('update:searchQuery', '');
  ledgerView.value = 'transactions';
}

function handleManageServices() {
  // 跳转到设置页面的服务配置
  active.value = 'settings';
  settingsSubTab.value = 'configuration';
}

function openLedgerView(view = 'transactions') {
  if (props.workspace.state.busy || !showLedger.value) return;
  history.value = {};
  active.value = 'ledger';
  ledgerView.value = ledgerViews.value.some(item => item.key === view) ? view : ledgerViews.value[0].key;
}
function openSettings() { if (!props.workspace.state.busy) { active.value = 'settings'; settingsSubTab.value = isDesktop.value ? firstSettingsPage.value : 'overview'; } }

// 供浏览器地址栏（后退 / 前进 / 刷新）恢复页面；只改页面级状态，不触碰弹窗。
function navigate({ page, ledgerView: view, settingsSubTab: sub } = {}) {
  if (props.workspace.state.busy) return false;
  if (page === 'members' && showMembers.value) { active.value = 'members'; return true; }
  if (page === 'ledger' && showLedger.value) {
    history.value = {};
    active.value = 'ledger';
    if (ledgerViews.value.some(item => item.key === view)) ledgerView.value = view;
    return true;
  }
  if (page === 'settings') {
    active.value = 'settings';
    settingsSubTab.value = sub && settingsGroups.value.some(group => group.items.some(item => item.page === sub)) ? sub : isDesktop.value ? firstSettingsPage.value : 'overview';
    return true;
  }
  return false;
}

function openPage(id) {
  if (props.workspace.state.busy) return false;
  if ((id === 'members' && !showMembers.value) || (id === 'ledger' && !showLedger.value)) return false;
  if (['members', 'ledger'].includes(id)) {
    active.value = id;
    return true;
  }
  if (settingsGroups.value.some(group => group.items.some(item => item.page === id))) {
    active.value = 'settings';
    settingsSubTab.value = id;
    return true;
  }
  return false;
}

watch(() => props.balanceFilter, (val) => {
  if (val && val !== memberFilter.value) {
    memberFilter.value = val;
  }
});

defineExpose({
  activeTab: active,
  ledgerView,
  settingsSubTab,
  navigate,
  hasOpenAction,
  openHistory,
  openAccount: () => openPage('account'),
  openUpdate: () => openPage('update'),
  openBackup: () => openPage('backup'),
  openCreateMember: async () => {
    if (!openPage('members')) return;
    active.value = 'members';
    if (memberPage.value) { memberPage.value.create(); return; }
    await nextTick();
    memberPage.value?.create();
  },
  search: () => { if (active.value === 'members') memberPage.value?.search(); else if (ledgerView.value === 'transactions') ledgerPage.value?.search(); },
  openMembers: filter => {
    if (openPage('members')) {
      memberFilter.value = filter;
      emit('update:balanceFilter', filter);
    }
  },
  // 登出 / 切换账号前调用：任一设置页还有未保存修改时先确认。返回 true（或解析为 true）表示可以继续。
  confirmDiscardAll: () => dirtyPages.size ? confirmDiscard([...dirtyPages]) : true,
  hasUnsaved: () => dirtyPages.size > 0,
  goHome: () => {
    if (props.workspace.state.busy || active.value === 'members' && memberPage.value?.goBack() ||
        active.value === 'ledger' && ledgerView.value === 'transactions' && ledgerPage.value?.goBack()) {
      return true;
    }
    if (active.value === 'ledger' && history.value.id) {
      history.value = {};
      active.value = homePage.value;
      return true;
    }
    if (active.value === 'settings' && !isDesktop.value && settingsSubTab.value !== 'overview') {
      settingsSubTab.value = 'overview';
      return true;
    }
    if (active.value !== homePage.value) {
      active.value = homePage.value;
      history.value = {};
      memberFilter.value = 'all';
      return true;
    }
    return false;
  }
});
</script>
