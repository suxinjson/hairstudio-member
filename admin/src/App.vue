<template>
  <!-- 未登录状态：展示安全登录屏 -->
  <LoginView v-if="!currentUser" />

  <!-- 已登录状态：展示全功能大屏 PC 管理系统 -->
  <div v-else class="merchant-workspace flex h-screen bg-slate-100/90 text-slate-800 overflow-hidden font-sans select-text">
    <!-- 左侧主侧边栏(窗口窄于 1024px 时默认收成图标栏,可手动展开) -->
    <aside class="merchant-sidebar bg-slate-900 text-white flex flex-col justify-between shrink-0 shadow-xl z-20 min-h-0 transition-[width] duration-150"
      :class="collapsed ? 'w-16' : 'w-64'">
      <div class="flex flex-col min-h-0 flex-1">
        <!-- 品牌标识 -->
        <div class="h-16 px-3 flex items-center gap-3 border-b border-slate-800 shrink-0" :class="collapsed ? 'justify-center' : 'px-5'">
          <CreditCard :size="24" class="text-emerald-400 shrink-0" aria-hidden="true" />
          <div v-if="!collapsed" class="min-w-0">
            <h1 class="font-black text-sm tracking-tight text-white">会员管家</h1>
            <span class="text-xs text-emerald-300 font-bold bg-emerald-950/80 px-1.5 py-0.5 rounded border border-emerald-800">商家经营后台</span>
          </div>
        </div>

        <!-- 导航菜单(菜单项多、窗口矮时可滚动) -->
        <nav class="p-3 space-y-1.5 overflow-y-auto min-h-0 flex-1" aria-label="管理后台主菜单">
          <button
            v-for="item in navItems"
            :key="item.key"
            type="button"
            :aria-label="item.label"
            :aria-current="activeTab === item.key ? 'page' : undefined"
            :title="collapsed ? item.label : undefined"
            @click="activeTab = item.key"
            class="w-full flex items-center px-3.5 py-2.5 rounded-xl font-bold text-xs transition btn-press focus-visible:outline-2 focus-visible:outline-emerald-300"
            :class="[activeTab === item.key ? 'bg-emerald-700 text-white shadow-md shadow-emerald-900/40' : 'text-slate-300 hover:text-white hover:bg-slate-800/80', collapsed ? 'justify-center px-0' : 'justify-between']"
          >
            <div class="flex items-center gap-2.5">
              <component :is="item.icon" :size="17" class="shrink-0" aria-hidden="true" />
              <span v-if="!collapsed">{{ item.label }}</span>
            </div>
            <span
              v-if="item.badge && !collapsed"
              class="px-1.5 py-0.5 text-xs font-black rounded-full"
              :class="activeTab === item.key ? 'bg-white text-emerald-900' : 'bg-emerald-900/80 text-emerald-300'"
            >
              {{ item.badge }}
            </span>
          </button>
        </nav>
      </div>

      <!-- 底部当前登录账号卡片 -->
      <div class="p-3 border-t border-slate-800 shrink-0">
        <div class="p-3 rounded-2xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-between gap-2" :class="collapsed ? 'flex-col p-2' : ''">
          <div v-if="!collapsed" class="min-w-0 flex-1">
            <div class="text-xs font-black text-white truncate">{{ currentUser.displayName }}</div>
            <div class="text-xs text-slate-300 mt-0.5 flex items-center gap-1">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true"></span>
              <span>{{ currentUser.role === 'owner' ? '店主 (主管理员)' : currentUser.role === 'clerk' ? '收银员/店员' : '外部审计员' }}</span>
            </div>
          </div>
          <button
            type="button"
            @click="triggerLock"
            class="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-slate-700 transition"
            title="一键安全锁屏"
            aria-label="一键安全锁屏"
          >
            <Lock :size="16" aria-hidden="true" />
          </button>
          <button
            type="button"
            @click="collapsed = !collapsed"
            class="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-slate-700 transition"
            :aria-label="collapsed ? '展开侧栏' : '收起侧栏'"
            :aria-expanded="!collapsed"
            :title="collapsed ? '展开侧栏' : '收起侧栏'"
          >
            <component :is="collapsed ? PanelLeftOpen : PanelLeftClose" :size="16" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>

    <!-- 右侧主体内容工作区 -->
    <div class="flex-1 flex flex-col min-w-0 overflow-hidden">
      <!-- 顶栏状态指示栏 -->
      <header class="merchant-bar h-16 bg-white border-b border-slate-200/80 px-6 flex items-center justify-between shrink-0 shadow-sm z-10">
        <!-- 左侧标题与路径 -->
        <div class="flex items-center gap-3 min-w-0">
          <h2 class="text-lg font-black text-slate-900 shrink-0">
            {{ currentNavLabel }}
          </h2>
          <span class="text-xs text-slate-600 truncate">· {{ adminApi.storeProfile.value.name }}</span>
        </div>

        <!-- 右侧连接状态与快捷功能 -->
        <div class="flex items-center gap-3">
          <div role="status" class="text-xs font-bold flex items-center gap-1.5" :class="syncTone.text">
            <component :is="syncTone.icon" :size="14" aria-hidden="true" />{{ syncLabel }}
          </div>
          <button @click="workspace.connect" :disabled="workspace.state.status === 'loading' || workspace.state.busy || isLocked"
            class="h-9 px-3 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-bold flex items-center gap-1" title="重新连接账本"><RefreshCw :size="13" aria-hidden="true" />刷新</button>

          <!-- 退出登录 -->
          <button
            @click="handleLogout"
            class="h-9 px-3 text-rose-700 hover:bg-rose-50 rounded-xl text-xs font-bold transition flex items-center gap-1"
            title="安全退出系统"
          >
            <LogOut :size="14" aria-hidden="true" /> 退出
          </button>
          <button
            @click="handleLogoutAll"
            class="h-9 px-3 text-slate-700 hover:bg-slate-100 rounded-xl text-xs font-bold transition"
            title="撤销此账号的所有云端会话，离线手机将在联网核验或离线授权到期后停止访问"
          >
            退出所有设备
          </button>
        </div>
      </header>

      <main v-if="!isLocked" :key="bookKey" class="flex-1 overflow-y-auto p-6" aria-label="工作区">
        <div class="book-stack mx-auto w-full max-w-[1680px]" style="align-content: start">
        <RelationalPending v-if="workspace.state.book" :workspace="workspace" />
        <template v-if="businessTabs.has(activeTab)">
          <div v-if="!workspace.state.book" class="book-panel book-stack">
            <p :role="workspace.state.error ? 'alert' : 'status'">{{ workspace.state.error || '正在连接当前门店账本…' }}</p>
            <button v-if="workspace.state.status !== 'loading'" type="button" @click="workspace.connect()">重试连接</button>
          </div>
          <RelationalReports v-else-if="activeTab === 'dashboard'" :workspace="workspace" />
          <RelationalMembers v-else-if="activeTab === 'members'" :workspace="workspace" :owner="owner" :writable="writable" :cashier-writable="writable" :show-search="true" :member-notes-label="adminApi.storeProfile.value?.memberNotesLabel" :feature="feature" :announce="announce" @history="openHistory" @manage-services="activeTab = 'services'" />
          <RelationalLedger v-else-if="activeTab === 'ledgers'" :workspace="workspace" :owner="owner" :member-id="history.id" :member-name="history.name" @all-members="history = {}" />
          <RelationalConfiguration v-else-if="activeTab === 'services'" :workspace="workspace" :owner="owner" />
          <RelationalBatches v-else-if="activeTab === 'batches'" :workspace="workspace" :writable="writable" />
          <RelationalExportView v-else-if="activeTab === 'export' && owner" :workspace="workspace" :feature="feature" :jobs="exportJobs" />
          <RelationalBackup v-else-if="activeTab === 'backup' && owner" :workspace="workspace" :controller="archive" />
        </template>

        <VoiceSettingsView
          v-else-if="activeTab === 'voice'"
        />

        <UsersView
          v-else-if="activeTab === 'users'"
        />
        <DevicesView v-else-if="activeTab === 'devices' && currentUser.role === 'owner'" />
        <StoreSettingsView v-else-if="activeTab === 'store'" />

        <AuditLogView
          v-else-if="activeTab === 'audit'"
        />
        </div>
      </main>
    </div>

    <!-- 自动锁屏前的预警:任意操作或点击"继续使用"可续期 -->
    <div v-if="warningSeconds && !isLocked" role="alert" class="fixed top-4 right-4 z-40 max-w-sm bg-amber-50 border border-amber-300 text-amber-950 rounded-xl shadow-lg p-4 flex items-start gap-3">
      <Clock :size="18" class="mt-0.5 shrink-0" aria-hidden="true" />
      <div class="text-sm">
        <p class="font-black">{{ warningSeconds }} 秒后将自动锁屏</p>
        <p class="text-xs mt-0.5">长时间未操作，将保护客户隐私与账户资金。<template v-if="abortableTasks.length">锁屏会中止：{{ abortableTasks.join('、') }}。</template></p>
        <button type="button" class="mt-2 h-8 px-3 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-black" @click="keepAlive">继续使用</button>
      </div>
    </div>

    <!-- 安全锁屏覆盖层 (空闲 15 分钟或手动锁屏触发) -->
    <AdminModal v-if="isLocked" title-id="lock-title" described-by="lock-hint" tone="lock" width="max-w-sm p-8 text-center" :escapable="false" initial-focus="#unlock-password">
      <form @submit.prevent="handleUnlock">
        <div class="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-3 shadow-inner">
          <Lock :size="30" aria-hidden="true" />
        </div>
        <h3 id="lock-title" class="text-xl font-black text-slate-900">系统已安全锁屏</h3>
        <p id="lock-hint" class="text-xs text-slate-600 mt-1 mb-6">长时间未操作自动保护客户隐私与账户资金</p>
        <p v-if="lockedTasks.length" role="status" class="mb-4 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs font-bold text-left">
          锁屏时以下任务已被中止：{{ lockedTasks.join('、') }}。解锁后请重新执行，或先核对结果。
        </p>

        <div class="text-left mb-4">
          <label for="unlock-password" class="block text-xs font-bold text-slate-700 mb-1">输入密码以解锁 (当前账号: {{ currentUser.displayName }})</label>
          <input
            id="unlock-password"
            v-model="unlockPassword"
            type="password"
            autocomplete="current-password"
            placeholder="请输入您的登录密码"
            :aria-invalid="unlockError ? 'true' : undefined"
            :aria-describedby="unlockError ? 'unlock-error' : undefined"
            class="w-full h-11 px-3 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold"
          />
        </div>

        <div v-if="unlockError" id="unlock-error" role="alert" class="mb-4 text-xs font-bold text-rose-700 text-left">
          {{ unlockError }}
        </div>

        <div class="flex gap-2">
          <button
            type="button"
            @click="handleLogout"
            class="flex-1 h-11 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition"
          >
            切换账号
          </button>
          <button
            type="submit"
            :disabled="!unlockPassword || isUnlocking || unlockRetry > 0"
            class="flex-1 h-11 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black transition disabled:opacity-50"
          >
            {{ isUnlocking ? '验证中...' : unlockRetry > 0 ? `请 ${unlockRetry} 秒后再试` : '解锁工作台' }}
          </button>
        </div>
      </form>
    </AdminModal>

    <AdminDialogHost />
  </div>
</template>

<script setup>
import { ref, computed, defineAsyncComponent, onMounted, onUnmounted, provide, watch } from 'vue';
import { CheckCircle2, Clock, CreditCard, FileSpreadsheet, FolderArchive, LayoutDashboard, Lock, LogOut, Megaphone, PanelLeftClose, PanelLeftOpen,
  ReceiptText, RefreshCw, ScrollText, Scissors, ShieldCheck, Smartphone, Store, TriangleAlert, Upload, Users, LoaderCircle } from 'lucide-vue-next';
import { adminApi } from './api/session.js';
import { voicePlayer } from './utils/voice-player.js';
import { useAutoLock } from './utils/security.js';
import { describeAuthError } from './utils/auth-errors.js';
import { useSessionConfirm, noticeDialog } from './utils/dialogs.js';
import LoginView from './views/LoginView.vue';
import AdminModal from './components/AdminModal.vue';
import AdminDialogHost from './components/AdminDialogHost.vue';
import AsyncViewError from './components/AsyncViewError.vue';
import AsyncViewLoading from './components/AsyncViewLoading.vue';
import { createLedgerExportClient } from './utils/ledger-export-jobs.js';
import { createOnlineWorkspace } from '../../src/relational-online-workspace.js';
import { createServerArchiveFiles } from '../../src/relational-server-files.js';
import { announceRelationalSale } from '../../src/relational-presentation.js';
import RelationalPending from '../../src/components/RelationalPending.vue';
import { allowsFeature } from '../../src/license-policy.js';
import { LOGOUT_ALL_MESSAGE } from '../../src/session-messages.js';

// 各页签按需加载:登录页与首屏不再下载全部视图;加载失败时给出刷新入口。
const lazy = loader => defineAsyncComponent({ loader, loadingComponent: AsyncViewLoading, errorComponent: AsyncViewError, delay: 150, timeout: 30000 });
const RelationalMembers = lazy(() => import('../../src/components/RelationalMembers.vue'));
const RelationalLedger = lazy(() => import('../../src/components/RelationalLedger.vue'));
const RelationalReports = lazy(() => import('../../src/components/RelationalReports.vue'));
const RelationalConfiguration = lazy(() => import('../../src/components/RelationalConfiguration.vue'));
const RelationalBatches = lazy(() => import('../../src/components/RelationalBatches.vue'));
const RelationalBackup = lazy(() => import('../../src/components/RelationalBackup.vue'));
const RelationalExportView = lazy(() => import('./views/RelationalExportView.vue'));
const VoiceSettingsView = lazy(() => import('./views/VoiceSettingsView.vue'));
const UsersView = lazy(() => import('./views/UsersView.vue'));
const DevicesView = lazy(() => import('./views/DevicesView.vue'));
const StoreSettingsView = lazy(() => import('./views/StoreSettingsView.vue'));
const AuditLogView = lazy(() => import('./views/AuditLogView.vue'));

const currentUser = computed(() => adminApi.user.value);
const confirmDialog = useSessionConfirm(adminApi);
const workspace = createOnlineWorkspace(adminApi);
const archive = createServerArchiveFiles({ workspace, api: adminApi });
const exportJobs = createLedgerExportClient({ workspace, api: adminApi });
watch([() => currentUser.value?.storeId, () => currentUser.value?.id, () => currentUser.value?.role, adminApi.isLocked],
  () => voicePlayer.stop(), { flush: 'sync' });
onUnmounted(() => { voicePlayer.stop(); workspace.dispose(); });

// 长任务登记入口:子页面(批量资料执行、导出等)通过 inject('holdIdle') 获得,
// 登记期间自动锁屏顺延,避免静默中止。用法: const release = holdIdle('批次执行'); try { … } finally { release(); }
provide('holdIdle', (label, options) => adminApi.holdIdle(label, options));
// 账本写入等待服务器确认时,同样视为活跃(该操作已持久化,锁屏不会丢失)。
let releaseBusy = null;
watch(() => workspace.state.busy, busy => {
  releaseBusy?.(); releaseBusy = busy ? adminApi.holdIdle('账本写入确认', { survivesLock: true }) : null;
}, { immediate: true });
onUnmounted(() => { releaseBusy?.(); releaseBusy = null; });

const businessTabs = new Set(['dashboard', 'members', 'ledgers', 'services', 'batches', 'export', 'backup']);
// 当前页签写入 URL hash(#/members),刷新、收藏、后退都能回到同一页。
const TAB_KEYS = ['dashboard', 'members', 'ledgers', 'batches', 'export', 'backup', 'services', 'store', 'voice', 'users', 'devices', 'audit'];
const tabFromHash = () => { const key = String(globalThis.location?.hash ?? '').replace(/^#\/?/, ''); return TAB_KEYS.includes(key) ? key : null; };
const activeTab = ref(tabFromHash() ?? 'dashboard');
const history = ref({});
watch(activeTab, tab => {
  if (globalThis.location && tabFromHash() !== tab) { lastWrittenHash = '#/' + tab; globalThis.location.hash = lastWrittenHash; }
});
// 只响应用户/浏览器造成的 hash 变化(后退、手改网址);自己写入引发的(可能延迟到达的)事件一律忽略。
let lastWrittenHash = globalThis.location?.hash ?? '';
const onHashChange = () => {
  const key = tabFromHash();
  if (!key || globalThis.location.hash === lastWrittenHash || key === activeTab.value || !navItems.value.some(item => item.key === key)) return;
  lastWrittenHash = globalThis.location.hash; activeTab.value = key;
};
const owner = computed(() => currentUser.value?.role === 'owner');
const writable = computed(() => Boolean(currentUser.value && currentUser.value.role !== 'viewer'));
const feature = name => !adminApi.entitlements.value || allowsFeature(adminApi.entitlements.value.features, name);
const bookKey = computed(() => [currentUser.value?.storeId, currentUser.value?.id, currentUser.value?.role, workspace.state.book?.ledgerEpoch].join(':'));
const syncLabel = computed(() => workspace.state.pending ? '有一笔操作待确认' : ({ idle: '账本待连接', loading: '正在连接', ready: '在线账本', error: '账本连接失败' }[workspace.state.status]));
// 同步状态按状态着色:正常为绿色,连接中为灰色,失败/待确认为警示色。
const syncTone = computed(() => workspace.state.pending ? { text: 'text-amber-800', icon: TriangleAlert }
  : workspace.state.status === 'error' ? { text: 'text-rose-700', icon: TriangleAlert }
  : workspace.state.status === 'ready' ? { text: 'text-emerald-800', icon: CheckCircle2 } : { text: 'text-slate-600', icon: LoaderCircle });
watch(bookKey, () => { history.value = {}; });
function openHistory(id, name) { history.value = { id, name }; activeTab.value = 'ledgers'; }
function announce(result, draft, member) {
  if (feature('voice')) return announceRelationalSale(voicePlayer, result, draft, member);
}

// 窗口窄于 1024px 时侧栏默认收成图标栏;用户手动切换后以用户选择为准。
const narrow = globalThis.matchMedia?.('(max-width: 1023px)');
const collapsed = ref(Boolean(narrow?.matches));
const onNarrowChange = event => { collapsed.value = event.matches; };

const isLocked = adminApi.isLocked;
const unlockPassword = ref('');
const unlockError = ref('');
const unlockRetry = ref(0);
const isUnlocking = ref(false);
const lockedTasks = ref([]);
let unlockTimer = null;
watch(() => currentUser.value?.storeId + ':' + currentUser.value?.id, () => {
  activeTab.value = navItems.value[0]?.key || 'dashboard'; history.value = {}; unlockPassword.value = ''; unlockError.value = '';
}, { flush: 'post' });

const navItems = computed(() => [
  { key: 'dashboard', label: '经营大盘', icon: LayoutDashboard },
  { key: 'members', label: '会员档案', icon: Users },
  { key: 'ledgers', label: '财务流水', icon: ReceiptText },
  { key: 'batches', label: '批量资料', icon: Upload },
  ...(owner.value ? [{ key: 'export', label: '表格导出', icon: FileSpreadsheet }, { key: 'backup', label: '备份与恢复', icon: FolderArchive }] : []),
  { key: 'services', label: '服务与卡项', icon: Scissors },
  { key: 'store', label: '门店设置', icon: Store },
  { key: 'voice', label: '语音播报', icon: Megaphone },
  { key: 'users', label: '员工权限', icon: ShieldCheck },
  ...(currentUser.value?.role === 'owner' ? [{ key: 'devices', label: '设备授权', icon: Smartphone }] : []),
  { key: 'audit', label: '安全审计', icon: ScrollText }
].filter(item => {
  const requirement = { dashboard: 'reports', ledgers: 'cashier', services: 'settings', store: 'settings', voice: 'voice', users: 'staff', devices: 'devices', members: 'members', batches: 'members', backup: 'backup' }[item.key];
  return !requirement || feature(requirement);
}));
watch(navItems, items => { if (!items.some(item => item.key === activeTab.value)) activeTab.value = items[0]?.key || 'dashboard'; });

const currentNavLabel = computed(() => {
  return navItems.value.find(i => i.key === activeTab.value)?.label || '工作台';
});

// 注册 15 分钟无操作自动锁屏;到期前 1 分钟提示,长任务期间自动顺延
const { warningSeconds, keepAlive } = useAutoLock(adminApi);
const abortableTasks = computed(() => warningSeconds.value ? adminApi.lockAbortedTasks() : []);
// 在视图被卸载(并释放登记)之前记下会被锁屏中止的任务,解锁后明确告知。
watch(isLocked, locked => {
  if (locked) { lockedTasks.value = adminApi.lockAbortedTasks(); unlockPassword.value = ''; unlockError.value = ''; unlockRetry.value = 0; }
  else lockedTasks.value = [];
}, { flush: 'sync' });

async function triggerLock() {
  const tasks = adminApi.lockAbortedTasks();
  if (tasks.length && !await confirmDialog({ title: '锁屏会中止进行中的任务', danger: true, confirmText: '仍要锁屏',
    message: `正在进行：${tasks.join('、')}。\n锁屏后这些任务会被中止，解锁后需要重新执行。` })) return;
  isLocked.value = true;
  unlockPassword.value = '';
  unlockError.value = '';
}

function startUnlockCountdown(seconds) {
  clearInterval(unlockTimer); unlockRetry.value = seconds;
  unlockTimer = setInterval(() => { unlockRetry.value = Math.max(0, unlockRetry.value - 1); if (!unlockRetry.value) { clearInterval(unlockTimer); unlockError.value = ''; } }, 1000);
}

async function handleUnlock() {
  if (!unlockPassword.value || unlockRetry.value > 0 || isUnlocking.value) return;
  isUnlocking.value = true;
  unlockError.value = '';
  try {
    // 重新校验密码
    await adminApi.login(currentUser.value.username, unlockPassword.value);
    isLocked.value = false;
    unlockPassword.value = '';
    // 锁屏期间的请求会被拒绝;若账本连接因此失败,解锁后自动重连。
    if (workspace.state.status === 'error') void workspace.connect();
  } catch (err) {
    const described = describeAuthError(err, '解锁失败，请重试');
    unlockError.value = described.message;
    if (described.retryAfter) startUnlockCountdown(described.retryAfter);
  } finally {
    isUnlocking.value = false;
  }
}

async function handleLogout() {
  if (!await confirmDialog({ title: '退出登录', message: '确定要退出登录吗？未完成的导出等任务会被中止。', confirmText: '退出登录', danger: true })) return;
  try { await adminApi.logout(); }
  catch (error) { await noticeDialog({ title: '云端会话未撤销', message: '本机已退出，云端会话撤销未完成：' + error.message }); }
}

// 账号被他人使用或设备丢失时,一次性让此账号在所有设备上退出;服务器确认后才清除本机登录,失败可重试。
async function handleLogoutAll() {
  if (!await confirmDialog({ title: '退出所有设备', danger: true, confirmText: '全部退出',
    message: LOGOUT_ALL_MESSAGE })) return;
  try { await adminApi.logoutAll(); }
  catch (error) { await noticeDialog({ title: '未能退出所有设备', message: error.message + '\n本机仍保持登录，请检查网络后重试。' }); }
}

onMounted(() => {
  globalThis.addEventListener?.('hashchange', onHashChange);
  narrow?.addEventListener?.('change', onNarrowChange);
  if (!navItems.value.some(item => item.key === activeTab.value)) activeTab.value = navItems.value[0]?.key || 'dashboard';
  else if (globalThis.location && tabFromHash() !== activeTab.value) { lastWrittenHash = '#/' + activeTab.value; globalThis.window?.history?.replaceState(null, '', lastWrittenHash); }
  if (currentUser.value && !isLocked.value) void workspace.connect();
});
onUnmounted(() => {
  // 应用卸载后不再保留页签 hash,避免下一次挂载(例如重新加载工作区)从陈旧页签开始。
  if (tabFromHash()) globalThis.window?.history?.replaceState(null, '', globalThis.location.pathname + globalThis.location.search);
  globalThis.removeEventListener?.('hashchange', onHashChange);
  narrow?.removeEventListener?.('change', onNarrowChange);
  clearInterval(unlockTimer);
});
</script>
